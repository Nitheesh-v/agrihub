import { createContext } from "react";

/** Shared so both the provider component and the consumer hook can use it. */
export const ToastContext = createContext(null);
