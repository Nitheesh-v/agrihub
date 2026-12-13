// Store the request ID and exact payload before sending, so a lost response can be retried.
// It is scoped to the signed-in buyer and the current browser tab; never store credentials.
const key = (userId) => `agrihub-pending-request:${userId}`;
export function readPendingRequest(storage, userId) {
  if (!userId) return null;
  try {
    const value = JSON.parse(storage.getItem(key(userId)) || "null");
    return value && typeof value.requestId === "string" && Array.isArray(value.items) && value.items.length ? value : null;
  } catch { return null; }
}
export function savePendingRequest(storage, userId, request) {
  if (!userId) throw new Error("Sign in again to safely save your request.");
  try {
    storage.setItem(key(userId), JSON.stringify(request));
    if (!readPendingRequest(storage, userId)) throw new Error("Storage unavailable");
  } catch { throw new Error("Browser session storage is required to safely retry a request. Enable it and try again."); }
}
export function clearPendingRequest(storage, userId) {
  try { storage.removeItem(key(userId)); } catch { /* A retry still uses the same request ID. */ }
}
