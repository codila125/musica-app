# Security

Thanks for taking the time to look. If you've found a way Musica could expose
someone's logins, their server or their phone, we want to hear about it.

## Reporting a problem

Please don't open a public issue. Instead, report it privately:

- through GitHub: **Security → Report a vulnerability** on this repository, or
- by email to **psb@psbaral.com.np**.

It helps to include the app version, the steps to reproduce the problem, and
what you think someone could do with it.

You'll get a reply within 7 days. We'll work out the fix with you and credit
you when it ships, unless you'd rather stay anonymous.

## Which versions get fixes

Only the latest release. Fixes in JavaScript reach people as over-the-air
updates. Fixes in the native layer come out as a new APK on the
[releases page](https://github.com/codila125/musica-app/releases) and on
[musica.psbaral.com.np](https://musica.psbaral.com.np).

## What counts

We especially want to know about:

- server logins or tokens leaking out of the app
- crash or diagnostic reports that still contain addresses, tokens or logins
  after redaction
- a malicious server response that can run code or read data on the phone

These are outside what we can fix:

- plain HTTP to a server you set up without HTTPS. Musica allows it on purpose
  for home servers, and warns before using it across the internet.
- problems in Jellyfin or Subsonic servers themselves. Please report those to
  their projects.
