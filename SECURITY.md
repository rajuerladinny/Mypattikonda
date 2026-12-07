# Security policy

## Reporting a problem

Please don't report security problems in public GitHub issues or pull requests.

Use GitHub's **Report a vulnerability** button in this repository's **Security** tab. If the button isn't there,
use the contact listed at `/.well-known/security.txt` on the live site. Don't include real passwords or other people's personal data in
a report.

## Responsible disclosure

Describe the steps to reproduce the problem with sample data, and its possible impact. Don't access other
people's data, and don't run tests that could slow down or break the live site.

## How the site protects data

[docs/SECURITY.md](docs/SECURITY.md) explains what the code does (passwords, two-step sign-in, roles, activity
log, browser security headers, rate limits, private fields) and what has to be set up when deploying.
