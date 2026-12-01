# 🌾 AgriHub

**Contract farming and a direct produce marketplace for farmers, buyers, and agri-companies.**

AgriHub lets companies publish crop contracts that farmers can apply for, funds those contracts in
milestone-based stages, and runs the whole agreement — signature, staged payments, harvest and final
settlement — in one place. Separately, farmers can list surplus produce and buyers can purchase it
directly, with no intermediary.

---

## What's actually built

| Capability | Where |
| --- | --- |
| Role-based auth (farmer / buyer / company / admin) | `server/controllers/authController.js` |
| Admin document verification workflow | `server/pages/AdminPanel.jsx`, `server/routes/adminRoutes.js` |
| Contract creation with staged payment schedule | `server/controllers/contractController.js` |
| Farmer applications → company approval → agreement generation | same file |
| Two-party digital signature flow | `POST /api/contracts/sign` |
| Staged funding via Razorpay (sowing / growth / harvest) | `POST /api/contracts/stage/order` + `/stage/verify` |
| Final settlement + offline (bank/cheque) payment recording | `/final/order`, `/manual-payment` |
| Auto-generated PDF agreement | `server/utils/agreementPdf.js` |
| Produce marketplace with cart, checkout, and stock decrement | `server/controllers/cropController.js`, `orderController.js`, `paymentController.js` |
| Risk sharing + crop insurance on contracts | `server/models/Contract.js` |

---

## Tech stack

- **Frontend** — React 19, Vite, React Router 7, Redux Toolkit, Tailwind CSS
- **Backend** — Node.js 20+, Express 5, Mongoose 9
- **Database** — MongoDB
- **Payments** — Razorpay (order → checkout → server-side HMAC + amount verification)
- **Documents** — PDFKit

---

## Getting started

**Prerequisites:** Node 20+, and MongoDB running locally (or an Atlas connection string).

```bash
git clone https://github.com/Nitheesh-v/agrihub.git
cd agrihub

npm run setup      # installs both workspaces + creates .env files with a generated JWT secret
```

`npm run setup` creates `server/.env` from the example. Open it and set at least:

```ini
MONGO_URI=mongodb://127.0.0.1:27017/agrihub
```

Everything else has a working default. Razorpay keys are optional — with them unset, the UI clearly
reports that online payments are unavailable and the contract flow still works via offline payments.

```bash
npm run seed       # optional: demo accounts, listings, and a sample contract
npm run dev        # API on :5000, web on :5173
```

Open <http://localhost:5173>.

### Demo accounts (after `npm run seed`)

| Role | Email | Password |
| --- | --- | --- |
| Farmer | `farmer@agrihub.test` | `Password123!` |
| Buyer | `buyer@agrihub.test` | `Password123!` |
| Company | `company@agrihub.test` | `Password123!` |
| Admin | `admin@agrihub.test` | `Password123!` |

Admins **cannot** be created through the public API. To create one for real:

```bash
npm run seed:admin -- --email you@example.com --name "Your Name"
```

It prints a generated password once.

---

## Scripts

Run from the repository root:

| Command | Does |
| --- | --- |
| `npm run setup` | Install both workspaces and create `.env` files |
| `npm run dev` | Run API and web together |
| `npm run seed` | Load demo data |
| `npm run seed:admin` | Create/promote an admin account |
| `npm run lint` | ESLint across server and client |
| `npm test` | Server unit tests (no database needed) |
| `npm run test:integration` | Full API tests against an in-memory MongoDB |
| `npm run build` | Production build of the client |
| `npm run verify` | `lint` + `test` + `build` — what CI runs |

---

## Project structure

```
agrihub/
├── Client/                      # React SPA
│   ├── src/
│   │   ├── components/ui/       # shared primitives (Button, Card, Input, …)
│   │   ├── hooks/               # useToast, useAsyncData, useRazorpay
│   │   ├── pages/               # one file per screen
│   │   ├── pages/layouts/       # the single dashboard shell
│   │   ├── redux/slices/        # auth, cart
│   │   └── services/            # typed-ish API wrappers, one per domain
│   └── vite.config.js           # dev proxy: /api → localhost:5000
│
├── server/
│   ├── config/                  # env validation, db, cors
│   ├── controllers/             # request handling only
│   ├── middleware/              # auth, central error handler
│   ├── models/                  # User, Crop, Order, Contract, Payment
│   ├── routes/                  # thin route tables
│   ├── services/                # razorpay integration
│   ├── utils/                   # logger, validation, tokens, PDF, agreement
│   ├── scripts/                 # seed + createAdmin
│   └── test/
│       ├── unit/                # runs anywhere, no DB
│       └── integration/         # supertest + mongodb-memory-server
│
└── .github/workflows/ci.yml
```

---

## Environment variables

### `server/.env`

| Variable | Required | Notes |
| --- | --- | --- |
| `MONGO_URI` | yes | Mongo connection string |
| `JWT_SECRET` | yes | ≥32 chars in production; generated by `npm run setup` |
| `PORT` | no | Defaults to `5000` |
| `CLIENT_ORIGINS` | no | Comma-separated CORS allowlist; defaults to localhost:5173 |
| `RAZORPAY_KEY_ID` / `RAZORPAY_SECRET` | production only | Server refuses to start without them when `NODE_ENV=production` |
| `NODE_ENV` | no | `development` / `production` / `test` |

### `Client/.env`

| Variable | Required | Notes |
| --- | --- | --- |
| `VITE_API_URL` | no | Leave unset in dev (Vite proxies `/api`). Set the absolute API URL in production. |

---

## How payments are secured

This is the part most MERN tutorials get wrong, so it is worth stating explicitly:

1. **The server prices everything.** The client sends crop ids and quantities — never amounts.
   `orderController.priceItems()` computes the total from the database.
2. **The server creates the Razorpay order** and stores a `Payment` row keyed by the Razorpay order
   id, recording the expected amount in paise.
3. **Verification checks three things** before settling: the order id maps to a `Payment` we created,
   the HMAC signature is valid (constant-time compare), and the amount Razorpay reports matches the
   stored `amountPaise`.
4. **Settling is idempotent.** A retried callback cannot double-pay.
5. **Contract amounts come from the contract.** Stage funding charges exactly
   `paymentSchedule[i].amount`; there is no endpoint that accepts an arbitrary amount.

---

## Deployment

**Client (Vercel/Netlify):** set root to `Client`, build `npm run build`, output `dist`, and set
`VITE_API_URL` to your deployed API origin. `Client/vercel.json` already handles SPA rewrites.

**Server (Render/Railway/Fly):** root `server`, start `npm start`, Node 20+. Set every variable from
the table above, with `NODE_ENV=production` and a real `JWT_SECRET`.

**Before going live:**

- [ ] Rotate any credentials that were ever committed to this repository
- [ ] `NODE_ENV=production` (enables startup validation and hides stack traces)
- [ ] `CLIENT_ORIGINS` set to your real frontend origin
- [ ] MongoDB Atlas network access restricted
- [ ] Confirm `/api/health` reports `status: ok`

---

## Contributing

Contributions are welcome. Please run `npm run verify` before opening a PR — CI runs the same
command. Keep new endpoints out of the controllers and put business rules in `server/services/`.

## Licence

MIT
