import mongoose from "mongoose";
import bcrypt from "bcrypt";
import { ApiError } from "../utils/ApiError.js";

const SALT_ROUNDS = 12;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, "Name is required"],
      trim: true,
      maxlength: [100, "Name must be at most 100 characters"],
    },
    email: {
      type: String,
      required: [true, "Email is required"],
      unique: true,
      lowercase: true,
      trim: true,
      match: [EMAIL_PATTERN, "Email format is invalid"],
    },
    passwordHash: {
      type: String,
      required: true,
      select: false, // never returned by default queries
    },
  },
  { timestamps: true }
);

// Never serialize sensitive fields, even if they were accidentally selected.
userSchema.set("toJSON", {
  transform: (doc, ret) => {
    ret.id = ret._id.toString();
    delete ret._id;
    delete ret.__v;
    delete ret.passwordHash;
    return ret;
  },
});

userSchema.statics.hashPassword = function hashPassword(plainPassword) {
  return bcrypt.hash(plainPassword, SALT_ROUNDS);
};

// Creates a user with a bcrypt-hashed password. Duplicate emails surface as
// Mongo error 11000 and are converted to HTTP 409 by middleware/error.js.
userSchema.statics.createWithPassword = async function createWithPassword({ name, email, password }) {
  const passwordHash = await this.hashPassword(password);
  return this.create({ name, email, passwordHash });
};

// Dummy hash so a login attempt for an unknown email takes about as long as a
// real one, which limits account enumeration through timing.
let dummyHashPromise = null;
const getDummyHash = () => {
  dummyHashPromise ??= bcrypt.hash("crewops-timing-equalizer", SALT_ROUNDS);
  return dummyHashPromise;
};

// Verifies credentials. Returns the user document or throws ApiError(401).
userSchema.statics.authenticate = async function authenticate(email, password) {
  const user = await this.findOne({ email: String(email).trim().toLowerCase() }).select("+passwordHash");
  const hashToCompare = user ? user.passwordHash : await getDummyHash();
  const passwordMatches = await bcrypt.compare(password, hashToCompare);
  if (!user || !passwordMatches) {
    throw new ApiError(401, "Invalid email or password");
  }
  return user;
};

userSchema.methods.comparePassword = function comparePassword(plainPassword) {
  return bcrypt.compare(plainPassword, this.passwordHash);
};

const User = mongoose.model("User", userSchema);
export default User;
