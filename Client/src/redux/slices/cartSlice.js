import { createSlice } from "@reduxjs/toolkit";

const cartSlice = createSlice({
  name: "cart",
  initialState: { items: [] },
  reducers: {
    addToCart: (state, { payload }) => {
      const existing = state.items.find((item) => item.crop._id === payload.crop._id);
      if (existing) {
        // Never silently accept a new price or exceed the last displayed stock.
        if (existing.crop.price === payload.crop.price && existing.quantity < payload.crop.quantity) existing.quantity += 1;
      } else if (payload.crop.quantity >= 1 && state.items.length < 50) state.items.push(payload);
    },
    removeFromCart: (state, { payload }) => { state.items = state.items.filter((item) => item.crop._id !== payload); },
    clearCart: (state) => { state.items = []; },
    restoreCart: (state, { payload }) => { if (!state.items.length && Array.isArray(payload)) state.items = payload; },
    replaceCart: (state, { payload }) => { state.items = Array.isArray(payload) ? payload : []; },
    increaseQty: (state, { payload }) => {
      const item = state.items.find((entry) => entry.crop._id === payload.id);
      if (item && Number.isSafeInteger(payload.max) && item.quantity < payload.max && item.quantity < 1000000) item.quantity += 1;
    },
    decreaseQty: (state, { payload }) => {
      const item = state.items.find((entry) => entry.crop._id === payload);
      if (item && item.quantity > 1) item.quantity -= 1;
    },
    acceptListing: (state, { payload }) => {
      const item = state.items.find((entry) => entry.crop._id === payload._id);
      if (item) item.crop = { _id: payload._id, name: payload.name, price: Number(payload.price), quantity: payload.quantity, location: payload.location };
    },
  },
});

export const { addToCart, increaseQty, decreaseQty, removeFromCart, clearCart, restoreCart, replaceCart, acceptListing } = cartSlice.actions;
export default cartSlice.reducer;
