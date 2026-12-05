# VenuQ Firestore Security Specification (Phase 0 — Payload-First TDD)

## 1. Data Invariants

1. **Normalized Unit Code Isolation**: Every property document lives at `properties/{unitCode}` where `unitCode` matches `^[A-Z0-9_-]{2,12}$` (uppercase normalized, e.g., `IN00`, `TN01`, `IN33001`, `INTN001`, `330001`, `PROP01`) and `data.code == unitCode`.
2. **Master Gate Parent Existence**: No sub-collection document (`users`, `venues`, `enquiries`, `payments`, `invoices`, `cashierTallies`, `nightAudits`, `masters`, `chatMessages`, `auditLogs`) can be created or updated under `properties/{unitCode}` unless the parent `properties/{unitCode}` document exists.
3. **Zero Plaintext Credential Storage**: Documents in `properties/{unitCode}/users/{userId}` MUST contain a salted SHA-256 `passwordHash` (`16–256` chars) and are strictly forbidden from containing `password` or `pin` fields.
4. **Immutable Core Identifiers & Timestamps**:
   - `properties/{unitCode}`: `code` and `createdAt` cannot change after creation; `IN00` corporate home property cannot be deleted.
   - `properties/{unitCode}/users/{userId}`: `id` and `assignedUnitCode` cannot be mutated in place; `SuperAdmin` root accounts cannot be deleted.
   - `properties/{unitCode}/auditLogs/{logId}`: Append-only (`update` and `delete` strictly denied).
5. **Bounded Strings & Arrays (Denial-of-Wallet Guard)**: Every document ID passes `isValidId()` (`^[a-zA-Z0-9_-]{1,128}$`), every string has explicit `.size()` bounds, and every list (`enabledModules`, `assignedModules`, `authorizedUnits`, `editableUnits`) is bounded in length.
6. **Strict Schema Keys (Anti-Shadow-Field)**: `properties/{unitCode}` and `properties/{unitCode}/users/{userId}` enforce `hasAll()` + `hasOnly()` allowlists rejecting injected ghost fields (e.g. `isSuperAdminOverride: true`).

## 2. The "Dirty Dozen" Attack Payloads (Must Return PERMISSION_DENIED)

1. **Lowercase / Malformed Unit Code**: Writing `properties/tn07` or `properties/A` -> rejected by `isValidUnitCode(unitCode)`.
2. **Unit Code Mismatch**: Writing `properties/TN07` with `{ code: "TN08" }` -> rejected by `incoming().code == unitCode`.
3. **Plaintext Password Injection**: Writing `properties/TN07/users/u1` with `{ password: "secret" }` -> rejected by `!('password' in data)` and `hasOnly(...)`.
4. **Legacy PIN Field Injection**: Writing `properties/TN07/users/u1` with `{ pin: "1234" }` -> rejected by `!('pin' in data)` and `hasOnly(...)`.
5. **Shadow / Ghost Field Injection**: Writing `properties/TN07` with `{ isVerifiedHack: true }` -> rejected by `data.keys().hasOnly(...)`.
6. **Orphaned User Creation**: Writing `properties/GHOST99/users/u1` when `properties/GHOST99` does not exist -> rejected by Master Gate `exists(/databases/$(database)/documents/properties/$(unitCode))`.
7. **Invalid Role Escalation Value**: Writing `properties/TN07/users/u1` with `{ role: "RootOwner" }` -> rejected by `isValidRole(data.role)`.
8. **Deleting Corporate Home Property `IN00`**: `DELETE properties/IN00` -> rejected by `unitCode != 'IN00'`.
9. **Deleting SuperAdmin Account**: `DELETE properties/IN00/users/local-superadmin-john` -> rejected by `existing().role != 'SuperAdmin'`.
10. **Mutating Immutable `createdAt` on Property**: Updating `properties/TN07` with altered `createdAt` -> rejected by `incoming().createdAt == existing().createdAt`.
11. **Mutating or Deleting Audit Log**: `UPDATE` or `DELETE` on `properties/TN07/auditLogs/log1` -> rejected by `allow update, delete: if false;`.
12. **Resource Poisoning / Oversized Field**: Writing a 200KB string into `properties/TN07` `name` or an invalid `unitCode` ID -> rejected by `isValidShortStr` and `isValidId`.
