import crypto from "node:crypto";
import mongoose from "mongoose";
import argon2 from "argon2";
import env from "../../config/env.js";
import Firm from "../firm/firm.model.js";
import User from "../users/user.model.js";
import RefreshToken from "./refreshToken.model.js";
import AuthToken from "./authToken.model.js";
import AppError from "../../shared/utils/AppError.js";
import { signAccessToken, generateRandomToken, hashToken } from "../../shared/utils/tokens.js";
import { sendVerificationEmail, sendPasswordResetEmail } from "../../shared/services/email.service.js";

const HOUR = 60 * 60 * 1000;

const AUTH_TOKEN_TTL = {
  email_verification: 24 * HOUR,
  password_reset: 30 * 60 * 1000,
  invitation: 7 * 24 * HOUR,
};

const DUMMY_PASSWORD_HASH = await argon2.hash("dummy-password-for-timing");

export function sendInBackground(promise, label) {
  promise.catch((err) => console.error(`[email] failed to send ${label}:`, err.message));
}

export async function createAuthToken(userId, type) {
  await AuthToken.deleteMany({ userId, type });

  const token = generateRandomToken();
  await AuthToken.create({
    userId,
    type,
    tokenHash: hashToken(token),
    expiresAt: new Date(Date.now() + AUTH_TOKEN_TTL[type]),
  });

  return token;
}

async function consumeAuthToken(token, type) {
  const authToken = await AuthToken.findOneAndDelete({
    tokenHash: hashToken(token),
    type,
    expiresAt: { $gt: new Date() },
  });

  if (!authToken) {
    throw AppError.badRequest("This link is invalid or has expired");
  }

  return authToken;
}

async function issueSession(user, context, family = crypto.randomUUID()) {
  const refreshToken = generateRandomToken();
  const refreshTokenExpiresAt = new Date(Date.now() + env.jwt.refreshTokenTtlDays * 24 * HOUR);

  await RefreshToken.create({
    userId: user._id,
    tokenHash: hashToken(refreshToken),
    family,
    expiresAt: refreshTokenExpiresAt,
    userAgent: context.userAgent?.slice(0, 300),
    ip: context.ip,
  });

  return {
    accessToken: signAccessToken(user),
    refreshToken,
    refreshTokenExpiresAt,
  };
}

async function assertCanSignIn(user) {
  if (user.status === "disabled") {
    throw AppError.forbidden("This account has been disabled");
  }

  const firm = await Firm.findById(user.firmId).select("status").lean();
  if (!firm || firm.status !== "active") {
    throw AppError.forbidden("This firm's account is suspended");
  }
}

export async function register(input, context) {
  const existing = await User.exists({ email: input.email });
  if (existing) {
    throw AppError.conflict("An account with this email already exists");
  }

  const user = await mongoose.connection.transaction(async (session) => {
    const [firm] = await Firm.create(
      [{ name: input.firmName, email: input.firmEmail ?? input.email, phone: input.firmPhone }],
      { session }
    );

    const [owner] = await User.create(
      [
        {
          firmId: firm._id,
          firstName: input.firstName,
          lastName: input.lastName,
          email: input.email,
          password: input.password,
          role: "owner",
        },
      ],
      { session }
    );

    return owner;
  });

  const verificationToken = await createAuthToken(user._id, "email_verification");
  sendInBackground(sendVerificationEmail(user, verificationToken), "verification email");

  const tokens = await issueSession(user, context);
  return { user, ...tokens };
}

export async function login({ email, password }, context) {
  const user = await User.findOne({ email }).select("+password");

  const passwordHash = user?.password ?? DUMMY_PASSWORD_HASH;
  const isPasswordValid = await argon2.verify(passwordHash, password);

  if (!user || !user.password || !isPasswordValid) {
    throw AppError.unauthorized("Invalid email or password");
  }

  await assertCanSignIn(user);

  user.lastLoginAt = new Date();
  await User.updateOne({ _id: user._id }, { lastLoginAt: user.lastLoginAt });

  const tokens = await issueSession(user, context);
  return { user, ...tokens };
}

export async function refreshSession(refreshToken, context) {
  if (!refreshToken) {
    throw AppError.unauthorized("Refresh token missing");
  }

  const tokenHash = hashToken(refreshToken);
  const now = new Date();

  const current = await RefreshToken.findOneAndUpdate(
    { tokenHash, revokedAt: null, expiresAt: { $gt: now } },
    { revokedAt: now }
  );

  if (!current) {
    const reused = await RefreshToken.findOne({ tokenHash });
    if (reused?.revokedAt) {
      await RefreshToken.updateMany(
        { family: reused.family, revokedAt: null },
        { revokedAt: now }
      );
      console.warn(`[auth] refresh token reuse detected for user ${reused.userId}, session family revoked`);
    }
    throw AppError.unauthorized("Session expired, please log in again");
  }

  const user = await User.findById(current.userId);
  if (!user) {
    throw AppError.unauthorized("Session expired, please log in again");
  }

  await assertCanSignIn(user);

  const tokens = await issueSession(user, context, current.family);
  return { user, ...tokens };
}

export async function logout(refreshToken) {
  if (!refreshToken) return;

  await RefreshToken.updateOne(
    { tokenHash: hashToken(refreshToken), revokedAt: null },
    { revokedAt: new Date() }
  );
}

export async function logoutAll(userId) {
  await RefreshToken.updateMany({ userId, revokedAt: null }, { revokedAt: new Date() });
}

export async function getCurrentUser(userId) {
  const user = await User.findById(userId).populate("firmId", "name email phone status");
  if (!user) {
    throw AppError.unauthorized();
  }
  return user;
}

export async function verifyEmail(token) {
  const authToken = await consumeAuthToken(token, "email_verification");
  await User.updateOne({ _id: authToken.userId }, { isEmailVerified: true });
}

export async function resendVerification(email) {
  const user = await User.findOne({ email, status: "active", isEmailVerified: false });
  if (!user) return;

  const token = await createAuthToken(user._id, "email_verification");
  sendInBackground(sendVerificationEmail(user, token), "verification email");
}

export async function forgotPassword(email) {
  const user = await User.findOne({ email, status: "active" });
  if (!user) return;

  const token = await createAuthToken(user._id, "password_reset");
  sendInBackground(sendPasswordResetEmail(user, token), "password reset email");
}

export async function resetPassword({ token, password }) {
  const authToken = await consumeAuthToken(token, "password_reset");

  const user = await User.findById(authToken.userId);
  if (!user || user.status !== "active") {
    throw AppError.badRequest("This link is invalid or has expired");
  }

  user.password = password;
  user.isEmailVerified = true;
  await user.save();

  await logoutAll(user._id);
}

export async function changePassword(userId, { currentPassword, newPassword }, context) {
  const user = await User.findById(userId).select("+password");
  if (!user) {
    throw AppError.unauthorized();
  }

  const isCurrentValid = await user.comparePassword(currentPassword);
  if (!isCurrentValid) {
    throw AppError.badRequest("Current password is incorrect");
  }

  user.password = newPassword;
  await user.save();

  await logoutAll(user._id);

  const tokens = await issueSession(user, context);
  return { user, ...tokens };
}

export async function acceptInvite({ token, password }, context) {
  const authToken = await consumeAuthToken(token, "invitation");

  const user = await User.findById(authToken.userId);
  if (!user || user.status !== "invited") {
    throw AppError.badRequest("This invitation is invalid or has already been used");
  }

  user.password = password;
  user.status = "active";
  user.isEmailVerified = true;
  await user.save();

  await assertCanSignIn(user);

  const tokens = await issueSession(user, context);
  return { user, ...tokens };
}
