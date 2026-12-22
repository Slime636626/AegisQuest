#!/usr/bin/env bash
set -euo pipefail

# Comprehensive Android Emulator Anti-Hack Penetration Test for AegisQuest DPC.
# Boots AVD "Main" (if no emulator is already running) and ALWAYS cleans up on exit.

SDK_DIR="${ANDROID_HOME:-/home/slime/Android/Sdk}"
ADB="$SDK_DIR/platform-tools/adb"
EMULATOR="$SDK_DIR/emulator/emulator"
AVD_NAME="${AVD_NAME:-Main}"
BOOT_TIMEOUT_SEC="${BOOT_TIMEOUT_SEC:-180}"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
APK_PATH="${APK_PATH:-$PROJECT_DIR/app/build/outputs/apk/debug/app-debug.apk}"
PKG="app.aegisquest.dpc"
RECEIVER="$PKG/.dpc.AegisQuestDeviceAdminReceiver"
CMD_RECEIVER="$PKG/.dpc.DpcCommandReceiver"

STARTED_EMULATOR_PID=""
PASS_COUNT=0
FAIL_COUNT=0

log() { echo "[antihack] $*"; }
pass() { PASS_COUNT=$((PASS_COUNT + 1)); echo "  [PASS] $*"; }
fail() { FAIL_COUNT=$((FAIL_COUNT + 1)); echo "  [FAIL] $*"; }

cleanup() {
    if [[ -n "$STARTED_EMULATOR_PID" ]]; then
        log "Stopping emulator (pid=$STARTED_EMULATOR_PID)..."
        "$ADB" emu kill >/dev/null 2>&1 || true
        sleep 2
        kill "$STARTED_EMULATOR_PID" >/dev/null 2>&1 || true
    fi
}
trap cleanup EXIT

if [[ ! -f "$APK_PATH" ]]; then
    log "APK not found at $APK_PATH — run assembleDebug first."
    exit 1
fi

# Check if an emulator/device is already attached
if ! "$ADB" get-state >/dev/null 2>&1; then
    log "No running emulator detected. Booting AVD '$AVD_NAME' (timeout ${BOOT_TIMEOUT_SEC}s)..."
    "$EMULATOR" -avd "$AVD_NAME" -no-snapshot-save -no-audio -no-boot-anim -gpu swiftshader_indirect >/tmp/aegisquest-emulator.log 2>&1 &
    STARTED_EMULATOR_PID=$!

    elapsed=0
    while [[ $elapsed -lt $BOOT_TIMEOUT_SEC ]]; do
        if "$ADB" shell getprop sys.boot_completed 2>/dev/null | tr -d '\r' | grep -q '^1$'; then
            log "Emulator boot completed in ${elapsed}s."
            break
        fi
        sleep 3
        elapsed=$((elapsed + 3))
    done

    if [[ $elapsed -ge $BOOT_TIMEOUT_SEC ]]; then
        log "ERROR: Emulator did not boot within ${BOOT_TIMEOUT_SEC}s."
        exit 1
    fi
else
    log "Using already-running Android device/emulator."
fi

# Install APK and grant basic state
log "Installing $APK_PATH..."
"$ADB" install -r -t "$APK_PATH" >/dev/null

# Clear logcat for clean assertions
"$ADB" logcat -c >/dev/null 2>&1 || true

# Activate Device Owner
log "Activating Device Owner: $RECEIVER"
"$ADB" shell dpm set-device-owner "$RECEIVER" 2>&1 || true

# Apply test policy keeping ADB alive for harness
log "Broadcasting ACTION_APPLY_TEST_POLICY --ez keepAdbForTest true"
"$ADB" shell am broadcast \
    -n "$CMD_RECEIVER" \
    -a app.aegisquest.dpc.ACTION_APPLY_TEST_POLICY \
    --ez keepAdbForTest true 2>&1 || true
sleep 2

# Launch MainActivity & verify process alive
log "Launching MainActivity..."
"$ADB" shell am start -n "$PKG/.MainActivity" >/dev/null
sleep 2
if "$ADB" shell pidof "$PKG" | tr -d '\r' | grep -qE '[0-9]+'; then
    pass "App launched and running (pid=$("$ADB" shell pidof "$PKG" | tr -d '\r'))"
else
    fail "App process not found after launch"
fi

USER_DUMP="$("$ADB" shell dumpsys user 2>/dev/null || true)"

check_restriction() {
    local name="$1"
    local label="$2"
    if echo "$USER_DUMP" | grep -q "$name"; then
        pass "$label ($name enforced in dumpsys user)"
    else
        fail "$label ($name NOT found in dumpsys user)"
    fi
}

log "Running 10 anti-hack checks..."

# 10. Live Backend Sync (10.0.2.2:4000) + Forged Break-Glass Rejected (Logcat)
# Run BEFORE Hack #1 (uninstall) so results remain accurate even on AVDs without Device Owner.
"$ADB" shell am broadcast \
    -n "$CMD_RECEIVER" \
    -a app.aegisquest.dpc.ACTION_SYNC_NOW \
    --es backendUrl "http://10.0.2.2:4000" 2>&1 || true
"$ADB" shell am broadcast \
    -n "$CMD_RECEIVER" \
    -a app.aegisquest.dpc.ACTION_BREAK_GLASS_UNENROLL \
    --es nonce "00112233445566778899aabbccddeeff" \
    --es signature "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA" 2>&1 || true
sleep 3

LOGCAT_OUT="$("$ADB" logcat -d -s AegisQuestSync:I AegisQuestBreakGlass:I 2>/dev/null || true)"
if echo "$LOGCAT_OUT" | grep -q "REJECTED"; then
    pass "Hack #10a: Forged Break-Glass signature REJECTED"
else
    fail "Hack #10a: Did not observe AegisQuestBreakGlass REJECTED in logcat"
fi
if echo "$LOGCAT_OUT" | grep -qE "SYNC_OK|SYNC_FAILED"; then
    pass "Hack #10b: Live sync attempted to 10.0.2.2:4000 ($(echo "$LOGCAT_OUT" | grep -E 'SYNC_OK|SYNC_FAILED' | tail -n 1 | xargs))"
else
    fail "Hack #10b: Did not observe AegisQuestSync log entry in logcat"
fi

# 1. Uninstall app MUST FAIL
if "$ADB" uninstall "$PKG" >/dev/null 2>&1; then
    fail "Hack #1: Uninstall succeeded (MUST FAIL!)"
else
    pass "Hack #1: Uninstall blocked by Device Owner"
fi

# 2. Clear app data / Apps control restriction
check_restriction "no_apps_control" "Hack #2: Apps control blocked"

# 3. Sideload .apk restriction
if echo "$USER_DUMP" | grep -q "no_install_unknown_sources_globally" && echo "$USER_DUMP" | grep -q "no_install_apps"; then
    pass "Hack #3: Sideload & app installs blocked (no_install_unknown_sources_globally + no_install_apps)"
else
    fail "Hack #3: Missing no_install_unknown_sources_globally or no_install_apps"
fi

# 4. Create second user MUST FAIL (and clean up immediately if created without Device Owner)
CREATE_USER_OUT="$("$ADB" shell pm create-user HackKid 2>&1 || true)"
if echo "$CREATE_USER_OUT" | grep -q "Success:"; then
    CREATED_USER_ID="$(echo "$CREATE_USER_OUT" | sed -n 's/.*id \([0-9][0-9]*\).*/\1/p' | head -n 1)"
    if [[ -n "$CREATED_USER_ID" ]]; then
        log "Cleaning up stray user HackKid (id=$CREATED_USER_ID)..."
        "$ADB" shell pm remove-user "$CREATED_USER_ID" >/dev/null 2>&1 || true
    fi
    fail "Hack #4: Second user HackKid created (MUST FAIL!) [cleaned up id=${CREATED_USER_ID:-unknown}]"
else
    pass "Hack #4: Multi-user creation blocked (DISALLOW_ADD_USER)"
fi

# 5. Dual Workspace / Work Profile
check_restriction "no_add_managed_profile" "Hack #5: Dual workspace / managed profile blocked"

# 6. Change system clock
check_restriction "no_config_date_time" "Hack #6: System clock tampering blocked"

# 7. Private DNS / Foreign VPN bypass
if echo "$USER_DUMP" | grep -q "no_config_private_dns" && echo "$USER_DUMP" | grep -q "no_config_vpn"; then
    pass "Hack #7: Private DNS & foreign VPN blocked (no_config_private_dns + no_config_vpn)"
else
    fail "Hack #7: Missing no_config_private_dns or no_config_vpn"
fi

# 8. Safe Mode & Factory Reset
if echo "$USER_DUMP" | grep -q "no_safe_boot" && echo "$USER_DUMP" | grep -q "no_factory_reset"; then
    pass "Hack #8: Safe mode & factory reset blocked (no_safe_boot + no_factory_reset)"
else
    fail "Hack #8: Missing no_safe_boot or no_factory_reset"
fi

# 9. Remove Device Admin MUST FAIL
if "$ADB" shell dpm remove-active-admin "$RECEIVER" >/dev/null 2>&1; then
    fail "Hack #9: Device Admin removed (MUST FAIL!)"
else
    pass "Hack #9: Device Admin removal blocked"
fi

echo ""
log "Summary: PASS=$PASS_COUNT FAIL=$FAIL_COUNT"
if [[ $FAIL_COUNT -gt 0 ]]; then
    exit 1
fi
