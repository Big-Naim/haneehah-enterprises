# Haneehah owner portal

This is the private owner dashboard for Haneehah Enterprises.

- Vercel project root directory: `owner-portal`
- Suggested Vercel project name: `haneehah-owner-portal`
- Uses the existing Supabase project and public anon key.
- Product, homepage image, order, review, and policy mutations are restricted by Supabase RLS to the owner Auth UUID.
- Use `pages.html` to edit privacy, returns/refunds, and terms content.
- Use `manage.html` to update order status and approve or delete reviews.
- The storefront remains a separate deployment.

Do not add a Supabase service-role key to this static frontend.
