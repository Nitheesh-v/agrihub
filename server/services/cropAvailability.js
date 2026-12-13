// Holds are evaluated at read/write time; expired entries are ignored.
const activeHoldsExpression = (now) => ({
  $filter: { input: { $ifNull: ["$reservations", []] }, as: "hold", cond: { $gt: ["$$hold.expiresAt", now] } },
});
const heldQuantityExpression = (now) => ({
  $sum: { $map: { input: activeHoldsExpression(now), as: "hold", in: "$$hold.quantity" } },
});

function withAvailability(crop, now = Date.now()) {
  const { reservations = [], ...listing } = crop;
  const heldQuantity = reservations.reduce((sum, hold) =>
    new Date(hold.expiresAt).getTime() > now ? sum + hold.quantity : sum, 0);
  return { ...listing, heldQuantity, availableQuantity: Math.max(0, listing.quantity - heldQuantity) };
}

module.exports = { activeHoldsExpression, heldQuantityExpression, withAvailability };
