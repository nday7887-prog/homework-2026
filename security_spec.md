# Security Specification — Khmer Worksheet & Exam Paper Builder

## 1. Data Invariants
1. Every document in `/worksheets/{worksheetId}` belongs to exactly one owner (`ownerId == request.auth.uid`), and `ownerId` is immutable after creation.
2. Only authenticated users with verified emails (`request.auth.token.email_verified == true`) may create, update, or delete worksheets.
3. Unauthenticated users or non-owners cannot read (`get` or `list`) another teacher's worksheets.
4. All worksheet IDs must strictly match `^[a-zA-Z0-9_\-]+$` with length 1–128 characters.
5. `createdAt` and `updatedAt` must strictly equal `request.time` on creation, `createdAt` is immutable on update, and `updatedAt` must strictly equal `request.time` on update.
6. All strings and arrays enforce explicit `.size()` bounds; `meta` and top-level documents reject unknown/ghost fields via `hasOnly`.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unauthenticated Create**: Anonymous caller tries to create `/worksheets/ws-1`. Expected: `PERMISSION_DENIED`.
2. **Unverified Email Write**: Signed-in user with `email_verified: false` attempts write. Expected: `PERMISSION_DENIED`.
3. **Identity Spoofing on Create**: User A sets `ownerId: "user-b"`. Expected: `PERMISSION_DENIED`.
4. **Ghost / Shadow Field Injection**: User injects `isAdmin: true` or `role: "admin"` on create or update. Expected: `PERMISSION_DENIED`.
5. **Cross-Tenant Get**: User B reads `/worksheets/ws-owned-by-A`. Expected: `PERMISSION_DENIED`.
6. **Blanket List Query**: User B queries `/worksheets` without filtering `ownerId == request.auth.uid`. Expected: `PERMISSION_DENIED`.
7. **Owner Transfer Attack**: User A tries to update `ownerId` to `"user-b"`. Expected: `PERMISSION_DENIED`.
8. **CreatedAt Tampering**: User sets `createdAt` to past timestamp or modifies `createdAt` on update. Expected: `PERMISSION_DENIED`.
9. **Client Timestamp Forgery on Update**: User omits `request.time` for `updatedAt` on update. Expected: `PERMISSION_DENIED`.
10. **ID Poisoning**: Caller uses a 200-char or invalid-character document ID (`../admin` or `a`.repeat(200)). Expected: `PERMISSION_DENIED`.
11. **Oversized Meta / Title Poisoning**: Caller sends 5,000-char `title` or >350KB `schoolLogo`. Expected: `PERMISSION_DENIED`.
12. **Type Poisoning on Update**: Caller updates `questionCount` to string `"ten"` or `sections` to string `"{}"`. Expected: `PERMISSION_DENIED`.
