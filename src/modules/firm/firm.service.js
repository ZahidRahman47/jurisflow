import mongoose from "mongoose";
import Firm from "./firm.model.js";
import User from "../users/user.model.js";
import AppError from "../../shared/utils/AppError.js";
import nullsToUnset from "../../shared/utils/nullsToUnset.js";

async function findFirm(firmId) {
  const firm = await Firm.findById(firmId);
  if (!firm) {
    throw AppError.notFound("Firm not found");
  }
  return firm;
}

export async function getFirm(firmId) {
  const [firm, memberCounts] = await Promise.all([
    findFirm(firmId),
    User.aggregate([
      { $match: { firmId: new mongoose.Types.ObjectId(firmId) } },
      { $group: { _id: "$status", count: { $sum: 1 } } },
    ]),
  ]);

  const members = { active: 0, invited: 0, disabled: 0 };
  for (const { _id, count } of memberCounts) {
    members[_id] = count;
  }

  return { firm, members };
}

export async function updateFirm(firmId, updates) {
  const firm = await findFirm(firmId);
  firm.set(nullsToUnset(updates));
  await firm.save();
  return firm;
}
