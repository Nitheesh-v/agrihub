const mongoose = require("mongoose");

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, "Name is required"],
      trim: true,
      maxlength: 120,
    },

    email: {
      type: String,
      required: [true, "Email is required"],
      unique: true,
      lowercase: true,
      trim: true,
      index: true,
    },

    password: {
      type: String,
      required: [true, "Password is required"],
      minlength: 8,
      select: false, // never returned unless explicitly asked for
    },

    role: {
      type: String,
      enum: ["farmer", "buyer", "company", "admin"],
      default: "farmer",
      required: true,
    },

    phone: {
      type: String,
      trim: true,
      maxlength: 20,
    },

    isVerified: {
      type: Boolean,
      default: false,
      index: true,
    },

    verification: {
      status: {
        type: String,
        enum: ["pending", "verified", "rejected"],
        default: "pending",
      },
      documentUrl: String,
      documentType: String,
      reviewedAt: Date,
      reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
      rejectionReason: String,
    },

    companyDetails: {
      companyName: { type: String, trim: true, maxlength: 160 },
      phone: { type: String, trim: true, maxlength: 20 },
      address: { type: String, trim: true, maxlength: 400 },
      city: { type: String, trim: true, maxlength: 80 },
      state: { type: String, trim: true, maxlength: 80 },
      pincode: { type: String, trim: true, maxlength: 12 },
      gstin: { type: String, trim: true, maxlength: 20 },
    },

    refreshTokens: {
      type: [{ tokenHash: String, createdAt: { type: Date, default: Date.now } }],
      default: [],
      select: false,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        // Belt-and-braces: `password` is already `select: false`, but a stray
        // `.select("+password")` somewhere must never reach a response body.
        delete ret.password;
        delete ret.refreshTokens;
        delete ret.__v;
        return ret;
      },
    },
  }
);

userSchema.index({ "verification.status": 1, createdAt: -1 });

userSchema.virtual("displayName").get(function () {
  return this.companyDetails?.companyName || this.name;
});

module.exports = mongoose.model("User", userSchema);
