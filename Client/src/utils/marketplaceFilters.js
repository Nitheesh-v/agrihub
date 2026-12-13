export const locationKey = (value) => typeof value === "string" ? value.trim().toLocaleLowerCase() : "";

export function getLocations(crops) {
  const unique = new Map();
  crops.forEach((crop) => {
    const key = locationKey(crop.location);
    if (key && !unique.has(key)) unique.set(key, crop.location.trim());
  });
  return [...unique].sort((a, b) => a[1].localeCompare(b[1]));
}

export function filterListings(crops, { query, location, availableOnly, sort }) {
  const matches = crops.filter((crop) => {
    const name = typeof crop.name === "string" ? crop.name.toLocaleLowerCase() : "";
    const cropLocation = locationKey(crop.location);
    return (!query || name.includes(query) || cropLocation.includes(query)) &&
      (!location || cropLocation === location) && (!availableOnly || Number(crop.quantity) > 0);
  });
  if (sort !== "featured") matches.sort((a, b) => {
    const aPrice = Number(a.price), bPrice = Number(b.price);
    const aValid = a.price != null && Number.isFinite(aPrice) && aPrice > 0;
    const bValid = b.price != null && Number.isFinite(bPrice) && bPrice > 0;
    if (aValid !== bValid) return aValid ? -1 : 1;
    return aValid ? (sort === "price-low" ? aPrice - bPrice : bPrice - aPrice) : 0;
  });
  return matches;
}
