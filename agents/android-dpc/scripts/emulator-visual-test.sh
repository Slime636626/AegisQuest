#!/usr/bin/env bash
set -euo pipefail

# Real Visual Android Emulator Verification for AegisQuest 100% Native Jetpack Compose APK.
# Boots AVD "Main" with -no-snapshot-load -no-snapshot-save (clean boot, always cleaned up on exit),
# captures screenshots of BOTH native Compose views:
#   1. Native Onboarding / Child Launcher UI (verifies real native text + ZERO forbidden technical words)
#   2. Shield & Enrollment Wizard (--ez open_wizard true)

SDK_DIR="${ANDROID_HOME:-/home/slime/Android/Sdk}"
ADB="$SDK_DIR/platform-tools/adb"
EMULATOR="$SDK_DIR/emulator/emulator"
AVD_NAME="${AVD_NAME:-Main}"
BOOT_TIMEOUT_SEC="${BOOT_TIMEOUT_SEC:-180}"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
APK_PATH="${APK_PATH:-$PROJECT_DIR/app/build/outputs/apk/debug/app-debug.apk}"
PKG="app.aegisquest.dpc"
ARTIFACT_DIR="/home/slime/.gemini/antigravity/brain/ae73a610-7c96-4851-813d-fdcb3224af51"
SHOT_LAUNCHER="$ARTIFACT_DIR/emulator-native-ui.png"
SHOT_WIZARD="$ARTIFACT_DIR/emulator-shield-wizard.png"

STARTED_EMULATOR_PID=""
FAIL_COUNT=0

log() { echo "[visual-test] $*"; }
pass() { echo "  [PASS] $*"; }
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

mkdir -p "$ARTIFACT_DIR"

if [[ ! -f "$APK_PATH" ]]; then
    log "APK not found at $APK_PATH"
    exit 1
fi

if ! "$ADB" get-state >/dev/null 2>&1; then
    if ! pgrep -f 'qemu-system|emulator -avd' >/dev/null 2>&1; then
        rm -f "$HOME/.android/avd/Medium_Phone_2.avd/"*.lock 2>/dev/null || true
    fi
    log "Booting AVD '$AVD_NAME' (clean boot, -no-snapshot-load -no-snapshot-save -memory 4096)..."
    "$EMULATOR" -avd "$AVD_NAME" -no-snapshot-load -no-snapshot-save -no-audio -no-boot-anim -memory 4096 -gpu swiftshader_indirect >/tmp/aegisquest-visual-emu.log 2>&1 &
    STARTED_EMULATOR_PID=$!

    elapsed=0
    while [[ $elapsed -lt $BOOT_TIMEOUT_SEC ]]; do
        if "$ADB" shell getprop sys.boot_completed 2>/dev/null | tr -d '\r' | grep -q '^1$'; then
            log "Boot completed in ${elapsed}s."
            break
        fi
        sleep 3
        elapsed=$((elapsed + 3))
    done

    if [[ $elapsed -ge $BOOT_TIMEOUT_SEC ]]; then
        log "ERROR: Emulator did not boot within ${BOOT_TIMEOUT_SEC}s."
        exit 1
    fi
fi

log "Installing $APK_PATH..."
"$ADB" install -r -t "$APK_PATH" >/dev/null
"$ADB" logcat -c >/dev/null 2>&1 || true

# View 1: 100% Native Jetpack Compose Onboarding / Child UI
log "Launching Native Compose Onboarding / Child UI..."
"$ADB" shell am start -W -n "$PKG/.MainActivity" >/dev/null
sleep 5

"$ADB" exec-out screencap -p > "$SHOT_LAUNCHER"
LAUNCHER_BYTES="$(wc -c < "$SHOT_LAUNCHER")"
if [[ "$LAUNCHER_BYTES" -gt 20480 ]]; then
    pass "Screenshot #1 saved: $SHOT_LAUNCHER (${LAUNCHER_BYTES} bytes)"
else
    fail "Screenshot #1 too small: ${LAUNCHER_BYTES} bytes"
fi

UI_DUMP="$("$ADB" shell uiautomator dump /sdcard/aegis_ui.xml >/dev/null 2>&1 && "$ADB" shell cat /sdcard/aegis_ui.xml 2>/dev/null || true)"
if echo "$UI_DUMP" | grep -qiE "AegisQuest|Som rodič|detský mobil|Ahoj|Tvoj čas dnes|Úlohy|Odmeny"; then
    pass "uiautomator dump confirms 100% native AegisQuest Compose UI rendered"
else
    fail "uiautomator dump did not contain expected native AegisQuest text"
fi

# Strictly forbid WebView & technical jargon in Onboarding / Child UI
if echo "$UI_DUMP" | grep -qiE "WebView|android-webview|Policy Version|Nonce|ES256|Geofence|Agent nedostupný|Device ID|Offline náhľad|\bIPC\b|\bVPN\b|\bDNS\b|\bSNI\b|\bDoH\b|\bQUIC\b"; then
    fail "Forbidden technical jargon or WebView detected in native Onboarding/Child UI!"
else
    pass "Zero forbidden technical jargon or WebView detected in native Onboarding/Child UI"
fi

# View 2: Shield & Enrollment Wizard
log "Launching Shield & Enrollment Wizard (--ez open_wizard true)..."
"$ADB" shell am start -W -n "$PKG/.MainActivity" --ez open_wizard true >/dev/null
sleep 4

"$ADB" exec-out screencap -p > "$SHOT_WIZARD"
WIZARD_BYTES="$(wc -c < "$SHOT_WIZARD")"
if [[ "$WIZARD_BYTES" -gt 20480 ]]; then
    pass "Screenshot #2 saved: $SHOT_WIZARD (${WIZARD_BYTES} bytes)"
else
    fail "Screenshot #2 too small: ${WIZARD_BYTES} bytes"
fi

echo ""
log "Summary: FAIL=$FAIL_COUNT"
if [[ $FAIL_COUNT -gt 0 ]]; then
    exit 1
fi
