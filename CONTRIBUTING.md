# Contributing

## Setup

```bash
npm run setup   # installs both workspaces and creates .env files
npm run dev     # API on :5000, web on :5173
```

## Before opening a pull request

```bash
npm run verify   # lint + unit tests + production build
```

CI runs exactly this, plus the integration suite.

## Conventions

**Structure.** Controllers handle HTTP only — parse the request, call a service or model, return a
response. Business rules belong in `server/services/` or on the Mongoose model. Route files should be
a table of paths and middleware, nothing more.

**Errors.** Throw `AppError.badRequest(...)` / `.notFound(...)` / `.forbidden(...)`. Never
`res.status(500).json({ message: err.message })` — the central handler formats and logs errors, and
only leaks details outside production.

**Validation.** Use the helpers in `server/utils/validate.js` (`requireString`, `requireNumber`,
`requireEnum`, `pick`). Never spread `req.body` into a model — that is a mass-assignment bug.

**Money.** Amounts are whole rupees as `Number` everywhere except Razorpay calls, which use paise
via `razorpayService.toPaise()`. Never trust an amount supplied by the client.

**Frontend.** Use the primitives in `Client/src/components/ui/primitives.jsx` and the `useToast()`
hook. Avoid new `<style>{...}</style>` blocks — the codebase is on Tailwind now.

## Tests

- `server/test/unit/` — pure logic, no database. Fast, always run.
- `server/test/integration/` — supertest against an in-memory MongoDB. Skipped automatically if a
  mongod binary is unavailable.

New endpoints should ship with at least an authorisation test (does a wrong-role user get 403?) and a
validation test (does bad input get 400?).
