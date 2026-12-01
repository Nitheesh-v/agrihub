import API from "./api";

export const registerUser = (data) => API.post("/auth/register", data);
export const loginUser = (data) => API.post("/auth/login", data);
export const fetchMe = () => API.get("/auth/me");
export const updateProfile = (data) => API.patch("/auth/me", data);
export const submitVerification = (data) => API.post("/auth/verify", data);
