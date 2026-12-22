using System.Security.Cryptography;
using System.Text;
using System.Text.Json;

namespace AegisQuest.Windows.Core;

/// <summary>
/// Runtime enforcement state of the device lease state machine.
/// </summary>
public enum LeaseState
{
    Enforcing,
    GraceOffline,
    Exhausted,
    Expired,
    Tampered,
    Unenrolled
}

/// <summary>
/// Limiting factor reported by hierarchical budget evaluation.
/// </summary>
public enum LimitingFactor
{
    None,
    Exempt,
    GlobalPool,
    CategoryPool,
    DeviceCap,
    AppCap
}

/// <summary>
/// Abstraction over <see cref="Environment.TickCount64"/> and boot session identity for deterministic testing.
/// </summary>
public interface ITickSource
{
    /// <summary>
    /// Gets the monotonic elapsed milliseconds since system boot.
    /// </summary>
    long TickCount64 { get; }

    /// <summary>
    /// Gets a stable identifier for the current OS boot session.
    /// </summary>
    string BootSessionId { get; }
}

/// <summary>
/// Default system tick source backed by <see cref="Environment.TickCount64"/>.
/// </summary>
public sealed class SystemTickSource : ITickSource
{
    private static readonly string ProcessBootId = ComputeBootSessionId();

    /// <inheritdoc />
    public long TickCount64 => Environment.TickCount64;

    /// <inheritdoc />
    public string BootSessionId => ProcessBootId;

    private static string ComputeBootSessionId()
    {
        var bootTimeApprox = DateTimeOffset.UtcNow - TimeSpan.FromMilliseconds(Environment.TickCount64);
        long roundedMinutes = bootTimeApprox.ToUnixTimeSeconds() / 60;
        return $"boot-{roundedMinutes}";
    }
}

/// <summary>
/// Snapshot of hierarchical daily time pool quotas matching <c>policy-snapshot.schema.json</c>.
/// </summary>
public sealed record BudgetSnapshot(
    string ChildId,
    string DeviceId,
    long GlobalSharedPoolSec,
    long GlobalSharedUsedSec,
    long CategorySharedPoolSec,
    long CategorySharedUsedSec,
    long DeviceDailyCapSec,
    long DeviceDailyUsedSec,
    long? AppDailyCapSec,
    long AppDailyUsedSec,
    string Category = "entertainment",
    bool ConsumesPool = true,
    long IssuedAtServerMs = 0,
    long? ExpiresAtServerMs = null);

/// <summary>
/// Result of evaluating effective remaining seconds across global, category, device, and app pools.
/// </summary>
public sealed record EffectiveBudgetResult(
    bool Exempt,
    bool Allowed,
    long EffectiveRemainingSec,
    LimitingFactor LimitingFactor);

/// <summary>
/// Usage delta queued offline or reported during multi-device reconnect reconciliation.
/// </summary>
public sealed record OfflineUsageDelta(
    string DeviceId,
    long Seq,
    long DeltaSec,
    string Category,
    string AppId,
    bool ConsumesPool = true);

/// <summary>
/// Result of reconciling one or more offline usage deltas against the authoritative server pool state.
/// </summary>
public sealed record ReconcileResult(
    long RemainingGlobalSec,
    long RemainingCategorySec,
    long OverdraftSec,
    IReadOnlyList<string> AlertTypes);

/// <summary>
/// Persisted monotonic ledger entry sealed with HMAC-SHA256 so reboots neither reset limits nor cause false lockouts.
/// </summary>
public sealed record SealedLedgerRecord(
    string DeviceId,
    string BootSessionId,
    long LastTickMs,
    long TotalConsumedSec,
    long SequenceNumber,
    long GrantedPoolSec,
    string LastUpdatedUtcIso,
    string HmacSha256B64Url);

/// <summary>
/// Storage contract for persisting the sealed monotonic ledger across reboots.
/// </summary>
public interface ILedgerStore
{
    /// <summary>
    /// Reads the currently persisted ledger record, or <c>null</c> if none exists yet.
    /// </summary>
    SealedLedgerRecord? Load();

    /// <summary>
    /// Atomically persists the sealed ledger record.
    /// </summary>
    void Save(SealedLedgerRecord record);
}

/// <summary>
/// Atomic JSON file implementation of <see cref="ILedgerStore"/>.
/// </summary>
public sealed class FileLedgerStore : ILedgerStore
{
    private readonly string _filePath;
    private static readonly JsonSerializerOptions JsonOptions = new() { WriteIndented = false };

    public FileLedgerStore(string filePath)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(filePath);
        _filePath = filePath;
    }

    /// <inheritdoc />
    public SealedLedgerRecord? Load()
    {
        if (!File.Exists(_filePath))
        {
            return null;
        }

        string json = File.ReadAllText(_filePath, Encoding.UTF8);
        return JsonSerializer.Deserialize<SealedLedgerRecord>(json, JsonOptions);
    }

    /// <inheritdoc />
    public void Save(SealedLedgerRecord record)
    {
        ArgumentNullException.ThrowIfNull(record);
        string? dir = Path.GetDirectoryName(_filePath);
        if (!string.IsNullOrEmpty(dir))
        {
            Directory.CreateDirectory(dir);
        }

        string tempPath = _filePath + ".tmp";
        string json = JsonSerializer.Serialize(record, JsonOptions);
        File.WriteAllText(tempPath, json, Encoding.UTF8);
        File.Move(tempPath, _filePath, overwrite: true);
    }
}

/// <summary>
/// In-memory ledger store for deterministic unit testing.
/// </summary>
public sealed class InMemoryLedgerStore : ILedgerStore
{
    public SealedLedgerRecord? Record { get; private set; }

    /// <inheritdoc />
    public SealedLedgerRecord? Load() => Record;

    /// <inheritdoc />
    public void Save(SealedLedgerRecord record) => Record = record;
}

/// <summary>
/// Monotonic offline metering lease state machine using <see cref="Environment.TickCount64"/> and a sealed ledger
/// that survives OS reboots without resetting remaining time and without triggering false lockouts.
/// </summary>
public sealed class LeaseStateMachine
{
    private readonly string _deviceId;
    private readonly byte[] _ledgerKey;
    private readonly ILedgerStore _store;
    private readonly ITickSource _tickSource;

    private string _bootSessionId;
    private long _lastTickMs;
    private long _totalConsumedSec;
    private long _sequenceNumber;
    private long _grantedPoolSec;
    private bool _tampered;
    private bool _unenrolled;
    private DateTimeOffset? _leaseExpiresAtUtc;

    /// <summary>
    /// Initializes a new instance of <see cref="LeaseStateMachine"/> and restores any persisted sealed ledger.
    /// </summary>
    public LeaseStateMachine(
        string deviceId,
        byte[] ledgerKey,
        ILedgerStore store,
        ITickSource? tickSource = null)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(deviceId);
        ArgumentNullException.ThrowIfNull(ledgerKey);
        if (ledgerKey.Length < 16)
        {
            throw new ArgumentException("Ledger sealing key must be at least 16 bytes.", nameof(ledgerKey));
        }

        _deviceId = deviceId;
        _ledgerKey = (byte[])ledgerKey.Clone();
        _store = store ?? throw new ArgumentNullException(nameof(store));
        _tickSource = tickSource ?? new SystemTickSource();

        _bootSessionId = _tickSource.BootSessionId;
        _lastTickMs = _tickSource.TickCount64;
        _totalConsumedSec = 0;
        _sequenceNumber = 0;
        _grantedPoolSec = 0;

        RestoreFromLedger();
    }

    public long TotalConsumedSec => _totalConsumedSec;
    public long GrantedPoolSec => _grantedPoolSec;
    public long RemainingSec => Math.Max(0, _grantedPoolSec - _totalConsumedSec);
    public long SequenceNumber => _sequenceNumber;
    public bool IsTampered => _tampered;
    public bool IsRebootRecovered { get; private set; }
    public LeaseState CurrentState { get; private set; } = LeaseState.Enforcing;

    /// <summary>
    /// Applies a new authoritative pool grant from a signed server lease or policy snapshot.
    /// </summary>
    public void ApplyGrant(long grantedPoolSec, long serverUsedSec = 0, DateTimeOffset? expiresAtUtc = null)
    {
        if (grantedPoolSec < 0)
        {
            throw new ArgumentOutOfRangeException(nameof(grantedPoolSec));
        }

        if (serverUsedSec < 0)
        {
            throw new ArgumentOutOfRangeException(nameof(serverUsedSec));
        }

        _grantedPoolSec = grantedPoolSec;
        _totalConsumedSec = Math.Max(_totalConsumedSec, serverUsedSec);
        _leaseExpiresAtUtc = expiresAtUtc;
        _bootSessionId = _tickSource.BootSessionId;
        _lastTickMs = _tickSource.TickCount64;
        _tampered = false;
        _sequenceNumber++;

        PersistLedger();
        UpdateState(DateTimeOffset.UtcNow);
    }

    /// <summary>
    /// Advances offline monotonic metering using <see cref="ITickSource.TickCount64"/>.
    /// If a reboot is detected (tick rollback or boot session change), re-anchors cleanly without resetting
    /// <see cref="TotalConsumedSec"/> and without triggering a false lockout.
    /// </summary>
    public LeaseState Tick(bool isActiveUsage, DateTimeOffset? nowUtc = null)
    {
        if (_unenrolled)
        {
            CurrentState = LeaseState.Unenrolled;
            return CurrentState;
        }

        if (_tampered)
        {
            CurrentState = LeaseState.Tampered;
            return CurrentState;
        }

        long currentTick = _tickSource.TickCount64;
        string currentBoot = _tickSource.BootSessionId;

        bool rebootDetected = currentTick < _lastTickMs || !string.Equals(currentBoot, _bootSessionId, StringComparison.Ordinal);
        if (rebootDetected)
        {
            // Reboot recovery: preserve persisted consumption, re-anchor tick baseline, no false lockout.
            IsRebootRecovered = true;
            _bootSessionId = currentBoot;
            _lastTickMs = currentTick;
            _sequenceNumber++;
            PersistLedger();
            return UpdateState(nowUtc ?? DateTimeOffset.UtcNow);
        }

        long elapsedMs = currentTick - _lastTickMs;
        if (elapsedMs >= 1000)
        {
            long elapsedSec = elapsedMs / 1000;
            _lastTickMs += elapsedSec * 1000;
            if (isActiveUsage)
            {
                _totalConsumedSec += elapsedSec;
                _sequenceNumber++;
                PersistLedger();
            }
        }

        return UpdateState(nowUtc ?? DateTimeOffset.UtcNow);
    }

    /// <summary>
    /// Synchronizes local consumed state with authoritative server totals on reconnect and clamps overdraft.
    /// </summary>
    public ReconcileResult ReconcileOnReconnect(
        long serverGlobalPoolSec,
        long serverGlobalUsedSec,
        long serverCategoryPoolSec,
        long serverCategoryUsedSec,
        IEnumerable<OfflineUsageDelta> deltas)
    {
        var result = ReconcileOfflineDeltas(
            serverGlobalPoolSec,
            serverGlobalUsedSec,
            serverCategoryPoolSec,
            serverCategoryUsedSec,
            deltas);

        _grantedPoolSec = serverGlobalPoolSec;
        _totalConsumedSec = serverGlobalPoolSec - result.RemainingGlobalSec;
        _bootSessionId = _tickSource.BootSessionId;
        _lastTickMs = _tickSource.TickCount64;
        _sequenceNumber++;
        PersistLedger();
        UpdateState(DateTimeOffset.UtcNow);

        return result;
    }

    /// <summary>
    /// Transitions the agent into the unenrolled state after a verified break-glass challenge.
    /// </summary>
    public void MarkUnenrolled()
    {
        _unenrolled = true;
        CurrentState = LeaseState.Unenrolled;
    }

    /// <summary>
    /// Evaluates hierarchical remaining seconds across global pool, category pool, device daily cap, and app cap.
    /// </summary>
    public static EffectiveBudgetResult ComputeEffectiveRemaining(BudgetSnapshot snapshot)
    {
        ArgumentNullException.ThrowIfNull(snapshot);

        if (!snapshot.ConsumesPool)
        {
            return new EffectiveBudgetResult(true, true, long.MaxValue, LimitingFactor.Exempt);
        }

        long globalRem = Math.Max(0, snapshot.GlobalSharedPoolSec - snapshot.GlobalSharedUsedSec);
        long categoryRem = Math.Max(0, snapshot.CategorySharedPoolSec - snapshot.CategorySharedUsedSec);
        long deviceRem = Math.Max(0, snapshot.DeviceDailyCapSec - snapshot.DeviceDailyUsedSec);

        long effective = globalRem;
        LimitingFactor factor = LimitingFactor.GlobalPool;

        if (categoryRem < effective)
        {
            effective = categoryRem;
            factor = LimitingFactor.CategoryPool;
        }

        if (deviceRem < effective)
        {
            effective = deviceRem;
            factor = LimitingFactor.DeviceCap;
        }

        if (snapshot.AppDailyCapSec.HasValue)
        {
            long appRem = Math.Max(0, snapshot.AppDailyCapSec.Value - snapshot.AppDailyUsedSec);
            if (appRem < effective)
            {
                effective = appRem;
                factor = LimitingFactor.AppCap;
            }
        }

        return new EffectiveBudgetResult(false, effective > 0, effective, factor);
    }

    /// <summary>
    /// Reconciles offline usage deltas from multiple devices against server pools, clamping remaining time to zero
    /// and emitting <c>OFFLINE_OVERDRAFT</c> when combined consumption exceeds the available pool.
    /// </summary>
    public static ReconcileResult ReconcileOfflineDeltas(
        long serverGlobalPoolSec,
        long serverGlobalUsedSec,
        long serverCategoryPoolSec,
        long serverCategoryUsedSec,
        IEnumerable<OfflineUsageDelta> deltas)
    {
        ArgumentNullException.ThrowIfNull(deltas);

        long addedGlobal = 0;
        long addedCategory = 0;

        foreach (var delta in deltas)
        {
            if (!delta.ConsumesPool || delta.DeltaSec <= 0)
            {
                continue;
            }

            addedGlobal += delta.DeltaSec;
            addedCategory += delta.DeltaSec;
        }

        long totalGlobalUsed = serverGlobalUsedSec + addedGlobal;
        long totalCategoryUsed = serverCategoryUsedSec + addedCategory;

        long rawGlobalRem = serverGlobalPoolSec - totalGlobalUsed;
        long rawCategoryRem = serverCategoryPoolSec - totalCategoryUsed;

        long overdraftSec = 0;
        if (rawGlobalRem < 0)
        {
            overdraftSec = Math.Max(overdraftSec, -rawGlobalRem);
        }

        if (rawCategoryRem < 0)
        {
            overdraftSec = Math.Max(overdraftSec, -rawCategoryRem);
        }

        var alerts = new List<string>();
        if (overdraftSec > 0)
        {
            alerts.Add("OFFLINE_OVERDRAFT");
        }

        return new ReconcileResult(
            RemainingGlobalSec: Math.Max(0, rawGlobalRem),
            RemainingCategorySec: Math.Max(0, rawCategoryRem),
            OverdraftSec: overdraftSec,
            AlertTypes: alerts);
    }

    private void RestoreFromLedger()
    {
        SealedLedgerRecord? record = _store.Load();
        if (record is null)
        {
            return;
        }

        string expectedMac = ComputeMac(
            record.DeviceId,
            record.BootSessionId,
            record.LastTickMs,
            record.TotalConsumedSec,
            record.SequenceNumber,
            record.GrantedPoolSec,
            record.LastUpdatedUtcIso);

        bool macValid = CryptographicOperations.FixedTimeEquals(
            Encoding.UTF8.GetBytes(expectedMac),
            Encoding.UTF8.GetBytes(record.HmacSha256B64Url ?? string.Empty));

        if (!macValid || !string.Equals(record.DeviceId, _deviceId, StringComparison.Ordinal))
        {
            _tampered = true;
            CurrentState = LeaseState.Tampered;
            return;
        }

        _totalConsumedSec = record.TotalConsumedSec;
        _sequenceNumber = record.SequenceNumber;
        _grantedPoolSec = record.GrantedPoolSec;

        long currentTick = _tickSource.TickCount64;
        string currentBoot = _tickSource.BootSessionId;

        if (currentTick < record.LastTickMs || !string.Equals(currentBoot, record.BootSessionId, StringComparison.Ordinal))
        {
            // Device rebooted: keep persisted TotalConsumedSec and re-anchor tick baseline.
            IsRebootRecovered = true;
            _bootSessionId = currentBoot;
            _lastTickMs = currentTick;
            _sequenceNumber++;
            PersistLedger();
        }
        else
        {
            _bootSessionId = record.BootSessionId;
            _lastTickMs = record.LastTickMs;
        }

        UpdateState(DateTimeOffset.UtcNow);
    }

    private void PersistLedger()
    {
        string timestamp = DateTimeOffset.UtcNow.ToString("O");
        string mac = ComputeMac(_deviceId, _bootSessionId, _lastTickMs, _totalConsumedSec, _sequenceNumber, _grantedPoolSec, timestamp);
        var record = new SealedLedgerRecord(
            _deviceId,
            _bootSessionId,
            _lastTickMs,
            _totalConsumedSec,
            _sequenceNumber,
            _grantedPoolSec,
            timestamp,
            mac);
        _store.Save(record);
    }

    private string ComputeMac(
        string deviceId,
        string bootSessionId,
        long lastTickMs,
        long totalConsumedSec,
        long sequenceNumber,
        long grantedPoolSec,
        string timestampIso)
    {
        string payload = $"{deviceId}|{bootSessionId}|{lastTickMs}|{totalConsumedSec}|{sequenceNumber}|{grantedPoolSec}|{timestampIso}";
        byte[] mac = HMACSHA256.HashData(_ledgerKey, Encoding.UTF8.GetBytes(payload));
        return Es256Verifier.Base64UrlEncode(mac);
    }

    private LeaseState UpdateState(DateTimeOffset nowUtc)
    {
        if (_unenrolled)
        {
            CurrentState = LeaseState.Unenrolled;
        }
        else if (_tampered)
        {
            CurrentState = LeaseState.Tampered;
        }
        else if (_leaseExpiresAtUtc.HasValue && nowUtc >= _leaseExpiresAtUtc.Value)
        {
            CurrentState = LeaseState.Expired;
        }
        else if (RemainingSec <= 0 && _grantedPoolSec > 0)
        {
            CurrentState = LeaseState.Exhausted;
        }
        else
        {
            CurrentState = LeaseState.Enforcing;
        }

        return CurrentState;
    }
}
