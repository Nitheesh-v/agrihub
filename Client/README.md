# AgriHub client

React 19 + Vite single-page app. See the [root README](../README.md) for setup.

```bash
npm run dev     # proxy /api to http://127.0.0.1:5000
npm run lint
npm run build
```

## Layout

| Path | Purpose |
| --- | --- |
| `src/components/ui/primitives.jsx` | Button, Card, Input, Select, Badge, Stat, Alert, EmptyState, Spinner |
| `src/components/Toast.jsx` | Toast provider (replaces `alert()`) |
| `src/hooks/useToast.js` | `useToast()` and `useAsyncData()` |
| `src/hooks/useRazorpay.js` | Loads checkout, opens a server-created payment |
| `src/services/` | One module per API domain; all go through `api.js` |
| `src/pages/layouts/DashboardLayout.jsx` | The single shell used by all four roles |
| `src/routes/ProtectedRoute.jsx` | Token, verification, and role guards |

## Conventions

- Import through the `@/` alias.
- Use the primitives and Tailwind utility classes — no new `<style>{...}</style>` blocks.
- Never hardcode an API origin; leave `VITE_API_URL` unset in development.
- Surface errors with `useToast()`, using `err.friendlyMessage` (set by the axios interceptor).
