# Haneehah Supabase backend

Production project: `Haneehah-store` (`bwcvdkiyxgblccaddqlf`, eu-west-1).

## Current admin foundation

The following migrations are applied to production:

- `20261226204732_haneehah_admin_foundation_rbac_payments_inventory`
- `20261226204819_staff_profile_email_and_owner_management_grants`
- `20261226204914_allow_inventory_staff_to_restock_orders`
- `20261226204926_haneehah_order_payment_inventory_audit_triggers`
- `20261226204931_fix_payment_status_trigger_return`
- `20261226204951_tighten_staff_rls_and_index_admin_tables`
- `20261226205118_consolidate_review_read_policy`
- `20261226205151_expand_admin_activity_audit_coverage`
- `20261226205224_restrict_order_payment_status_to_payment_trigger`
- `20261226205230_require_order_permission_for_bulk_restock`
- `20261226205330_add_permission_checked_inventory_adjustment_rpc`
- `20261226205342_limit_content_staff_to_storefront_content`
- `20261226205422_apply_staff_permissions_to_storage_uploads`
- `20261226205444_enforce_manual_payment_verification_and_totals`

The original project predated migration tracking. These are the first tracked production migrations; do not run a blind `db push` or migration repair against this project. First compare the live schema and migration history.

## Roles

- `owner`: full access; can invite staff and change roles.
- `manager`: operational management, excluding staff administration.
- `orders_staff`: orders, payment recording, delivery updates and customer lookup.
- `inventory_staff`: inventory operations and restocking.
- `content_staff`: homepage, store policies and reviews; product catalogue is read-only.
- `finance_staff`: payment verification and financial reporting.

Authorization is checked in Postgres through `private.has_permission(text)` and RLS. Frontend visibility is only a convenience, never the security boundary. Staff profiles live in `public.staff_profiles`; do not trust `user_metadata` for permissions.

## Manual payments and delivery

- Payment records are stored in `public.payments`.
- New payment records must be pending. Only finance/manager-authorised staff can verify or reject them; the database stamps the verifier and time, prevents verified payments exceeding the order total, and recalculates order payment status from verified records.
- Supported methods: bank transfer, cash, other.
- Delivery progress is tracked on `public.orders.delivery_status`; fulfilment is managed manually.
- Inventory adjustments use the permission-checked `public.adjust_inventory(jsonb)` RPC and are recorded in `public.inventory_movements`.
- Order placement and restocking add inventory movement records; activity events are recorded in `public.activity_logs`.
- The order management page records manual payment entries, supports payment verification by managers/finance, and tracks manual delivery status.

## Staff invitations

Inventory staff adjust stock only through `public.adjust_inventory(jsonb)`, which checks the inventory permission and writes a movement ledger entry. Restocking selected orders additionally requires order-update permission.

The owner-only Edge Function is deployed as `invite-staff`. Source: `supabase/functions/invite-staff/index.ts`.

Before sending the first invitation, add this exact URL to Supabase Dashboard → Authentication → URL Configuration → Redirect URLs:

`https://haneehah-owner-portal.vercel.app/accept-invite.html`

The Edge Function uses the Supabase server-side service-role secret from the Edge Function environment. Never put that secret in a browser file or GitHub.

## Important operational notes

- Do not grant staff direct access to service-role credentials.
- Keep `private.has_permission` and privileged functions' search paths locked down.
- The anonymous checkout function is intentionally SECURITY DEFINER because it performs a single atomic stock deduction + order insert. The authenticated restock function is SECURITY DEFINER but checks `private.has_permission('inventory.manage')` before acting. These intentional exceptions are flagged by the Security Advisor and must remain tightly scoped.
- Existing orders created before inventory movement tracking are not backfilled automatically.
- Before future schema changes, take a backup and add a reviewed migration file to source control.
