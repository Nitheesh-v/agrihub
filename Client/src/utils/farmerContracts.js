export const myApplication = (contract, userId) => contract.applicants?.find((application) =>
  userId && String(application.farmer?._id || application.farmer) === String(userId)
);
export const formatMoney = (value) => value !== null && value !== undefined && value !== "" && Number.isFinite(Number(value))
  ? `₹${Number(value).toLocaleString("en-IN", { maximumFractionDigits: 2 })}` : "—";
