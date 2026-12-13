import { test } from "node:test";
import assert from "node:assert/strict";
import { filterListings, getLocations } from "../src/utils/marketplaceFilters.js";

const crops = [
  { name: "Rice", location: "Salem", price: 40, quantity: 3 },
  { name: "Corn", location: " salem ", price: 10, quantity: 0 },
  { name: "Mango", location: "Coimbatore", price: 20, quantity: 5 },
  { name: "Unknown", price: null, quantity: 1 },
];
const defaults = { query: "", location: "", availableOnly: false, sort: "featured" };
const names = (options) => filterListings(crops, { ...defaults, ...options }).map((crop) => crop.name);

test("locations are trimmed, case-insensitively deduplicated and alphabetized", () => {
  assert.deepEqual(getLocations(crops), [["coimbatore", "Coimbatore"], ["salem", "Salem"]]);
});

test("search, location and availability filters combine", () => {
  assert.deepEqual(names({ query: "salem", location: "salem", availableOnly: true }), ["Rice"]);
  assert.deepEqual(names({ query: "mango" }), ["Mango"]);
  assert.deepEqual(names({ query: "missing" }), []);
});

test("sorting does not mutate the source and keeps invalid prices last", () => {
  assert.deepEqual(names({ sort: "price-low" }), ["Corn", "Mango", "Rice", "Unknown"]);
  assert.deepEqual(names({ sort: "price-high" }), ["Rice", "Mango", "Corn", "Unknown"]);
  assert.deepEqual(crops.map((crop) => crop.name), ["Rice", "Corn", "Mango", "Unknown"]);
});
