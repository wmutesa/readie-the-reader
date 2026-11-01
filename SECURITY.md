# Security policy

## Reporting a problem
Please report security issues privately to **engineering.willy.mutesa@gmail.com** with "PRIME Reader
security" in the subject. Include steps to reproduce. You will get an answer within a few days.
Please do not open a public issue for security problems.

## What PRIME Reader protects
- Documents, notes and marks stay in the user's browser (IndexedDB). They are never uploaded.
- The site only talks to itself. A strict Content-Security-Policy and other headers are sent with every
  response (`apps/reader/public/_headers`).
- The only server code is the link fetcher (`worker/proxy.js`): GET only, custom-header check,
  http/https only, private addresses refused, length/size/time limits, responses sandboxed, optional
  rate limit. See `docs/ARCHITECTURE.md` §6.

## Supported versions
Only the latest deployment of `main` is supported during the beta.
