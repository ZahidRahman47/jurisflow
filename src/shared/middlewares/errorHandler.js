import mongoose from "mongoose";

function normalizeError(err) {
  if (err.isOperational) {
    return { statusCode: err.statusCode, message: err.message, details: err.details };
  }

  if (err instanceof mongoose.Error.ValidationError) {
    return {
      statusCode: 400,
      message: "Validation failed",
      details: Object.values(err.errors).map((e) => ({ field: e.path, message: e.message })),
    };
  }

  if (err instanceof mongoose.Error.CastError) {
    return { statusCode: 400, message: `Invalid value for ${err.path}` };
  }

  if (err.code === 11000) {
    const field = Object.keys(err.keyValue ?? {})[0] ?? "field";
    return { statusCode: 409, message: `A record with this ${field} already exists` };
  }

  if (err.type && err.status && err.status < 500) {
    return { statusCode: err.status, message: err.expose ? err.message : "Bad request" };
  }

  return { statusCode: 500, message: "Internal Server Error" };
}

export default function errorHandler(err, req, res, next) {
  if (res.headersSent) {
    return next(err);
  }

  const { statusCode, message, details } = normalizeError(err);

  if (statusCode >= 500) {
    console.error(`[error] ${req.method} ${req.originalUrl}`, err);
  }

  res.status(statusCode).json({
    success: false,
    message,
    ...(details && { errors: details }),
  });
}
