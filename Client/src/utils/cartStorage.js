// A cart belongs to a buyer and a browser tab. Listing values remain snapshots.
const key = (userId) => `agrihub-cart:${userId}`;
export function readCart(storage, userId) {
  if (!userId) return [];
  try {
    const items = JSON.parse(storage.getItem(key(userId)) || "[]");
    if (!Array.isArray(items)) return [];
    const seen = new Set();
    return items.filter((item) => {
      const crop = item?.crop;
      if (!crop || typeof crop._id !== "string" || !crop._id || seen.has(crop._id) ||
          typeof crop.name !== "string" || !Number.isFinite(crop.price) || crop.price <= 0 ||
          !Number.isSafeInteger(item.quantity) || item.quantity < 1 || item.quantity > 1000000) return false;
      seen.add(crop._id); return true;
    });
  } catch { return []; }
}
export function saveCart(storage, userId, items) {
  if (!userId) return;
  try { storage.setItem(key(userId), JSON.stringify(items)); } catch { /* Cart still works in memory. */ }
}
