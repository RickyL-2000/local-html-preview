# Security Policy

## Supported Versions

Only the latest release on the `main` branch receives security updates.

| Version | Supported          |
| ------- | ------------------ |
| 1.0.x   | :white_check_mark: |
| < 1.0   | :x:                |

## Reporting a Vulnerability

Please **do not** open a public GitHub issue for security vulnerabilities.

Instead, report vulnerabilities privately through **[GitHub Private Vulnerability Reporting](https://github.com/RickyL-2000/local-html-preview/security/advisories/new)**. Include:

1. Affected version / commit SHA and operating system;
2. Minimal reproduction steps or proof-of-concept request;
3. Impact assessment (for example: path traversal, unauthorized origin access, or host header bypass).

You can expect an initial acknowledgment within **72 hours** and a remediation timeline or fix once validated.

## Security Boundaries & Design

`local-html-preview` serves local HTML files to an embedded MCP App (`SEP-1865`) iframe inside Google Antigravity and enforces strict local isolation by default:

- **Loopback-only listener**: Binds exclusively to `127.0.0.1` on an ephemeral port (never `0.0.0.0`).
- **Per-process cryptographic token**: Every preview URL requires a fresh 192-bit random secret token (`/m/<token>/<mountId>/...`).
- **DNS rebinding defense**: Rejects HTTP requests whose `Host` header does not match `127.0.0.1:<port>` or `localhost:<port>`.
- **On-demand directory scoping**: Only directories of explicitly opened HTML files are mounted; `..` traversal and directory listings are blocked.
- **Sensitive path denylist**: Refuses to mount or follow symlinks into `~/.ssh`, `~/.gnupg`, `~/.aws`, `~/.kube`, `~/.netrc`, `~/.npmrc`, OS keychains, `/etc`, or Windows `System32`.
- **Optional `--allow-root` lockdown**: Supports restricting access strictly to specified root directories via `--allow-root` or `LOCAL_HTML_PREVIEW_ALLOW_ROOTS`.
