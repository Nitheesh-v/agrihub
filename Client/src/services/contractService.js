import API from "./api";

// 🏢 Company
export const createContract = (data) => API.post("/contracts", data);
export const getCompanyContracts = () => API.get("/contracts/company");
export const updateCompanyDetails = (data) => API.put("/contracts/company/details", data);
export const approveFarmer = (contractId, farmerId) =>
  API.put("/contracts/approve", { contractId, farmerId });
export const rejectApplicant = (contractId, farmerId) =>
  API.put("/contracts/reject", { contractId, farmerId });
export const cancelContract = (id) => API.post(`/contracts/${id}/cancel`);

// 👨‍🌾 Farmer
export const getOpenContracts = (params) => API.get("/contracts", { params });
export const applyContract = (id, note) => API.post(`/contracts/apply/${id}`, { note });
export const getFarmerContracts = () => API.get("/contracts/farmer");
export const markReadyForSale = (contractId) => API.post("/contracts/ready", { contractId });

// 📜 Shared
export const getContract = (id) => API.get(`/contracts/${id}`);
export const signAgreement = (contractId) => API.post("/contracts/sign", { contractId });
export const downloadAgreement = (id) =>
  API.get(`/contracts/agreement/${id}`, { responseType: "blob" });

// 💰 Payments
export const createStageOrder = (contractId, stage) =>
  API.post("/contracts/stage/order", { contractId, stage });
export const verifyStagePayment = (data) => API.post("/contracts/stage/verify", data);
export const createFinalOrder = (contractId) => API.post("/contracts/final/order", { contractId });
export const verifyFinalPayment = (data) => API.post("/contracts/final/verify", data);
export const recordManualPayment = (data) => API.post("/contracts/manual-payment", data);
