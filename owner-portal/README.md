# Haneehah owner portal

This is the private owner dashboard for Haneehah Enterprises.

- Vercel project root directory: `owner-portal`
- Suggested Vercel project name: `haneehah-owner-portal`
- Uses the existing Supabase project and public anon key.
- Product and homepage image mutations are restricted by Supabase RLS to the owner Auth user.
- The storefront remains a separate deployment.

Do not add a Supabase service-role key to this static frontend.
