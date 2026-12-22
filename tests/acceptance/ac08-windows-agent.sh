#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
WIN_DIR="$ROOT_DIR/agents/windows-service"

echo "=== AC-08: Windows .NET 10 Build, xUnit Tests & win-x64 Publish ==="
cd "$WIN_DIR"

if [ ! -f "AegisQuest.Windows.sln" ]; then
  echo "FAIL: AegisQuest.Windows.sln missing in $WIN_DIR"
  exit 1
fi

dotnet test AegisQuest.Windows.sln --configuration Release --verbosity minimal
dotnet build AegisQuest.Windows.sln -c Release --no-restore

OUT_DIR="$WIN_DIR/artifacts/win-x64"
rm -rf "$OUT_DIR"
dotnet publish "$WIN_DIR/src/AegisQuest.Windows.Service/AegisQuest.Windows.Service.csproj" \
  -c Release -r win-x64 --no-self-contained -o "$OUT_DIR"

if [ ! -f "$OUT_DIR/AegisQuest.Windows.Service.dll" ]; then
  echo "FAIL: Published AegisQuest.Windows.Service.dll not found in $OUT_DIR"
  exit 1
fi
if [ ! -f "$OUT_DIR/AegisQuest.Windows.Service.exe" ]; then
  echo "FAIL: Published AegisQuest.Windows.Service.exe not found in $OUT_DIR"
  exit 1
fi
echo "OK: Published win-x64 binaries to $OUT_DIR"

PS1="$WIN_DIR/scripts/install-windows-agent.ps1"
if [ ! -f "$PS1" ]; then
  echo "FAIL: Missing $PS1"
  exit 1
fi

for needle in "AegisQuestGuardService" "LocalSystem" "DnsOverHttpsMode"; do
  if ! grep -q "$needle" "$PS1"; then
    echo "FAIL: $PS1 missing required token '$needle'"
    exit 1
  fi
done

echo "=== AC-08 PASS ==="
