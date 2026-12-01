import crypto from "node:crypto";
import jwt from "jsonwebtoken";
import env from "../../config/env.js";

const JWT_OPTIONS = {
  algorithm: "HS256",
  issuer: "jurisflow-api",
  audience: "jurisflow-client",
};

export function signAccessToken(user) {
  return jwt.sign(
    { firmId: user.firmId.toString(), role: user.role },
    env.jwt.accessSecret,
    {
      ...JWT_OPTIONS,
      subject: user._id.toString(),
      expiresIn: env.jwt.accessTokenTtlMinutes * 60,
    }
  );
}

export function verifyAccessToken(token) {
  return jwt.verify(token, env.jwt.accessSecret, {
    algorithms: [JWT_OPTIONS.algorithm],
    issuer: JWT_OPTIONS.issuer,
    audience: JWT_OPTIONS.audience,
  });
}

export function generateRandomToken() {
  return crypto.randomBytes(32).toString("base64url");
}

export function hashToken(token) {
  return crypto.createHash("sha256").update(token).digest("hex");
}
