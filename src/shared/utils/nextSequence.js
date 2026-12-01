import Counter from "../models/counter.model.js";

// Atomically returns the next number in a per-firm sequence (1, 2, 3, ...).
export default async function nextSequence(firmId, name, { session } = {}) {
  const counter = await Counter.findOneAndUpdate(
    { firmId, name },
    { $inc: { seq: 1 } },
    { upsert: true, returnDocument: "after", session }
  );
  return counter.seq;
}
