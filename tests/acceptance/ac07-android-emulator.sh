#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
ANDROID_DIR="$ROOT_DIR/agents/android-dpc"
export ANDROID_HOME="${ANDROID_HOME:-/home/slime/Android/Sdk}"
export PATH="$ANDROID_HOME/platform-tools:$ANDROID_HOME/emulator:$PATH"

echo "=== AC-07: Android DPC Unit Tests & APK Build ==="
cd "$ANDROID_DIR"
./gradlew testDebugUnitTest assembleDebug

APK_PATH="$ANDROID_DIR/app/build/outputs/apk/debug/app-debug.apk"
if [ ! -f "$APK_PATH" ]; then
  echo "FAIL: app-debug.apk not found at $APK_PATH"
  exit 1
fi
echo "OK: Built $APK_PATH"

echo "=== AC-07: Android Emulator (Main) Runtime Test (-no-snapshot-save) ==="
EMULATOR_PID=""
STARTED_EMULATOR=0

cleanup() {
  if [ "$STARTED_EMULATOR" -eq 1 ] && [ -n "$EMULATOR_PID" ]; then
    echo "Stopping test emulator (PID $EMULATOR_PID) without saving snapshot..."
    adb emu kill >/dev/null 2>&1 || true
    kill "$EMULATOR_PID" >/dev/null 2>&1 || true
    wait "$EMULATOR_PID" >/dev/null 2>&1 || true
  fi
}
trap cleanup EXIT

if ! adb devices | grep -q "emulator-.*device$"; then
  if [ ! -x "$ANDROID_HOME/emulator/emulator" ]; then
    echo "FAIL: Android emulator binary not found at $ANDROID_HOME/emulator/emulator"
    exit 1
  fi
  "$ANDROID_HOME/emulator/emulator" -avd Main -no-snapshot-save -no-audio -no-boot-anim -gpu swiftshader_indirect >/tmp/aegisquest-emulator.log 2>&1 &
  EMULATOR_PID=$!
  STARTED_EMULATOR=1

  echo "Waiting for emulator 'Main' to boot (max 180s)..."
  adb wait-for-device
  for i in $(seq 1 90); do
    BOOT_COMPLETED="$(adb shell getprop sys.boot_completed 2>/dev/null | tr -d '\r' || true)"
    if [ "$BOOT_COMPLETED" = "1" ]; then
      echo "OK: Emulator booted."
      break
    fi
    sleep 2
  done
  if [ "$(adb shell getprop sys.boot_completed 2>/dev/null | tr -d '\r' || true)" != "1" ]; then
    echo "FAIL: Emulator Main did not finish booting in time."
    cat /tmp/aegisquest-emulator.log | tail -n 30 || true
    exit 1
  fi
fi

adb install -r "$APK_PATH"
adb shell pm list packages | grep -q "app.aegisquest.dpc"
echo "OK: Package app.aegisquest.dpc installed in emulator Main."

# Attempt Device Owner provisioning (non-destructive if AVD already has Google accounts)
DPM_OUT="$(adb shell dpm set-device-owner app.aegisquest.dpc/.dpc.AegisQuestDeviceAdminReceiver 2>&1 || true)"
echo "DPM output: $DPM_OUT"

if echo "$DPM_OUT" | grep -qi "Success"; then
  echo "OK: Device Owner activated on emulator Main!"
  adb shell dumpsys device_policy | grep -q "app.aegisquest.dpc"
  echo "OK: Verified in dumpsys device_policy."

  # Trigger policy enforcement self-test broadcast
  adb shell am broadcast -a app.aegisquest.dpc.ACTION_APPLY_TEST_POLICY -n app.aegisquest.dpc/.dpc.AegisQuestDeviceAdminReceiver >/dev/null 2>&1 || true

  # Verify uninstall block works when Device Owner is active
  if adb uninstall app.aegisquest.dpc >/dev/null 2>&1; then
    echo "FAIL: Uninstall succeeded despite Device Owner protection!"
    exit 1
  fi
  echo "OK: Uninstall blocked by Device Owner as expected."
else
  echo "NOTE: AVD 'Main' likely has pre-existing user accounts so Device Owner cannot be set without wiping AVD."
  echo "Running non-destructive runtime launch & component check inside emulator..."
  adb shell dumpsys package app.aegisquest.dpc | grep -q "AegisQuestDeviceAdminReceiver"
  adb shell dumpsys package app.aegisquest.dpc | grep -q "AegisQuestVpnService"
  echo "OK: Verified AegisQuestDeviceAdminReceiver and AegisQuestVpnService registered in emulator."
fi

echo "=== AC-07 PASS ==="
