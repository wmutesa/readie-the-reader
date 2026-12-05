# Security policy

## Reporting a problem
Please report security issues privately to **engineering.willy.mutesa@gmail.com** with "Readie
security" in the subject. Include steps to reproduce. You will get an answer within a few days.
Please do not open a public issue for security problems.

## What Readie protects
- Imported files, notes and marks are processed locally and saved to IndexedDB.
- Open link sends the requested URL to Readie's Cloudflare Worker, which fetches the URL and
  returns the result. See the [privacy notice](https://readie.engineering-willy-mutesa.workers.dev/#privacy).
- The Worker serves fetched content with sandboxing and no-store headers. Follow the
  [launch checklist](https://github.com/wmutesa/readie-the-reader/issues/24) for verification status.

## Supported versions
Only the latest deployment of `main` is supported during the beta.
