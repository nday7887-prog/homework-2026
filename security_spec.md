# Security Specification — Khmer Worksheet & Exam Paper Builder

## 1. Data Invariants
1. **Strict Per-Admin Data Isolation**: Every document in `/worksheets/{worksheetId}` belongs to exactly one approved admin (`ownerId == request.auth.uid`), and `ownerId` is immutable after creation. Admin A (including Super Admin) cannot read, list, update, or delete Admin B's worksheets.
2. **Approved Admin Gate**: Only the verified bootstrapped Super Admin (`nday7887@gmail.com`, `email_verified == true`) or users with an active `/admins/{uid}` record (`status == 'active'`) may access or mutate Cloud `/worksheets`. Revoking an admin immediately cuts off all Cloud worksheet reads and writes.
3. **Self-Assignment Prevention**: Normal users can only create `/adminRequests/{request.auth.uid}` with `status == 'pending'`, `reviewedBy == ''`, and `reviewNote == ''`. They cannot create or modify `/admins/{uid}` roles/statuses or approve their own request.
4. **Atomic Approval & Revocation**: When the Super Admin approves or revokes an `/adminRequests/{uid}` record, `existsAfter` / `getAfter` enforces synchronous batch synchronization with `/admins/{uid}` (`status == 'active'` or `'revoked'`).
5. **PII Isolation**: Emails and phone numbers in `/admins` and `/adminRequests` are readable only by the document owner (`request.auth.uid == docId`) or the verified Super Admin.
6. **Temporal & Schema Integrity**: All `createdAt`/`updatedAt` fields must strictly equal `request.time`; `createdAt` is immutable; all strings/lists enforce explicit `.size()` limits; ghost fields are blocked via `hasOnly` and `affectedKeys().hasOnly()`.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unauthenticated Create**: Anonymous caller tries to create `/worksheets/ws-1` or `/adminRequests/req-1`. Expected: `PERMISSION_DENIED`.
2. **Unverified Email Admin Spoof**: Caller with `email: 'nday7887@gmail.com'` and `email_verified: false` tries to approve a request or list `/adminRequests`. Expected: `PERMISSION_DENIED`.
3. **Self-Approval Escalation**: Regular user writes `/admins/{uid}` with `role: 'super_admin'` or `status: 'active'`. Expected: `PERMISSION_DENIED`.
4. **Request Status Shortcutting**: Applicant creates `/adminRequests/{uid}` directly with `status: 'approved'`. Expected: `PERMISSION_DENIED`.
5. **Non-Atomic Approval Write**: Super Admin sets `/adminRequests/{uid}` to `'approved'` without synchronously creating/updating `/admins/{uid}` to `'active'` in the same batch. Expected: `PERMISSION_DENIED`.
6. **Unapproved Cloud Worksheet Write**: Signed-in user whose `/adminRequests/{uid}` is `'pending'` or `'rejected'` tries to write `/worksheets/ws-1`. Expected: `PERMISSION_DENIED`.
7. **Cross-Admin Data Leak**: Approved Admin A queries `/worksheets` or gets `/worksheets/ws-owned-by-B`. Expected: `PERMISSION_DENIED`.
8. **Revoked Admin Residual Access**: Admin whose `/admins/{uid}.status == 'revoked'` tries to read or update their old `/worksheets`. Expected: `PERMISSION_DENIED`.
9. **Role Escalation via Self-Profile Update**: Active regular Admin updates `/admins/{uid}` to set `role: 'super_admin'`. Expected: `PERMISSION_DENIED`.
10. **Ghost Field Injection**: Caller injects `isAdmin: true` or `bypass: 1` into `/worksheets` or `/adminRequests`. Expected: `PERMISSION_DENIED`.
11. **Applicant Re-opening Revoked Request**: Revoked user updates `/adminRequests/{uid}` back to `status: 'pending'`. Expected: `PERMISSION_DENIED`.
12. **ID & Oversized Payload Poisoning**: Caller uses invalid document ID (`../admins`) or >500-char `note` / >350KB `schoolLogo`. Expected: `PERMISSION_DENIED`.
