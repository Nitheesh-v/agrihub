import API from "./api";

// 👨‍🌾 Add crop
export const createCrop = (data, token) =>
  API.post("/api/crops", data, {
    headers: { Authorization: `Bearer ${token}` },
  });

// 🌍 Get all crops
export const getCrops = () => API.get("/api/crops");

// 👨‍🌾 My crops
export const getMyCrops = (token) =>
  API.get("/api/crops/my", {
    headers: { Authorization: `Bearer ${token}` },
  });
export const updateCrop = (id, data, token) =>
  API.put(`/api/crops/${id}`, data, { headers: { Authorization: `Bearer ${token}` } });

export const deleteCrop = (id, token) =>
  API.delete(`/api/crops/${id}`, { headers: { Authorization: `Bearer ${token}` } });
