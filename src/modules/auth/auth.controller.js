import env from "../../config/env.js";
import * as authService from "./auth.service.js";

const REFRESH_COOKIE_NAME = "refreshToken";

const refreshCookieOptions = {
  httpOnly: true,
  secure: env.isProduction,
  sameSite: "strict",
  path: "/api/auth",
};

function requestContext(req) {
  return { ip: req.ip, userAgent: req.get("User-Agent") };
}

function sendSession(res, statusCode, { user, accessToken, refreshToken, refreshTokenExpiresAt }) {
  res.cookie(REFRESH_COOKIE_NAME, refreshToken, {
    ...refreshCookieOptions,
    expires: refreshTokenExpiresAt,
  });

  res.status(statusCode).json({
    success: true,
    data: { user, accessToken },
  });
}

function clearRefreshCookie(res) {
  res.clearCookie(REFRESH_COOKIE_NAME, refreshCookieOptions);
}

export async function register(req, res) {
  const session = await authService.register(req.body, requestContext(req));
  sendSession(res, 201, session);
}

export async function login(req, res) {
  const session = await authService.login(req.body, requestContext(req));
  sendSession(res, 200, session);
}

export async function refresh(req, res) {
  try {
    const session = await authService.refreshSession(
      req.cookies[REFRESH_COOKIE_NAME],
      requestContext(req)
    );
    sendSession(res, 200, session);
  } catch (err) {
    clearRefreshCookie(res);
    throw err;
  }
}

export async function logout(req, res) {
  await authService.logout(req.cookies[REFRESH_COOKIE_NAME]);
  clearRefreshCookie(res);
  res.json({ success: true, message: "Logged out" });
}

export async function logoutAll(req, res) {
  await authService.logoutAll(req.user.id);
  clearRefreshCookie(res);
  res.json({ success: true, message: "Logged out from all devices" });
}

export async function me(req, res) {
  const user = await authService.getCurrentUser(req.user.id);
  res.json({ success: true, data: { user } });
}

export async function verifyEmail(req, res) {
  await authService.verifyEmail(req.body.token);
  res.json({ success: true, message: "Email verified" });
}

export async function resendVerification(req, res) {
  await authService.resendVerification(req.body.email);
  res.json({
    success: true,
    message: "If that account exists and is not yet verified, a verification email has been sent",
  });
}

export async function forgotPassword(req, res) {
  await authService.forgotPassword(req.body.email);
  res.json({
    success: true,
    message: "If an account with that email exists, a password reset link has been sent",
  });
}

export async function resetPassword(req, res) {
  await authService.resetPassword(req.body);
  clearRefreshCookie(res);
  res.json({ success: true, message: "Password has been reset, please log in" });
}

export async function changePassword(req, res) {
  const session = await authService.changePassword(req.user.id, req.body, requestContext(req));
  sendSession(res, 200, session);
}

export async function acceptInvite(req, res) {
  const session = await authService.acceptInvite(req.body, requestContext(req));
  sendSession(res, 200, session);
}
