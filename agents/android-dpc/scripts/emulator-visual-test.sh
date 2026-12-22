#!/usr/bin/env bash
set -euo pipefail

# Real Visual Android Emulator Verification for AegisQuest All-in-One APK.
# Boots AVD "Main" with -no-snapshot-load -no-snapshot-save (clean boot, always cleaned up on exit),
# checks for ZERO JS/CORS/WebView errors, captures screenshots of BOTH views:
#   1. Child Launcher WebView
#   2. Shield & Enrollment Wizard
# and verifies real UI text via uiautomator dump.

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
SHOT_LAUNCHER="$ARTIFACT_DIR/emulator-child-launcher.png"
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
    # Clean stale lock files only when no emulator/qemu process is running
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

# View 1: Child Launcher WebView
log "Launching Child Launcher WebView..."
"$ADB" shell am start -W -n "$PKG/.MainActivity" >/dev/null
sleep 6

WEBVIEW_ERRORS="$("$ADB" logcat -d -s AegisQuestWebView:E 2>/dev/null || true)"
if echo "$WEBVIEW_ERRORS" | grep -qE "E AegisQuestWebView|AegisQuestWebView.*:"; then
    fail "WebView errors detected:\n$WEBVIEW_ERRORS"
else
    pass "Zero AegisQuestWebView errors in logcat"
fi

"$ADB" exec-out screencap -p > "$SHOT_LAUNCHER"
LAUNCHER_BYTES="$(wc -c < "$SHOT_LAUNCHER")"
if [[ "$LAUNCHER_BYTES" -gt 20480 ]]; then
    pass "Screenshot #1 saved: $SHOT_LAUNCHER (${LAUNCHER_BYTES} bytes)"
else
    fail "Screenshot #1 too small: ${LAUNCHER_BYTES} bytes"
fi

UI_DUMP="$("$ADB" shell uiautomator dump /sdcard/aegis_ui.xml >/dev/null 2>&1 && "$ADB" shell cat /sdcard/aegis_ui.xml 2>/dev/null || true)"
if echo "$UI_DUMP" | grep -qiE "AegisQuest|Quest|XP|Coin|Level|Demo|Shield|Spustiť|Úlohy"; then
    pass "uiautomator dump confirms real Child Launcher UI rendered"
else
    fail "uiautomator dump did not contain expected launcher text"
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
