using System.ComponentModel;
using System.Runtime.InteropServices;
using Microsoft.Win32.SafeHandles;

namespace AegisQuest.Windows.Service;

/// <summary>
/// Hardens the Windows Service Control Manager (SCM) DACL via Win32 P/Invoke (<c>advapi32.dll</c>)
/// so non-administrator child accounts cannot stop, pause, reconfigure, or delete <c>AegisQuestGuardService</c>.
/// </summary>
public static partial class ServiceDaclHardener
{
    /// <summary>
    /// Restrictive SDDL string granting full control to SYSTEM (SY) and Administrators (BA) only,
    /// and read/query status to Authenticated Users (AU).
    /// </summary>
    public const string ProtectedServiceSddl =
        "D:(A;;CCLCSWRPWPDTLOCRRC;;;SY)(A;;CCDCLCSWRPWPDTLOCRSDRCWDWO;;;BA)(A;;CCLCSWLOCRRC;;;AU)(A;;CCLCSWRPWPDTLOCRRC;;;PU)";

    private const uint ScManagerConnect = 0x0001;
    private const uint WriteDac = 0x00040000;
    private const uint ReadControl = 0x00020000;
    private const uint DaclSecurityInformation = 0x00000004;
    private const uint SddlRevision1 = 1;

    /// <summary>
    /// Applies the hardened SDDL DACL to the specified Windows service.
    /// </summary>
    /// <param name="serviceName">Target SCM service name.</param>
    /// <param name="detail">Diagnostic message describing outcome.</param>
    /// <returns><c>true</c> if the DACL was applied; otherwise <c>false</c>.</returns>
    public static bool TryApplySelfProtectionDacl(string serviceName, out string detail)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(serviceName);

        if (!OperatingSystem.IsWindows())
        {
            detail = "Not running on Windows.";
            return false;
        }

        using var scm = OpenSCManagerW(null, null, ScManagerConnect);
        if (scm.IsInvalid)
        {
            detail = $"OpenSCManagerW failed: {new Win32Exception(Marshal.GetLastPInvokeError()).Message}";
            return false;
        }

        using var svc = OpenServiceW(scm, serviceName, ReadControl | WriteDac);
        if (svc.IsInvalid)
        {
            detail = $"OpenServiceW({serviceName}) failed: {new Win32Exception(Marshal.GetLastPInvokeError()).Message}";
            return false;
        }

        if (!ConvertStringSecurityDescriptorToSecurityDescriptorW(
                ProtectedServiceSddl,
                SddlRevision1,
                out LocalAllocSafeHandle sdHandle,
                out _))
        {
            detail = $"ConvertStringSecurityDescriptorToSecurityDescriptorW failed: {new Win32Exception(Marshal.GetLastPInvokeError()).Message}";
            return false;
        }

        using (sdHandle)
        {
            if (!SetServiceObjectSecurity(svc, DaclSecurityInformation, sdHandle.DangerousGetHandle()))
            {
                detail = $"SetServiceObjectSecurity failed: {new Win32Exception(Marshal.GetLastPInvokeError()).Message}";
                return false;
            }
        }

        detail = $"Applied protected SDDL to {serviceName}.";
        return true;
    }

    private sealed class SafeScHandle : SafeHandleZeroOrMinusOneIsInvalid
    {
        public SafeScHandle() : base(ownsHandle: true) { }

        protected override bool ReleaseHandle() => CloseServiceHandle(handle);
    }

    private sealed class LocalAllocSafeHandle : SafeHandleZeroOrMinusOneIsInvalid
    {
        public LocalAllocSafeHandle() : base(ownsHandle: true) { }

        protected override bool ReleaseHandle() => LocalFree(handle) == IntPtr.Zero;
    }

    [LibraryImport("advapi32.dll", StringMarshalling = StringMarshalling.Utf16, SetLastError = true)]
    private static partial SafeScHandle OpenSCManagerW(string? lpMachineName, string? lpDatabaseName, uint dwDesiredAccess);

    [LibraryImport("advapi32.dll", StringMarshalling = StringMarshalling.Utf16, SetLastError = true)]
    private static partial SafeScHandle OpenServiceW(SafeScHandle hSCManager, string lpServiceName, uint dwDesiredAccess);

    [LibraryImport("advapi32.dll", SetLastError = true)]
    [return: MarshalAs(UnmanagedType.Bool)]
    private static partial bool CloseServiceHandle(IntPtr hSCObject);

    [LibraryImport("advapi32.dll", StringMarshalling = StringMarshalling.Utf16, SetLastError = true)]
    [return: MarshalAs(UnmanagedType.Bool)]
    private static partial bool ConvertStringSecurityDescriptorToSecurityDescriptorW(
        string stringSecurityDescriptor,
        uint stringSDRevision,
        out LocalAllocSafeHandle securityDescriptor,
        out uint securityDescriptorSize);

    [LibraryImport("advapi32.dll", SetLastError = true)]
    [return: MarshalAs(UnmanagedType.Bool)]
    private static partial bool SetServiceObjectSecurity(
        SafeScHandle hService,
        uint dwSecurityInformation,
        IntPtr lpSecurityDescriptor);

    [LibraryImport("kernel32.dll", SetLastError = true)]
    private static partial IntPtr LocalFree(IntPtr hMem);
}
