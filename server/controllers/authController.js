const User = require("../models/User");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");

const publicRoles = ["farmer", "buyer", "company"];
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const normalizeEmail = (email) => email.trim().toLowerCase();
const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const emailQuery = (email) => new RegExp(`^${escapeRegex(email)}$`, "i");
const serverError = (res) => res.status(500).json({ message: "Something went wrong. Please try again." });

exports.register = async (req, res) => {
  // 1. Validate data received from the frontend.
  const { name, email, password, role = "farmer" } = req.body || {};
  if (typeof name !== "string" || !name.trim() || name.trim().length > 100 ||
      typeof email !== "string" || email.length > 254 || !emailPattern.test(email.trim()) ||
      typeof password !== "string" || password.length < 8 || Buffer.byteLength(password, "utf8") > 72 ||
      !publicRoles.includes(role)) {
    return res.status(400).json({ message: "Enter a valid name, email, password (at least 8 characters, up to 72 bytes), and account type." });
  }

  try {
    // 2. Check for an existing account and store only a password hash.
    const normalizedEmail = normalizeEmail(email);
    const exists = await User.findOne({ email: emailQuery(normalizedEmail) });
    if (exists) return res.status(409).json({ message: "An account with this email already exists." });

    const hashedPassword = await bcrypt.hash(password, 12);
    const user = await User.create({ name: name.trim(), email: normalizedEmail, password: hashedPassword, role });

    // 3. Send account details without the password hash.
    return res.status(201).json({ message: "Registered successfully", user });
  } catch (err) {
    if (err.code === 11000) return res.status(409).json({ message: "An account with this email already exists." });
    return serverError(res);
  }
};

exports.login = async (req, res) => {
  // 1. Validate data received from the frontend.
  const { email, password } = req.body || {};
  if (typeof email !== "string" || email.length > 254 || !emailPattern.test(email.trim()) ||
      typeof password !== "string" || !password || Buffer.byteLength(password, "utf8") > 1024) {
    return res.status(400).json({ message: "Enter a valid email and password." });
  }

  try {
    // 2. Find the account and check its password; use the same error for both failures.
    const user = await User.findOne({ email: emailQuery(normalizeEmail(email)) }).select("+password");
    if (!user || !(await bcrypt.compare(password, user.password))) {
      return res.status(401).json({ message: "Invalid email or password." });
    }
    const token = jwt.sign({ id: user._id }, process.env.JWT_SECRET, { expiresIn: "7d" });

    // 3. Send the token and safe account details to the frontend.
    return res.json({ message: "Login successful", token, user });
  } catch (err) {
    return serverError(res);
  }
};

exports.submitVerification = async (req, res) => {
  // 1. Accept only a valid web link from the frontend.
  const { documentUrl } = req.body || {};
  let url;
  try {
    if (typeof documentUrl !== "string" || documentUrl.length > 2048) throw new Error("Invalid URL");
    url = new URL(documentUrl.trim());
    if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) throw new Error("Invalid URL");
  } catch {
    return res.status(400).json({ message: "Enter a valid http or https document link." });
  }

  try {
    // 2. A new submission must be reviewed before the account can be used again.
    const user = await User.findById(req.user._id);
    if (!user) return res.status(404).json({ message: "User not found." });
    if (user.role === "admin") return res.status(403).json({ message: "Admin accounts do not require verification." });
    user.verification = { status: "pending", documentUrl: url.href };
    user.isVerified = false;
    await user.save();

    // 3. Confirm submission to the frontend.
    return res.json({ message: "Verification submitted for review." });
  } catch (err) {
    return serverError(res);
  }
};

exports.verifyUser = async (req, res) => {
  // 1. Validate the admin's decision from the frontend.
  const { userId, status } = req.body || {};
  if (!mongoose.isValidObjectId(userId) || !["verified", "rejected"].includes(status)) {
    return res.status(400).json({ message: "Enter a valid user and verification decision." });
  }

  try {
    // 2. Update both verification fields together after checking the account.
    const user = await User.findById(userId);
    if (!user) return res.status(404).json({ message: "User not found." });
    if (user.role === "admin") return res.status(400).json({ message: "Admin accounts cannot be reviewed here." });
    if (!user.verification?.documentUrl) return res.status(400).json({ message: "The user has not submitted a document link." });
    user.verification.status = status;
    user.isVerified = status === "verified";
    await user.save();

    // 3. Return the review result to the frontend.
    return res.json({ message: `User ${status}.` });
  } catch (err) {
    return serverError(res);
  }
};

exports.getAllUsers = async (req, res) => {
  try {
    // 1. The authenticated admin requests the user list; no frontend data is required.
    // 2. Fetch account details without password hashes.
    const users = await User.find().select("-password");
    // 3. Send the list to the admin dashboard.
    return res.json(users);
  } catch (err) {
    return serverError(res);
  }
};
