#!/usr/bin/env bash
set -euo pipefail

# Comprehensive Android Emulator Anti-Hack Penetration Test for AegisQuest DPC.
# Supports DUAL MODE:
#   - FORTRESS MODE (Device Owner) when AVD has no pre-existing accounts
#   - STANDARD GUARD MODE (Device Admin + Accessibility Guard + Usage Access) when Google accounts exist
# Boots AVD "Main" (or $AVD_NAME) with -no-snapshot-save and ALWAYS cleans up on exit.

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
ACCESSIBILITY_SVC="$PKG/$PKG.guard.AegisQuestAccessibilityService"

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

log "Installing $APK_PATH..."
"$ADB" install -r -t "$APK_PATH" >/dev/null
"$ADB" logcat -c >/dev/null 2>&1 || true

# Launch MainActivity & verify process alive
log "Launching MainActivity..."
"$ADB" shell am start -n "$PKG/.MainActivity" >/dev/null
sleep 2
if "$ADB" shell pidof "$PKG" | tr -d '\r' | grep -qE '[0-9]+'; then
    pass "App launched and running (pid=$("$ADB" shell pidof "$PKG" | tr -d '\r'))"
else
    fail "App process not found after launch"
fi

# 10. Always run Hack #10a & #10b FIRST (before uninstall tests!)
log "Running Hack #10a (forged Break-Glass) and Hack #10b (live sync 10.0.2.2:4000)..."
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

# Try activating Fortress Mode (Device Owner)
log "Attempting Fortress Mode (dpm set-device-owner $RECEIVER)..."
DO_OUT="$("$ADB" shell dpm set-device-owner "$RECEIVER" 2>&1 || true)"
echo "[antihack] dpm result: $DO_OUT"

if echo "$DO_OUT" | grep -qi "Success:"; then
    log "=== MODE: FORTRESS_DEVICE_OWNER ==="

    "$ADB" shell am broadcast \
        -n "$CMD_RECEIVER" \
        -a app.aegisquest.dpc.ACTION_APPLY_TEST_POLICY \
        --ez keepAdbForTest true 2>&1 || true
    sleep 2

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

    if "$ADB" uninstall "$PKG" >/dev/null 2>&1; then
        fail "Hack #1: Uninstall succeeded (MUST FAIL!)"
    else
        pass "Hack #1: Uninstall blocked by Device Owner"
    fi

    check_restriction "no_apps_control" "Hack #2: Apps control blocked"

    if echo "$USER_DUMP" | grep -q "no_install_unknown_sources_globally" && echo "$USER_DUMP" | grep -q "no_install_apps"; then
        pass "Hack #3: Sideload & app installs blocked"
    else
        fail "Hack #3: Missing no_install_unknown_sources_globally or no_install_apps"
    fi

    CREATE_USER_OUT="$("$ADB" shell pm create-user HackKid 2>&1 || true)"
    if echo "$CREATE_USER_OUT" | grep -q "Success:"; then
        CREATED_USER_ID="$(echo "$CREATE_USER_OUT" | sed -n 's/.*id \([0-9][0-9]*\).*/\1/p' | head -n 1)"
        [[ -n "$CREATED_USER_ID" ]] && "$ADB" shell pm remove-user "$CREATED_USER_ID" >/dev/null 2>&1 || true
        fail "Hack #4: Second user HackKid created (MUST FAIL!)"
    else
        pass "Hack #4: Multi-user creation blocked (DISALLOW_ADD_USER)"
    fi

    check_restriction "no_add_managed_profile" "Hack #5: Dual workspace / managed profile blocked"
    check_restriction "no_config_date_time" "Hack #6: System clock tampering blocked"

    if echo "$USER_DUMP" | grep -q "no_config_private_dns" && echo "$USER_DUMP" | grep -q "no_config_vpn"; then
        pass "Hack #7: Private DNS & foreign VPN blocked"
    else
        fail "Hack #7: Missing no_config_private_dns or no_config_vpn"
    fi

    if echo "$USER_DUMP" | grep -q "no_safe_boot" && echo "$USER_DUMP" | grep -q "no_factory_reset"; then
        pass "Hack #8: Safe mode & factory reset blocked"
    else
        fail "Hack #8: Missing no_safe_boot or no_factory_reset"
    fi

    if "$ADB" shell dpm remove-active-admin "$RECEIVER" >/dev/null 2>&1; then
        fail "Hack #9: Device Admin removed (MUST FAIL!)"
    else
        pass "Hack #9: Device Admin removal blocked"
    fi
else
    log "=== MODE: STANDARD_GUARD (Google accounts present — no wipe needed!) ==="

    # Activate Device Admin + Accessibility Guard + Usage Access + Overlay
    "$ADB" shell dpm set-active-admin "$RECEIVER" 2>&1 || true
    "$ADB" shell settings put secure enabled_accessibility_services "$ACCESSIBILITY_SVC"
    "$ADB" shell settings put secure accessibility_enabled 1
    "$ADB" shell appops set "$PKG" GET_USAGE_STATS allow
    "$ADB" shell appops set "$PKG" SYSTEM_ALERT_WINDOW allow

    # Wait for AegisQuestAccessibilityService to actually bind (up to 12s)
    log "Waiting for AegisQuestAccessibilityService to bind..."
    for _ in 1 2 3 4 5 6 7 8 9 10 11 12; do
        if "$ADB" shell dumpsys accessibility 2>/dev/null | grep -q "AegisQuestAccessibilityService"; then
            log "AegisQuestAccessibilityService bound."
            break
        fi
        sleep 1
    done
    sleep 1

    check_settings_intercept() {
        local label="$1"
        local expected_category="$2"
        shift 2
        # Dismiss any previous LockOverlayActivity cleanly before launching next Settings screen
        "$ADB" shell input keyevent KEYCODE_HOME >/dev/null 2>&1 || true
        sleep 1
        "$ADB" logcat -c >/dev/null 2>&1 || true
        "$ADB" shell am start -W "$@" >/dev/null 2>&1 || true

        local matched=""
        for _ in 1 2 3 4 5 6 7 8; do
            local guard_log
            guard_log="$("$ADB" logcat -d -s AegisQuestGuard:W 2>/dev/null || true)"
            matched="$(echo "$guard_log" | grep "BLOCKED_TAMPER $expected_category" | head -n 1 || true)"
            if [[ -n "$matched" ]]; then
                break
            fi
            sleep 1
        done

        if [[ -n "$matched" ]]; then
            pass "$label ($(echo "$matched" | xargs))"
        else
            fail "$label (expected BLOCKED_TAMPER $expected_category in AegisQuestGuard logcat)"
        fi
    }

    # SG-2..SG-6: Settings Anti-Tamper interceptions (category-specific + polled)
    check_settings_intercept "SG-2: App Info for AegisQuest intercepted" "APP_INFO_SELF" \
        -a android.settings.APPLICATION_DETAILS_SETTINGS -d "package:$PKG"
    check_settings_intercept "SG-3: User Settings intercepted" "USER_SETTINGS" \
        -a android.settings.USER_SETTINGS
    check_settings_intercept "SG-4: Date & Time Settings intercepted" "DATE_TIME_SETTINGS" \
        -a android.settings.DATE_SETTINGS
    check_settings_intercept "SG-5: VPN Settings intercepted" "VPN_DNS_SETTINGS" \
        -a android.settings.VPN_SETTINGS
    check_settings_intercept "SG-6: Accessibility Settings intercepted" "ACCESSIBILITY_SETTINGS" \
        -a android.settings.ACCESSIBILITY_SETTINGS

    # SG-7: Remove Device Admin guard check
    if "$ADB" shell dpm remove-active-admin "$RECEIVER" >/dev/null 2>&1; then
        fail "SG-7: Device Admin removed (MUST FAIL!)"
    else
        pass "SG-7: Device Admin removal blocked"
    fi

    # SG-1: Uninstall blocked by active Device Admin (run last!)
    if "$ADB" uninstall "$PKG" >/dev/null 2>&1; then
        fail "SG-1: Uninstall succeeded (MUST FAIL when Device Admin is active!)"
    else
        pass "SG-1: Uninstall blocked by active Device Admin"
    fi
fi

echo ""
log "Summary: PASS=$PASS_COUNT FAIL=$FAIL_COUNT"
if [[ $FAIL_COUNT -gt 0 ]]; then
    exit 1
fi
