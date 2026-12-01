const bcrypt = require("bcryptjs");
const User = require("../models/User");
const AppError = require("../utils/AppError");
const { asyncHandler } = require("../middleware/errorMiddleware");
const { signAccessToken } = require("../utils/tokens");
const {
  requireEmail,
  requireString,
  optionalString,
  pick,
  requireEnum,
} = require("../utils/validate");

/**
 * Roles a member of the public may self-select at registration.
 *
 * `admin` is deliberately absent. Previously the role came straight from the
 * request body, so `POST /api/auth/register {role:"admin"}` minted an
 * administrator. Admins are created only by `npm run seed:admin`.
 */
const PUBLIC_ROLES = ["farmer", "buyer", "company"];
const BCRYPT_ROUNDS = 12;

const publicUser = (user) => ({
  _id: user._id,
  name: user.name,
  email: user.email,
  role: user.role,
  phone: user.phone,
  isVerified: user.isVerified,
  verification: {
    status: user.verification?.status,
    documentUrl: user.verification?.documentUrl,
    rejectionReason: user.verification?.rejectionReason,
  },
  companyDetails: user.companyDetails,
  createdAt: user.createdAt,
});

// ================= REGISTER =================
exports.register = asyncHandler(async (req, res) => {
  const { name, email, password, role, phone } = req.body;

  const cleanName = requireString(name, "Name", { max: 120 });
  const cleanEmail = requireEmail(email);
  const cleanRole = requireEnum(role || "farmer", PUBLIC_ROLES, "Role");

  if (typeof password !== "string" || password.length < 8) {
    throw AppError.badRequest("Password must be at least 8 characters");
  }
  if (password.length > 200) {
    throw AppError.badRequest("Password must be at most 200 characters");
  }

  const existing = await User.findOne({ email: cleanEmail });
  if (existing) throw AppError.conflict("An account with that email already exists");

  const hashedPassword = await bcrypt.hash(password, BCRYPT_ROUNDS);

  const user = await User.create({
    name: cleanName,
    email: cleanEmail,
    password: hashedPassword,
    role: cleanRole,
    phone: optionalString(phone, "Phone", { max: 20 }),
  });

  res.status(201).json({
    success: true,
    message: "Registered successfully. Submit your documents to get verified.",
    token: signAccessToken(user),
    user: publicUser(user),
  });
});

// ================= LOGIN =================
exports.login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;

  const cleanEmail = requireEmail(email);
  if (typeof password !== "string" || !password) {
    throw AppError.badRequest("Password is required");
  }

  const user = await User.findOne({ email: cleanEmail }).select("+password");

  // Same message and code for "no such user" and "wrong password" so the
  // endpoint cannot be used to enumerate which emails have accounts.
  if (!user || !(await bcrypt.compare(password, user.password))) {
    throw new AppError(401, "Invalid email or password");
  }

  res.json({
    success: true,
    message: "Login successful",
    token: signAccessToken(user),
    user: publicUser(user),
  });
});

// ================= CURRENT USER =================
exports.me = asyncHandler(async (req, res) => {
  res.json({ success: true, user: publicUser(req.user) });
});

// ================= SUBMIT VERIFICATION =================
exports.submitVerification = asyncHandler(async (req, res) => {
  if (req.user.verification?.status === "verified") {
    throw AppError.badRequest("Your account is already verified");
  }

  const documentUrl = requireString(req.body.documentUrl, "Document URL", { max: 1000 });

  if (!/^https?:\/\//i.test(documentUrl)) {
    throw AppError.badRequest("Document URL must start with http:// or https://");
  }

  req.user.verification = {
    ...(req.user.verification?.toObject?.() || {}),
    status: "pending",
    documentUrl,
    documentType: optionalString(req.body.documentType, "Document type", { max: 60 }),
  };
  req.user.isVerified = false;

  await req.user.save();

  res.json({ success: true, message: "Verification submitted", user: publicUser(req.user) });
});

// ================= ADMIN: LIST USERS =================
exports.getAllUsers = asyncHandler(async (req, res) => {
  const { status, role, search } = req.query;

  const query = {};
  if (status) query["verification.status"] = status;
  if (role) query.role = role;
  if (search) {
    const re = new RegExp(String(search).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
    query.$or = [{ name: re }, { email: re }];
  }

  const users = await User.find(query).sort({ createdAt: -1 }).limit(500);
  res.json({ success: true, count: users.length, users: users.map(publicUser) });
});

// ================= ADMIN: VERIFY USER =================
exports.verifyUser = asyncHandler(async (req, res) => {
  const { userId, status, rejectionReason } = req.body;

  const cleanStatus = requireEnum(status, ["verified", "rejected", "pending"], "Status");

  if (!userId) throw AppError.badRequest("userId is required");

  const user = await User.findById(userId);
  if (!user) throw AppError.notFound("User not found");

  if (user.role === "admin") {
    throw AppError.forbidden("Admin accounts cannot be verified through this endpoint");
  }

  user.verification = {
    ...(user.verification?.toObject?.() || {}),
    status: cleanStatus,
    reviewedAt: new Date(),
    reviewedBy: req.user._id,
    rejectionReason: cleanStatus === "rejected"
      ? optionalString(rejectionReason, "Reason", { max: 400 }) || "Documents were not acceptable"
      : undefined,
  };
  user.isVerified = cleanStatus === "verified";

  await user.save();

  res.json({
    success: true,
    message: `User ${cleanStatus}`,
    user: publicUser(user),
  });
});

// ================= UPDATE OWN PROFILE =================
exports.updateProfile = asyncHandler(async (req, res) => {
  const allowed = pick(req.body, ["name", "phone"]);
  const updates = {};

  if (allowed.name !== undefined) {
    updates.name = requireString(allowed.name, "Name", { max: 120 });
  }
  if (allowed.phone !== undefined) {
    updates.phone = optionalString(allowed.phone, "Phone", { max: 20 });
  }

  const user = await User.findByIdAndUpdate(req.user._id, updates, {
    new: true,
    runValidators: true,
  });

  res.json({ success: true, message: "Profile updated", user: publicUser(user) });
});
