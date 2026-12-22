export type UidRole = 'ADMIN' | 'CHILD' | 'UNMANAGED';

export interface UidEntry {
  uid: number;
  role: 'ADMIN' | 'CHILD';
  username?: string;
  childProfileId?: string;
}

export class UidPolicyRouter {
  private readonly entries = new Map<number, UidEntry>();

  registerAdmin(uid: number, username?: string): void {
    this.entries.set(uid, { uid, role: 'ADMIN', username });
  }

  registerChild(uid: number, childProfileId: string, username?: string): void {
    this.entries.set(uid, { uid, role: 'CHILD', childProfileId, username });
  }

  unregister(uid: number): boolean {
    return this.entries.delete(uid);
  }

  classifyUid(uid: number): UidRole {
    return this.entries.get(uid)?.role ?? 'UNMANAGED';
  }

  isEnforced(uid: number): boolean {
    return this.classifyUid(uid) === 'CHILD';
  }

  getEntry(uid: number): UidEntry | undefined {
    return this.entries.get(uid);
  }

  getEnforcedChildUids(): number[] {
    const uids: number[] = [];
    for (const entry of this.entries.values()) {
      if (entry.role === 'CHILD') {
        uids.push(entry.uid);
      }
    }
    return uids.sort((a, b) => a - b);
  }

  getAdminUids(): number[] {
    const uids: number[] = [];
    for (const entry of this.entries.values()) {
      if (entry.role === 'ADMIN') {
        uids.push(entry.uid);
      }
    }
    return uids.sort((a, b) => a - b);
  }
}
