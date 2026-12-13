const timestamp = (value) => {
  if (!value) return null;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
};
const format = (date) => date.toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" });

// These are independent recorded facts, not a delivery or fulfillment timeline.
export function getRequestActivity(request, now = Date.now()) {
  const created = timestamp(request.createdAt);
  const expiry = timestamp(request.reservationExpiresAt);
  const saved = { title: "Request saved", detail: created ? format(created) : "Date unavailable", tone: "done" };
  let hold;
  if (!request.reservationExpiresAt) {
    hold = { title: "No stock hold on record", detail: "Older requests did not reserve stock.", tone: "muted" };
  } else if (!expiry) {
    hold = { title: "Stock hold unavailable", detail: "The hold time could not be read. Refresh and check availability.", tone: "muted" };
  } else if (expiry.getTime() > now) {
    hold = { title: "Stock held temporarily", detail: `Expires ${format(expiry)}.`, tone: "active" };
  } else {
    hold = { title: "Stock hold expired", detail: `Expired ${format(expiry)}. Availability may have changed.`, tone: "muted" };
  }
  const payment = request.status === "demo_paid"
    ? { title: "Test payment recorded", detail: "Test mode only; no real money transferred.", tone: "done" }
    : request.status === "pending"
      ? { title: "No test payment recorded", detail: "This is an unpaid request, not a confirmed sale.", tone: "muted" }
      : { title: "Historical status unverified", detail: "This record does not confirm a payment or delivery.", tone: "muted" };
  return [saved, hold, payment];
}
