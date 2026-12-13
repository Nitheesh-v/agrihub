# Marketplace stock holds

New marketplace requests hold the requested units for 15 minutes. An unexpired hold reduces public availability; after its expiry it no longer does. A Razorpay Test Mode payment does not buy or permanently reserve produce, and requests appear in the farmer’s in-app inbox (no push or email alerts). Historical requests were not reserved and are displayed as such. A buyer must create a new request after expiry. Captured test payments can still be verified or reconciled after expiry, but that does not restore the hold.

## Deployment

- Configure `MONGO_URI` for a MongoDB **replica set or sharded cluster** (MongoDB 4.2 or newer), not a standalone server. Transactions must be supported. New requests fail closed if transactions are unavailable. Keep application server clocks synchronized.
- Before deploying, back up the database. Pause marketplace order creation while all server instances are upgraded; older instances do not honor holds and must not run concurrently with the new version. The existing unique sparse `Order.requestKey` index is required and is created at startup; verify indexes as described in `INDEXES.md`.
- Stock is the crop's listed `quantity`; internal `reservations` are not public. Expired entries are ignored immediately and pruned when a later request updates that crop. No worker or TTL deletion is required. Farmer listing edits cannot reduce the total below active holds, and removal is blocked until holds expire. Other writers must not bypass these safeguards.
- This is not an inventory sale, fulfillment, push notification, or real payment system. It does not reconcile historical orders. Existing listings and requests need no migration, but older orders never held stock and do not appear in the farmer inbox.

## Integration test

Use a **separate disposable test replica set**, never production. The test creates a uniquely named database and drops it when finished:

```bash
cd server
MONGO_TEST_URI='mongodb://127.0.0.1:27017/?replicaSet=rs0' node --test tests/stockIntegration.test.js
```

The normal test suite skips this test unless `MONGO_TEST_URI` is set. It checks simultaneous requests, transaction rollback, and expiry against an actual MongoDB deployment. A standalone `mongod` will not suffice. For local development, a single-node replica set or a MongoDB Atlas test cluster can be used; set its connection string in the local `server/.env` without committing credentials.
