# Security policy

## Reporting a vulnerability

Please **do not** open a public issue for security problems. Email the maintainers with:

- a description of the issue and its impact,
- steps to reproduce,
- the affected endpoint or file.

You will get an acknowledgement within 3 working days.

## Deployment checklist

AgriHub handles real money and identity documents, so a few things must be verified before it goes
in front of users:

1. **Secrets.** `server/.env` must never be committed (it is git-ignored). Rotate
   `JWT_SECRET`, `MONGO_URI` credentials, and both Razorpay keys if they have ever been exposed.
   `JWT_SECRET` must be at least 32 random characters — the server refuses to boot in production
   otherwise.
2. **Admin accounts** are created only with `npm run seed:admin`. The public registration endpoint
   rejects `role: "admin"`.
3. **CORS** must list your real frontend origin in `CLIENT_ORIGINS`. The default only allows
   localhost.
4. **Verification documents** are stored as URLs supplied by users. Treat them as sensitive PII:
   they are visible only to admins, but you are responsible for retention and access policy.
5. **Payment amounts** are computed server-side and re-verified against Razorpay before settlement.
   Do not reintroduce endpoints that accept an amount from the request body.

## Implemented safeguards

| Area | Measure |
| --- | --- |
| Passwords | bcrypt (cost 12), never returned by any endpoint (`select: false` + `toJSON` scrub) |
| Sessions | JWT with configurable expiry; expired tokens are reported distinctly from tampered ones |
| Brute force | `express-rate-limit` on `/api/auth` (20 attempts / 15 min / IP) |
| Authorisation | Every contract mutation verifies the caller owns the contract or is its approved farmer |
| Verification gate | Enforced per-route with `requireVerified`, not by string-matching the URL |
| Payments | HMAC verified with `crypto.timingSafeEqual`, amount bound to a stored `Payment` record |
| Input | Every model field is explicitly validated; request bodies are whitelisted, not spread |
| Errors | Central handler; internal messages and stack traces only appear outside production |
| Transport/headers | `helmet` defaults, JSON body capped at 100 kB |
