import { configureStore } from "@reduxjs/toolkit";
import authReducer from "./slices/authSlice";
import cartReducer, { replaceCart } from "./slices/cartSlice";
import { readCart, saveCart } from "@/utils/cartStorage";

const buyerId = (user) => user?.role === "buyer" ? (user._id || user.id || null) : null;
const storage = () => { try { return window.sessionStorage; } catch { return null; } };
const initialUser = authReducer(undefined, { type: "@@init" }).user;
let activeBuyer = buyerId(initialUser);

export const store = configureStore({
  reducer: { auth: authReducer, cart: cartReducer },
  preloadedState: { cart: { items: readCart(storage(), activeBuyer) } },
});

store.subscribe(() => {
  const { auth, cart } = store.getState();
  const current = buyerId(auth.user);
  if (current !== activeBuyer) {
    activeBuyer = current;
    // Replace, rather than merge, so one account never sees another buyer's basket.
    store.dispatch(replaceCart(readCart(storage(), current)));
    return;
  }
  if (current) saveCart(storage(), current, cart.items);
});
