import API from "./api";

const auth = (token) => ({ headers: { Authorization: `Bearer ${token}` } });

export const createContract = (data, token) => API.post("/api/contracts", data, auth(token));
export const getContracts = (token) => API.get("/api/contracts", auth(token));
export const applyContract = (id, token) => API.post(`/api/contracts/apply/${id}`, {}, auth(token));
export const getCompanyContracts = (token) => API.get("/api/contracts/company", auth(token));
export const approveFarmer = (contractId, farmerId, token) => API.put("/api/contracts/approve", { contractId, farmerId }, auth(token));
export const getFarmerContracts = (token) => API.get("/api/contracts/farmer", auth(token));
export const signAgreement = (contractId, token) => API.post("/api/contracts/sign", { contractId }, auth(token));
export const downloadAgreement = (id, token) => API.get(`/api/contracts/agreement/${id}`, { ...auth(token), responseType: "blob" });
export const markReadyForSale = (contractId, token) => API.post("/api/contracts/ready", { contractId }, auth(token));
