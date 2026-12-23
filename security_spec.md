# M2Commerce SupplyOS Security Specification (Phase 0)

## 1. Data Invariants & Role Matrix

Roles (source of truth: `/users/{uid}` and verified bootstrapped admin email `davinanup@gmail.com`):
- `buyer_admin`: Full read/write on all collections (except immutable `auditLogs` update/delete), manages user roles and supplier bindings, approves POs past `Compliance Gate`, edits global `/settings/global`.
- `buyer_analyst`: Read on all buyer collections; create/update on `suppliers`, `skus`, `rfqs`, `quotes` (not `Awarded`), `purchaseOrders` (only `Draft` and `Compliance Gate`); cannot modify `/settings/global`, `/users`, or approve POs past `Compliance Gate`.
- `supplier`: Bound to an explicit `supplierId`. Read-only on own `/suppliers/{supplierId}`, assigned `/rfqs` (`supplierId in invitedSupplierIds`), own `/quotes`, and own `/purchaseOrders`. Can update own supplier `docs` checklist and own non-awarded quote spec/price fields only. Zero read access to `/skus`, `/settings`, `/auditLogs`, other suppliers, or `/users`.
- `pending` / `revoked`: Zero read/write access to any business collection. Can only read their own `/users/{uid}` and `/users/{uid}/private/profile`.

## 2. The "Dirty Dozen" Adversarial Payloads

1. **Self-Assigned Admin on Signup**: New user creates `/users/{uid}` with `role: "buyer_admin", status: "active"` -> `PERMISSION_DENIED`.
2. **Email Spoofing Attack**: Attacker sends token `email: "davinanup@gmail.com", email_verified: false` -> `PERMISSION_DENIED`.
3. **Role Escalation Update**: `buyer_analyst` or `supplier` updates `/users/{uid}` with `role: "buyer_admin"` -> `PERMISSION_DENIED`.
4. **Supplier Margin Leak**: Active `supplier` runs `get` or `list` on `/skus` -> `PERMISSION_DENIED`.
5. **Cross-Supplier Quote Read**: Supplier A (`SUP-CN-004`) reads `/quotes/QT-005` owned by `SUP-CN-001` -> `PERMISSION_DENIED`.
6. **Supplier Award Injection**: Supplier updates own quote setting `status: "Awarded"` or `freightRatePerKgInr: "1.000"` -> `PERMISSION_DENIED`.
7. **Uninvited RFQ Snooping**: Supplier A queries `/rfqs` not containing `SUP-CN-004` in `invitedSupplierIds` -> `PERMISSION_DENIED`.
8. **Analyst Cap Bypass**: `buyer_analyst` promotes PO from `Compliance Gate` to `Deposit Paid (30%)` -> `PERMISSION_DENIED`.
9. **Analyst Settings Tamper**: `buyer_analyst` updates `/settings/global` `fx.bankSpreadPct` -> `PERMISSION_DENIED`.
10. **Shadow Field Injection**: Writer injects undeclared `isVerified: true` into `/suppliers/{id}` or `/quotes/{id}` -> `PERMISSION_DENIED`.
11. **Audit Log Tamper/Delete**: Even `buyer_admin` attempts `update` or `delete` on `/auditLogs/{eventId}` -> `PERMISSION_DENIED`.
12. **Resource Poisoning & Bad Timestamp**: Create with 200-char ID or forged `createdAt` not matching `request.time` -> `PERMISSION_DENIED`.
