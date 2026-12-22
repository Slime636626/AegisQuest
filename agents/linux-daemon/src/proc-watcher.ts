import fs from 'node:fs';
import path from 'node:path';

export interface ChildProcessInfo {
  pid: number;
  uid: number;
  name: string;
  cmdline: string;
}

function parseStatus(content: string): { uid: number; name: string } | null {
  let uid: number | null = null;
  let name = '';

  for (const line of content.split('\n')) {
    if (line.startsWith('Name:')) {
      name = line.slice(5).trim();
    } else if (line.startsWith('Uid:')) {
      const parts = line.slice(4).trim().split(/\s+/);
      const realUid = Number(parts[0]);
      if (Number.isInteger(realUid) && realUid >= 0) {
        uid = realUid;
      }
    }
  }

  if (uid === null) return null;
  return { uid, name };
}

export function scanChildProcesses(
  childUids: readonly number[],
  procRoot = '/proc',
): ChildProcessInfo[] {
  const targetSet = new Set(childUids);
  if (targetSet.size === 0) return [];

  let entries: string[];
  try {
    entries = fs.readdirSync(procRoot);
  } catch {
    return [];
  }

  const results: ChildProcessInfo[] = [];

  for (const entry of entries) {
    if (!/^\d+$/.test(entry)) continue;
    const pid = Number(entry);
    const statusPath = path.join(procRoot, entry, 'status');

    let statusRaw: string;
    try {
      statusRaw = fs.readFileSync(statusPath, 'utf8');
    } catch {
      // Process may have exited or is unreadable
      continue;
    }

    const parsed = parseStatus(statusRaw);
    if (!parsed || !targetSet.has(parsed.uid)) continue;

    let cmdline = '';
    try {
      cmdline = fs
        .readFileSync(path.join(procRoot, entry, 'cmdline'), 'utf8')
        .replace(/\0/g, ' ')
        .trim();
    } catch {
      cmdline = '';
    }

    results.push({
      pid,
      uid: parsed.uid,
      name: parsed.name,
      cmdline,
    });
  }

  return results.sort((a, b) => a.pid - b.pid);
}
