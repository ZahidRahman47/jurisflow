import mongoose from "mongoose";

const counterSchema = new mongoose.Schema(
  {
    firmId: { type: mongoose.Schema.Types.ObjectId, ref: "Firm", required: true },
    name: { type: String, required: true },
    seq: { type: Number, default: 0 },
  },
  { versionKey: false }
);

counterSchema.index({ firmId: 1, name: 1 }, { unique: true });

const Counter = mongoose.model("Counter", counterSchema);

export default Counter;
