import User from "../../modules/users/user.model.js";
import AppError from "../utils/AppError.js";
import { verifyAccessToken } from "../utils/tokens.js";

export default async function authenticate(req, res, next) {
  const header = req.get("Authorization");

  if (!header?.startsWith("Bearer ")) {
    throw AppError.unauthorized();
  }

  let payload;
  try {
    payload = verifyAccessToken(header.slice(7));
  } catch {
    throw AppError.unauthorized("Invalid or expired access token");
  }

  const user = await User.findById(payload.sub).select("+passwordChangedAt").lean();

  if (!user || user.status !== "active") {
    throw AppError.unauthorized("Invalid or expired access token");
  }

  if (user.passwordChangedAt) {
    const changedAtSeconds = Math.floor(user.passwordChangedAt.getTime() / 1000);
    if (changedAtSeconds > payload.iat) {
      throw AppError.unauthorized("Password was changed, please log in again");
    }
  }

  req.user = {
    id: user._id.toString(),
    firmId: user.firmId.toString(),
    role: user.role,
    email: user.email,
    isEmailVerified: user.isEmailVerified,
  };

  next();
}
