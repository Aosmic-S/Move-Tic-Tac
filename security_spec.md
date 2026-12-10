# Security Specification — Move Tic Tac

## Data Invariants
1. All `/users/{userId}` documents are strictly owner-scoped (`request.auth.uid == userId`).
2. `allow list` on `/users` is explicitly denied (`false`) to prevent account enumeration.
3. No unverified writes (`request.auth.token.email_verified == true` is required for writes).
4. Immutable ownership/audit fields (`uid`, `createdAt`) cannot be altered after creation.
5. `createdAt` and `updatedAt` must equal `request.time`.
6. Every field type, string length, numeric range, enum value, and exact allowed key set (`hasAll` / `hasOnly`) is enforced via `isValidUserProfile`.
7. No PII fields (`email`, `phone`, `address`) are persisted in `/users/{userId}`.

## Dirty Dozen Adversarial Payloads (Expected: PERMISSION_DENIED)
1. Unauthenticated `get` on `/users/u1`
2. Authenticated `list` query on `/users`
3. Cross-user `get` or `update` (`auth.uid = u2` accessing `/users/u1`)
4. Unverified email (`email_verified = false`) attempting `create` on `/users/u1`
5. Shadow field injection (`isAdmin: true`) on `create` or `update`
6. Identity spoofing (`uid: "u2"` inside `/users/u1`)
7. Client-forged `createdAt` or `updatedAt` timestamp not equal to `request.time`
8. Altering `uid` or `createdAt` on `update`
9. Oversized `playerName` (> 20 chars) or empty string (`""`)
10. Invalid `avatarId` or `theme` enum value
11. Negative or absurd `wins` (`-1` or `9999999`) or `matchesPlayed < wins`
12. Poisoned document ID (`invalid/id` or > 128 chars)
