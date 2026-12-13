export function validListingPrice(value) {
  const price = Number(value);
  const paise = Math.round(price * 100);
  return Number.isFinite(price) && price > 0 && Number.isSafeInteger(paise) && paise >= 1 && Math.abs(price * 100 - paise) <= 0.000001;
}

// Listing quantities are a snapshot, not a reservation. The server checks again when saving.
export function reviewCartItem(item, listings) {
  const listing = listings.find((crop) => crop._id === item.crop._id);
  if (!listing) return { listing: null, issue: "This listing is no longer available. Remove it to continue." };
  const price = Number(listing.price);
  if (!validListingPrice(price)) return { listing, issue: "This listing has an invalid price. Remove it to continue." };
  if (price !== Number(item.crop.price)) return { listing, issue: `Price changed from ₹${item.crop.price} to ₹${listing.price} per unit. Review and accept the new price.` };
  if (!Number.isSafeInteger(listing.quantity) || listing.quantity < 1) return { listing, issue: "This listing is currently unavailable. Remove it to continue." };
  if (item.quantity > listing.quantity) return { listing, issue: `Only ${listing.quantity} units were available at the last refresh. Reduce the quantity.` };
  return { listing, issue: "" };
}
