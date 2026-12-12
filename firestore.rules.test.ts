/**
 * Security Rules Verification Suite (Dirty Dozen Adversarial Payloads)
 * Intended for @firebase/rules-unit-testing against Firestore Emulator.
 */
export const dirtyDozenCases = [
  { name: 'Unauthenticated create', expected: 'PERMISSION_DENIED' },
  { name: 'Unverified email write', expected: 'PERMISSION_DENIED' },
  { name: 'Identity spoofing on create (ownerId mismatch)', expected: 'PERMISSION_DENIED' },
  { name: 'Ghost field injection (isAdmin: true)', expected: 'PERMISSION_DENIED' },
  { name: 'Cross-tenant get by non-owner', expected: 'PERMISSION_DENIED' },
  { name: 'Unscoped list query without ownerId == auth.uid', expected: 'PERMISSION_DENIED' },
  { name: 'Owner transfer attempt on update', expected: 'PERMISSION_DENIED' },
  { name: 'createdAt immutability violation', expected: 'PERMISSION_DENIED' },
  { name: 'Forged updatedAt not matching request.time', expected: 'PERMISSION_DENIED' },
  { name: 'Document ID poisoning (>128 chars or invalid chars)', expected: 'PERMISSION_DENIED' },
  { name: 'Oversized title or logo payload', expected: 'PERMISSION_DENIED' },
  { name: 'Invalid field types (questionCount string / sections string)', expected: 'PERMISSION_DENIED' },
] as const;
