import { test } from "node:test";
import assert from "node:assert/strict";
import { reviewCartItem } from "../src/utils/cartReview.js";
import { readCart, saveCart } from "../src/utils/cartStorage.js";
import { readPendingRequest, savePendingRequest, clearPendingRequest } from "../src/utils/pendingRequest.js";
import cartReducer, { addToCart, increaseQty, acceptListing } from "../src/redux/slices/cartSlice.js";

const storage = () => { const map = new Map(); return { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => map.set(k, v), removeItem: (k) => map.delete(k) }; };
const crop = { _id: "crop1", name: "Rice", price: 40, quantity: 2, location: "Salem" };
const item = { crop, quantity: 2 };

test("cart review rejects missing, changed, unavailable and insufficient listings", () => {
  assert.match(reviewCartItem(item, []).issue, /no longer available/);
  assert.match(reviewCartItem(item, [{ ...crop, price: 41 }]).issue, /Price changed/);
  assert.match(reviewCartItem(item, [{ ...crop, price: 2.345 }]).issue, /invalid price/);
  assert.match(reviewCartItem(item, [{ ...crop, quantity: 0 }]).issue, /currently unavailable/);
  assert.match(reviewCartItem(item, [{ ...crop, quantity: 1 }]).issue, /Only 1 units/);
  assert.equal(reviewCartItem(item, [crop]).issue, "");
});

test("cart quantities respect displayed stock and price changes require acceptance", () => {
  let state = cartReducer(undefined, addToCart({ crop, quantity: 1 }));
  state = cartReducer(state, addToCart({ crop, quantity: 1 }));
  state = cartReducer(state, addToCart({ crop, quantity: 1 }));
  assert.equal(state.items[0].quantity, 2);
  state = cartReducer(state, increaseQty({ id: crop._id, max: 2 }));
  assert.equal(state.items[0].quantity, 2);
  state = cartReducer(state, addToCart({ crop: { ...crop, price: 50, quantity: 4 }, quantity: 1 }));
  assert.equal(state.items[0].crop.price, 40);
  assert.equal(state.items[0].quantity, 2);
  state = cartReducer(state, acceptListing({ ...crop, price: 50 }));
  assert.equal(state.items[0].crop.price, 50);
});

test("session carts are scoped by buyer and ignore invalid stored entries", () => {
  const db = storage();
  saveCart(db, "a", [item]);
  assert.equal(readCart(db, "a")[0].crop.name, "Rice");
  assert.deepEqual(readCart(db, "b"), []);
  saveCart(db, "a", [item, item, { crop, quantity: -1 }]);
  assert.equal(readCart(db, "a").length, 1);
  assert.deepEqual(readCart(null, "a"), []);
});

test("pending submissions retain their exact payload and are isolated between buyers", () => {
  const db = storage();
  const request = { requestId: "uuid", items: [{ crop: crop._id, quantity: 2, expectedPrice: 40 }], cart: [item] };
  savePendingRequest(db, "a", request);
  assert.deepEqual(readPendingRequest(db, "a"), request);
  assert.equal(readPendingRequest(db, "b"), null);
  clearPendingRequest(db, "a");
  assert.equal(readPendingRequest(db, "a"), null);
  assert.throws(() => savePendingRequest(null, "a", request), /session storage/);
});
