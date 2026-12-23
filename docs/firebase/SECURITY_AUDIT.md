# Firebase Security Rules Audit — AegisQuest (`aegisquest-1a37c`)

**Scope:** `firestore.rules`, `storage.rules`, `firestore.indexes.json`, `firebase.json`  
**Auditor:** `firebase-security-rules-auditor` checklist (Devil's Advocate Red-Team Review)  
**Status:** Production prototype — review & run emulator unit tests before broad public launch.

## Red-Team Assessment (JSON)

```json
{
  "score": 5,
  "summary": "Strict multi-tenant familyId isolation via Firebase Auth custom claims, comprehensive create+update domain validators with type/range/size/allowlist checks, immutable append-only reward_ledger, hard photo-proof enforcement on quest_submissions, and 5 MB image-only family-scoped Storage rules.",
  "findings": [
    {
      "check": "Authority Source (users / families bootstrap)",
      "severity": "minor",
      "issue": "POST/create on /families/{familyId} relies on request.auth.uid == ownerUid before custom claims are refreshed. If client creates a family directly without backend Admin SDK, the caller must obtain refreshed custom claims (familyId, role: 'PARENT') before reading/writing subcollections.",
      "recommendation": "Keep family creation routed through the backend (/api/families/create) which mints custom claims atomically via Admin SDK, or tighten /families create to require request.auth.token.familyId == familyId in production."
    },
    {
      "check": "Path Scoping (proofUrl external HTTPS)",
      "severity": "minor",
      "issue": "isValidProofUrl permits any https:// URL in addition to family-scoped families/{familyId}/proofs/* Storage paths.",
      "recommendation": "Once Firebase Storage (Blaze plan) is enabled, restrict proofUrl strictly to the project bucket prefix or families/{familyId}/proofs/* paths."
    },
    {
      "check": "Query Alignment & Composite Indexes",
      "severity": "minor",
      "issue": "Firestore list queries on child-readable collections (devices, quests, quest_submissions, reward_ledger, exception_requests) must include a where('childId', '==', auth.token.childId) filter to satisfy isSelfChild rules.",
      "recommendation": "Always include the childId equality filter in child-facing Firestore SDK queries and deploy firestore.indexes.json."
    }
  ]
}
```

## Devil's Advocate Attack Matrix

| # | Attack Vector | Result | Rule Defense |
|---|---|---|---|
| 1 | Public list exploit (unauthenticated read) | **Blocked** | Default deny + `isAuthenticated()` on every match block; zero `allow read: true` rules. |
| 2 | Cross-tenant read/write (Family B → Family A) | **Blocked** | `isFamilyMember(familyId)` requires `request.auth.token.familyId == familyId`. |
| 3 | Update bypass (create valid, update invalid / 1MB string) | **Blocked** | Every `allow update` calls the exact `isValidX(...)` validator + size/range limits. |
| 4 | Ownership hijacking (create with another `ownerUid` / `userId`) | **Blocked** | `users` requires `userId == request.auth.uid`; `families` requires `ownerUid == request.auth.uid`. |
| 5 | Ownership hijacking (update `ownerUid`, `familyId`, `childId`) | **Blocked** | `areImmutableFieldsUnchanged(...)` protects all ownership/tenant keys. |
| 6 | Immutable field modification (`createdAt`, `submittedAt`, `reward_ledger`) | **Blocked** | `createdAt`/`submittedAt` immutable; `reward_ledger` has `allow update: if false; allow delete: if false;`. |
| 7 | Type juggling (number in string field, string in timestamp) | **Blocked** | Explicit `is string`, `is int`, `is number`, `is bool`, `is timestamp` checks on every field. |
| 8 | Required field omission | **Blocked** | `hasRequiredFields([...])` enforced on both `create` and `update`. |
| 9 | Resource exhaustion / DoS | **Blocked** | Every string field has max length, `badges` <= 100, `details` <= 20 keys, `proofBase64` <= 700,000 chars, Storage <= 5 MB. |
| 10 | Privilege escalation (child sets `role: 'PARENT'` or reads parent PII) | **Blocked** | `role` comes solely from `request.auth.token.role` custom claim; `/users/{uid}` is owner-only and `role` is immutable. |
| 11 | Schema pollution (`extraData: 'payload'`) | **Blocked** | `hasOnlyAllowedFields([...])` on every validator. |
| 12 | Invalid state transition (re-approving `APPROVED` quest submission) | **Blocked** | `resource.data.status == 'PENDING'` required before transitioning to `APPROVED` or `REJECTED`. |
| 13 | Photo proof bypass (`requiresPhotoProof == true` with empty proof) | **Blocked** | Hard rule `!questRequiresPhotoProof(familyId, data.questId) || hasPhotoProof(data, familyId)` in `isValidQuestSubmission`. |
| 14 | Storage path traversal / oversized non-image upload | **Blocked** | `storage.rules` enforces `filename.matches('^[a-zA-Z0-9._-]{1,128}$')`, `size <= 5 MB`, `image/(jpeg\|jpg\|png\|webp\|heic\|heif)`. |
| 15 | Child tampering with `tamper_events` / `location_pings` / `reward_ledger` | **Blocked** | Append-only (`update: false`, `delete: false`); children cannot read `tamper_events` or `location_pings`. |

## Storage Note (Blaze Plan Fallback)

Firebase Storage requires the Blaze plan on `aegisquest-1a37c`. Until Blaze is enabled:
- Backend defaults to `STORAGE_PROVIDER=local` (`LocalDiskBlobStorage` / `InMemoryBlobStorage`).
- `storage.rules` and `GcsBlobStorage` adapter are complete and ready for immediate activation once Storage is provisioned.
