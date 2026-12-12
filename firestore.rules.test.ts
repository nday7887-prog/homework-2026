/**
 * Security Rules Verification Suite (Dirty Dozen Adversarial Payloads)
 * Intended for @firebase/rules-unit-testing against Firestore Emulator.
 */
export const dirtyDozenCases = [
  { name: 'Unauthenticated create on worksheets or adminRequests', expected: 'PERMISSION_DENIED' },
  { name: 'Unverified email spoofing Super Admin email', expected: 'PERMISSION_DENIED' },
  { name: 'Self-approval escalation writing /admins/{uid}', expected: 'PERMISSION_DENIED' },
  { name: 'Request status shortcutting creating status=approved', expected: 'PERMISSION_DENIED' },
  { name: 'Non-atomic approval without matching /admins/{uid} batch write', expected: 'PERMISSION_DENIED' },
  { name: 'Unapproved user writing /worksheets/{id}', expected: 'PERMISSION_DENIED' },
  { name: 'Cross-admin get or unscoped list on /worksheets', expected: 'PERMISSION_DENIED' },
  { name: 'Revoked admin attempting read or write on /worksheets', expected: 'PERMISSION_DENIED' },
  { name: 'Regular admin trying to elevate role to super_admin', expected: 'PERMISSION_DENIED' },
  { name: 'Ghost field injection on create or update', expected: 'PERMISSION_DENIED' },
  { name: 'Revoked user resetting adminRequest status back to pending', expected: 'PERMISSION_DENIED' },
  { name: 'Document ID poisoning or oversized field payload', expected: 'PERMISSION_DENIED' },
] as const;
