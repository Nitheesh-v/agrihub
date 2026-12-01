import API from "./api";

export const getPaymentConfig = () => API.get("/payment/config");
export const createOrderPayment = (data) => API.post("/payment/create", data);
export const verifyOrderPayment = (data) => API.post("/payment/verify", data);
