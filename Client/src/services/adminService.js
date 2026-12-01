import API from "./api";

export const getUsers = (params) => API.get("/admin/users", { params });
export const verifyUser = (data) => API.put("/admin/users/verify", data);
export const getAdminContracts = (params) => API.get("/admin/contracts", { params });
