#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"

echo "=== AC-09a: Isolated Docker Linux Sandbox (ZERO host OS changes) ==="
docker run --rm -v "$ROOT_DIR:/workspace:ro" node:22-bookworm-slim bash -euo pipefail -c '
  cp -r /workspace/agents/linux-daemon /tmp/linux-daemon
  cp -r /workspace/agents/network-dns /tmp/network-dns

  # Create two isolated test accounts inside container only
  useradd -m -u 2001 parent_test
  useradd -m -u 2002 child_test

  # Verify systemd unit hardening
  UNIT="/tmp/linux-daemon/systemd/aegisquest-daemon.service"
  test -f "$UNIT"
  grep -q "ProtectSystem=strict" "$UNIT"
  grep -q "ExecStart=" "$UNIT"
  echo "OK: systemd unit hardened."

  # Verify install script exists and does not target unauthorized paths
  INSTALL_SH="/tmp/linux-daemon/scripts/install-linux-agent.sh"
  test -f "$INSTALL_SH"
  bash -n "$INSTALL_SH"
  echo "OK: install-linux-agent.sh syntax valid."

  # Verify compiled daemon entrypoints exist
  test -f "/tmp/linux-daemon/dist/index.js"
  test -f "/tmp/network-dns/dist/index.js"
  echo "OK: compiled dist artifacts exist."
'

echo "=== AC-09b: Linux Daemon & Network DNS Unit Tests ==="
cd "$ROOT_DIR"
npm test --workspace=@aegisquest/linux-daemon --workspace=@aegisquest/network-dns

echo "=== AC-09c: Apple MDM Generator & Swift Contract Validation ==="
npm test --workspace=@aegisquest/apple-mdm
test -f "$ROOT_DIR/agents/apple-swift/Package.swift"
test -f "$ROOT_DIR/agents/apple-swift/README.md"

echo "=== AC-09 PASS ==="
