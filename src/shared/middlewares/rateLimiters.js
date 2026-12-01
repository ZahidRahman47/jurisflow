import rateLimit from "express-rate-limit";
import env from "../../config/env.js";

function createLimiter({ windowMinutes, limit, message, skipSuccessfulRequests = false }) {
  return rateLimit({
    windowMs: windowMinutes * 60 * 1000,
    limit,
    skipSuccessfulRequests,
    // The test suite fires many requests from one IP; limits are not under test there.
    skip: () => env.nodeEnv === "test",
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: { success: false, message },
  });
}

export const loginLimiter = createLimiter({
  windowMinutes: 15,
  limit: 10,
  skipSuccessfulRequests: true,
  message: "Too many failed login attempts, please try again in 15 minutes",
});

export const registerLimiter = createLimiter({
  windowMinutes: 60,
  limit: 10,
  message: "Too many accounts created from this IP, please try again later",
});

export const emailLimiter = createLimiter({
  windowMinutes: 60,
  limit: 5,
  message: "Too many requests, please try again later",
});

export const inviteLimiter = createLimiter({
  windowMinutes: 60,
  limit: 30,
  message: "Too many invitations sent, please try again later",
});

export const tokenLimiter = createLimiter({
  windowMinutes: 15,
  limit: 20,
  message: "Too many attempts, please try again later",
});

export const refreshLimiter = createLimiter({
  windowMinutes: 15,
  limit: 60,
  message: "Too many requests, please try again later",
});
