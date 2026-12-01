import AppError from "../utils/AppError.js";

export default function authorize(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      throw AppError.unauthorized();
    }

    if (!allowedRoles.includes(req.user.role)) {
      throw AppError.forbidden();
    }

    next();
  };
}
