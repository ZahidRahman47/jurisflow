import Firm from "../firm/firm.model.js";
import User from "./user.model.js";
import AuthToken from "../auth/authToken.model.js";
import AppError from "../../shared/utils/AppError.js";
import escapeRegex from "../../shared/utils/escapeRegex.js";
import paginate from "../../shared/utils/paginate.js";
import { createAuthToken, logoutAll, sendInBackground } from "../auth/auth.service.js";
import { sendInvitationEmail } from "../../shared/services/email.service.js";

const MANAGEABLE_ROLES = {
  owner: ["admin", "lawyer", "staff"],
  admin: ["lawyer", "staff"],
};

function canManageRole(actorRole, targetRole) {
  return MANAGEABLE_ROLES[actorRole]?.includes(targetRole) ?? false;
}

function assertCanManage(actor, target) {
  if (target._id.toString() === actor.id) {
    throw AppError.forbidden("You cannot perform this action on your own account");
  }

  if (!canManageRole(actor.role, target.role)) {
    throw AppError.forbidden("You do not have permission to manage this user");
  }
}

function assertCanAssignRole(actor, role) {
  if (!canManageRole(actor.role, role)) {
    throw AppError.forbidden(`You do not have permission to assign the ${role} role`);
  }
}

async function findFirmUser(firmId, userId) {
  const user = await User.findOne({ _id: userId, firmId });
  if (!user) {
    throw AppError.notFound("User not found");
  }
  return user;
}

async function sendInvitation(user) {
  const firm = await Firm.findById(user.firmId).select("name").lean();
  const token = await createAuthToken(user._id, "invitation");
  sendInBackground(sendInvitationEmail(user, firm.name, token), "invitation email");
}

export async function listUsers(firmId, { page, limit, role, status, search }) {
  const filter = { firmId };

  if (role) filter.role = role;
  if (status) filter.status = status;

  if (search) {
    const pattern = new RegExp(escapeRegex(search), "i");
    filter.$or = [{ firstName: pattern }, { lastName: pattern }, { email: pattern }];
  }

  const { items, pagination } = await paginate(User, filter, { page, limit });
  return { users: items, pagination };
}

export async function getUser(firmId, userId) {
  return findFirmUser(firmId, userId);
}

export async function updateMe(actor, updates) {
  const user = await findFirmUser(actor.firmId, actor.id);
  user.set(updates);
  await user.save();
  return user;
}

export async function inviteUser(actor, { firstName, lastName, email, role }) {
  if (!actor.isEmailVerified) {
    throw AppError.forbidden("Verify your email address before inviting team members");
  }

  assertCanAssignRole(actor, role);

  const existing = await User.exists({ email });
  if (existing) {
    throw AppError.conflict("A user with this email already exists");
  }

  const user = await User.create({
    firmId: actor.firmId,
    firstName,
    lastName,
    email,
    role,
    status: "invited",
  });

  await sendInvitation(user);

  return user;
}

export async function resendInvite(actor, userId) {
  const user = await findFirmUser(actor.firmId, userId);

  if (user.status !== "invited") {
    throw AppError.badRequest("This user has already accepted their invitation");
  }

  assertCanManage(actor, user);

  await sendInvitation(user);
}

export async function revokeInvite(actor, userId) {
  const user = await findFirmUser(actor.firmId, userId);

  if (user.status !== "invited") {
    throw AppError.badRequest("Only pending invitations can be revoked");
  }

  assertCanManage(actor, user);

  const { deletedCount } = await User.deleteOne({ _id: user._id, firmId: actor.firmId, status: "invited" });
  if (deletedCount === 0) {
    throw AppError.conflict("This invitation was accepted before it could be revoked");
  }

  await AuthToken.deleteMany({ userId: user._id });
}

export async function updateRole(actor, userId, role) {
  const user = await findFirmUser(actor.firmId, userId);

  assertCanManage(actor, user);
  assertCanAssignRole(actor, role);

  if (user.role !== role) {
    user.role = role;
    await user.save();
  }

  return user;
}

export async function updateStatus(actor, userId, status) {
  const user = await findFirmUser(actor.firmId, userId);

  if (user.status === "invited") {
    throw AppError.badRequest("Pending invitations cannot be enabled or disabled, revoke the invitation instead");
  }

  assertCanManage(actor, user);

  if (user.status !== status) {
    user.status = status;
    await user.save();

    if (status === "disabled") {
      await logoutAll(user._id);
    }
  }

  return user;
}

// Ensures every id belongs to an active member of the firm (used when assigning work).
export async function assertActiveMembers(firmId, userIds, label = "User") {
  const ids = [...new Set(userIds.filter(Boolean).map(String))];
  if (ids.length === 0) return;

  const count = await User.countDocuments({ _id: { $in: ids }, firmId, status: "active" });
  if (count !== ids.length) {
    throw AppError.badRequest(`${label} must be an active member of your firm`);
  }
}
