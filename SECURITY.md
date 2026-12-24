# Security Policy

## Reporting a Vulnerability

Do not open a public issue for a security vulnerability.

Report suspected vulnerabilities privately to the repository owner with:

- A clear description of the issue
- Steps to reproduce it
- Any relevant URLs or screenshots
- The potential impact

Please allow reasonable time for a response and remediation before public disclosure.

## Credential Safety

Never commit Supabase service-role keys, database passwords, access tokens, private API keys, or session data. The Supabase publishable browser key is intentionally public, but Row Level Security must still protect write operations.
