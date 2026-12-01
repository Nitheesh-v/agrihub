import API from "./api";

export const createOrder = (data) => API.post("/orders", data);
export const getMyOrders = () => API.get("/orders/my");
export const getReceivedOrders = () => API.get("/orders/received");
export const getOrder = (id) => API.get(`/orders/${id}`);
