# Security Policy

## Supported versions

Only the latest release receives security fixes. JavaScript fixes ship as
over-the-air updates; native fixes ship as a new APK on
[musica.psbaral.com.np](https://musica.psbaral.com.np).

## Reporting a vulnerability

Please do not open a public issue for security problems.

Report privately through GitHub (Security → Report a vulnerability) or by email
to **psb@psbaral.com.np**. Include the app version, steps to reproduce, and the
impact you expect.

You can expect an acknowledgement within 7 days. Fixes are coordinated with
the reporter, and credit is given unless you prefer otherwise.

## Scope

In scope:

- Exposure of server credentials or tokens stored by the app
- Error reports leaking URLs, tokens, or credentials despite redaction
- Code execution or data access through a malicious server response

Out of scope:

- Cleartext HTTP to servers you configure without HTTPS — this is allowed on
  purpose for self-hosted servers on a local network
- Vulnerabilities in Jellyfin or Subsonic servers themselves
