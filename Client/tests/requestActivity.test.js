import { test } from "node:test";
import assert from "node:assert/strict";
import { getRequestActivity } from "../src/utils/requestActivity.js";

const now = Date.parse("2026-01-01T12:00:00Z");
const request = { createdAt: "2026-01-01T11:50:00Z", reservationExpiresAt: "2026-01-01T12:05:00Z", status: "pending" };

test("a pending request shows a temporary hold and no test payment", () => {
  const activity = getRequestActivity(request, now);
  assert.deepEqual(activity.map((step) => step.title), ["Request saved", "Stock held temporarily", "No test payment recorded"]);
  assert.match(activity[2].detail, /not a confirmed sale/);
});

test("a test payment does not prevent the hold expiring", () => {
  const activity = getRequestActivity({ ...request, status: "demo_paid" }, now + 6 * 60000);
  assert.equal(activity[1].title, "Stock hold expired");
  assert.equal(activity[2].title, "Test payment recorded");
  assert.match(activity[2].detail, /no real money/i);
});

test("historical and malformed records never claim verified delivery or active holds", () => {
  const older = getRequestActivity({ status: "delivered" }, now);
  assert.equal(older[1].title, "No stock hold on record");
  assert.equal(older[2].title, "Historical status unverified");
  assert.match(older[2].detail, /does not confirm/);
  const invalid = getRequestActivity({ ...request, reservationExpiresAt: "invalid" }, now);
  assert.equal(invalid[1].title, "Stock hold unavailable");
});
