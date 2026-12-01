import dotenv from "dotenv";

dotenv.config({ quiet: true });

const errors = [];

const ALLOWED_ENVS = ["development", "production", "test"];
const nodeEnv = process.env.NODE_ENV ?? "development";
const isProduction = nodeEnv === "production";

if (!ALLOWED_ENVS.includes(nodeEnv)) {
  errors.push(`NODE_ENV must be one of: ${ALLOWED_ENVS.join(", ")} (got "${nodeEnv}")`);
}

function readInteger(name, defaultValue, min, max) {
  const raw = process.env[name];
  const value = Number(raw ?? defaultValue);
  if (!Number.isInteger(value) || value < min || value > max) {
    errors.push(`${name} must be an integer between ${min} and ${max} (got "${raw}")`);
  }
  return value;
}

function isValidOrigin(value) {
  return URL.canParse(value) && new URL(value).origin === value;
}

const port = readInteger("PORT", 5000, 1, 65535);
const trustProxy = readInteger("TRUST_PROXY", 0, 0, 10);

const mongoUri = process.env.MONGODB_URI;

if (!mongoUri) {
  errors.push("MONGODB_URI is required");
} else if (!/^mongodb(\+srv)?:\/\//.test(mongoUri)) {
  errors.push("MONGODB_URI must start with mongodb:// or mongodb+srv://");
}

const DEV_CORS_ORIGINS = ["http://localhost:3000", "http://localhost:5173"];

let corsOrigins = (process.env.CORS_ORIGINS ?? "")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

if (corsOrigins.length === 0) {
  if (isProduction) {
    errors.push("CORS_ORIGINS is required in production");
  } else {
    corsOrigins = DEV_CORS_ORIGINS;
  }
}

for (const origin of corsOrigins) {
  if (!isValidOrigin(origin)) {
    errors.push(`CORS_ORIGINS contains an invalid origin: "${origin}" (expected e.g. https://app.example.com)`);
  }
}

const appUrl = process.env.APP_URL ?? (isProduction ? undefined : "http://localhost:5173");

if (!appUrl) {
  errors.push("APP_URL is required in production");
} else if (!isValidOrigin(appUrl)) {
  errors.push(`APP_URL must be an origin like https://app.example.com (got "${appUrl}")`);
}

const jwtAccessSecret = process.env.JWT_ACCESS_SECRET;

if (!jwtAccessSecret || jwtAccessSecret.length < 32) {
  errors.push("JWT_ACCESS_SECRET is required and must be at least 32 characters");
}

const accessTokenTtlMinutes = readInteger("ACCESS_TOKEN_TTL_MINUTES", 15, 1, 60);
const refreshTokenTtlDays = readInteger("REFRESH_TOKEN_TTL_DAYS", 30, 1, 90);

const smtp = {
  host: process.env.SMTP_HOST,
  port: readInteger("SMTP_PORT", 587, 1, 65535),
  user: process.env.SMTP_USER,
  pass: process.env.SMTP_PASS,
};

const emailFrom = process.env.EMAIL_FROM ?? "JurisFlow <no-reply@jurisflow.local>";

if (isProduction) {
  for (const name of ["SMTP_HOST", "SMTP_USER", "SMTP_PASS", "EMAIL_FROM"]) {
    if (!process.env[name]) errors.push(`${name} is required in production`);
  }
}

if (errors.length > 0) {
  throw new Error(`Invalid environment configuration:\n  - ${errors.join("\n  - ")}`);
}

const env = Object.freeze({
  nodeEnv,
  isProduction,
  port,
  trustProxy,
  mongoUri,
  corsOrigins: Object.freeze(corsOrigins),
  appUrl,
  jwt: Object.freeze({
    accessSecret: jwtAccessSecret,
    accessTokenTtlMinutes,
    refreshTokenTtlDays,
  }),
  email: Object.freeze({
    from: emailFrom,
    smtp: Object.freeze({ ...smtp, enabled: Boolean(smtp.host) }),
  }),
});

export default env;
