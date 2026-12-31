# Haneehah Admin Expansion

This branch introduces a unified Shopify-inspired workspace at `workspace.html` while retaining the existing owner portal pages. The pre-change production state is preserved on `backup/pre-admin-evolution-2026-12-26`.

## Preview and rollout

1. Review `supabase/migrations/20261226220000_haneehah_commerce_admin_expansion.sql`.
2. Apply it to a staging Supabase project first, then test RLS using each staff role.
3. Apply to production only after a database backup and explicit approval.
4. Deploy the branch as a Vercel preview; do not merge until all regression tests pass.

## Modules

Customer directory and profile editing; promotions; sales and verified-payment analytics; suppliers; draft purchase orders; stock valuation; activity log; notifications; responsive navigation.

## Known phase-two work before production

- Enforce discount redemption in a server-side transactional checkout RPC and persist discount snapshots on orders.
- Implement atomic purchase-order receiving with inventory movement ledger entries and weighted-average cost updates.
- Add customer identity merge/duplicate review and order backfill reconciliation.
- Add notifications from order/payment/stock events and recipient targeting.
- Add tests for RLS, purchase order receiving, discount limits, and analytics reconciliation.
- The current purchase order UI creates draft header and line separately; do not use it for receiving stock until transactional receiving RPC is implemented.
- Profit is not shown until cost history and expense treatment are complete.
