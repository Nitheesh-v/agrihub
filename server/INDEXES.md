# Database indexes

The Mongoose schemas declare indexes for the queries used by the application:

| Collection | Index | Used for |
| --- | --- | --- |
| Users | `email` (unique, existing) | Account identity; see note below |
| Crops | `farmer`; `isContractCrop` | Farmer listings and marketplace filter |
| Contracts | `company`; `status`; `applicants.farmer` | Company dashboard, open contracts and a farmer's applications |
| Orders | `user, createdAt` and `items.farmer, createdAt` (descending date); `requestKey` (unique sparse, existing) | Buyer history, farmer inbox and request retries |
| Demo payments | `targetKey` (unique), gateway order/payment IDs (unique sparse; existing) | Test checkout idempotency and verification |

The new lookup indexes are **not unique**. The existing unique indexes are unchanged. The `applicants.farmer` and `items.farmer` indexes are MongoDB multikey indexes. These indexes add storage and write overhead; fields such as the boolean crop filter or contract status can have low selectivity. Use `explain("executionStats")` against representative production data to verify their benefit. Marketplace search currently filters in the browser; these indexes do not accelerate that text search. The case-insensitive regex used by login may not benefit efficiently from the existing email index; normalizing legacy emails and safely migrating identity constraints is a separate task.

## Create or verify indexes

1. Back up the database and check which environment the `MONGO_URI` in `server/.env` points to. Do not share credentials.
2. From `server`, run `npm ci`, then `npm run db:indexes`.
3. Repeat the command if needed. It uses `createIndexes`, not `syncIndexes`, so it does not drop other indexes or delete data. Mongoose may also build schema indexes automatically at startup depending on its configuration.
4. Check the `Indexes checked` messages or inspect indexes in MongoDB. Run the command during a suitable maintenance window for a large database: index builds use resources.

The database account needs permission to create indexes. An existing conflicting definition, insufficient privileges, or duplicate values for an **existing unique index** can make the command fail. Resolve the underlying conflict or duplicates after review; this command does not automatically remove them. A partial run may have already created earlier indexes, and rerunning is safe after the issue is resolved. This does not verify or repair historical payments.
