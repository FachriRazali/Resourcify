# Resourcify Firestore Security Specification

## 1. Data Invariants
1. **User Profile PII Isolation**: User profiles in `/users/{userId}` contain PII (`email`, `phone`, `address`) and are strictly readable only by the owning user (`request.auth.uid == userId`) or an Admin (`isAdmin()`).
2. **No Self-Assigned Privileges or Balances**: A newly created `/users/{userId}` document must have `role == 'resident'` (unless created by the bootstrapped admin email with `email_verified == true`), `ecocoin_balance <= 50` (welcome bonus), `total_waste_kg == 0`, and `ecocoins_earned_all_time <= 50`.
3. **Atomic Redemption Ledger**: Creating a `/redemptions/{redemptionId}` document requires an atomic `writeBatch` that deducts the exact `reward.ecocoin_cost` from `/users/{uid}.ecocoin_balance` and decrements `/rewards/{rewardId}.stock` by 1 (`getAfter` check).
4. **Pickup State Locking**: Residents may create `/pickups/{pickupId}` only with `status == 'Pending'` and `ecocoins_awarded == 0`. Only an Admin can transition a `Pending` pickup to `Approved` or `Rejected`. Terminal states (`Approved`, `Rejected`) cannot be modified by residents.
5. **Strict Server Timestamps**: All `createdAt` and `updatedAt` fields must equal `request.time`.

## 2. Dirty Dozen Adversarial Payloads
1. **Unauthenticated read** of `/users/uid_1` -> `PERMISSION_DENIED`
2. **Unverified email** (`email_verified: false`) trying to write `/pickups/pk_1` -> `PERMISSION_DENIED`
3. **Self-assigned admin role** on `/users/uid_1` creation (`role: 'admin'`) -> `PERMISSION_DENIED`
4. **Self-minted EcoCoins** on `/users/uid_1` update (`ecocoin_balance: 99999`) -> `PERMISSION_DENIED`
5. **Cross-user PII read** (`uid_2` reading `/users/uid_1`) -> `PERMISSION_DENIED`
6. **Ghost shadow field** (`isVerified: true`) on `/pickups/pk_1` create -> `PERMISSION_DENIED`
7. **Pre-approved pickup spoofing** (`status: 'Approved'`, `ecocoins_awarded: 500`) by resident -> `PERMISSION_DENIED`
8. **Oversized ID poisoning** (`pickupId` > 128 chars or invalid chars) -> `PERMISSION_DENIED`
9. **Client timestamp spoofing** (`createdAt` != `request.time`) -> `PERMISSION_DENIED`
10. **Non-admin reward catalog mutation** (`create`/`delete` on `/rewards/r1` by resident) -> `PERMISSION_DENIED`
11. **Unlinked redemption without balance deduction** (`create` `/redemptions/red_1` without atomic `/users/{uid}` debit) -> `PERMISSION_DENIED`
12. **Blanket list query** on `/pickups` without `resident_id == request.auth.uid` filter by non-admin -> `PERMISSION_DENIED`
