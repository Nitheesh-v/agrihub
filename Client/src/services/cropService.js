import API from "./api";

export const getCrops = (params) => API.get("/crops", { params });
export const getMyCrops = () => API.get("/crops/my");
export const createCrop = (data) => API.post("/crops", data);
export const updateCrop = (id, data) => API.patch(`/crops/${id}`, data);
export const deleteCrop = (id) => API.delete(`/crops/${id}`);
