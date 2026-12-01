import mongoose from "mongoose";

export const TASK_STATUSES = ["todo", "in_progress", "done"];
export const TASK_PRIORITIES = ["low", "medium", "high", "urgent"];

const { ObjectId } = mongoose.Schema.Types;

const taskSchema = new mongoose.Schema(
  {
    firmId: {
      type: ObjectId,
      ref: "Firm",
      required: [true, "Firm is required"],
      immutable: true,
    },
    // Optional: a task can be general firm work rather than tied to a matter.
    matterId: {
      type: ObjectId,
      ref: "Matter",
    },
    title: {
      type: String,
      required: [true, "Title is required"],
      trim: true,
      maxlength: [200, "Title must be at most 200 characters"],
    },
    description: {
      type: String,
      trim: true,
      maxlength: [5000, "Description must be at most 5000 characters"],
    },
    assigneeId: {
      type: ObjectId,
      ref: "User",
    },
    dueDate: {
      type: Date,
    },
    priority: {
      type: String,
      enum: {
        values: TASK_PRIORITIES,
        message: `Priority must be one of: ${TASK_PRIORITIES.join(", ")}`,
      },
      default: "medium",
    },
    status: {
      type: String,
      enum: {
        values: TASK_STATUSES,
        message: `Status must be one of: ${TASK_STATUSES.join(", ")}`,
      },
      default: "todo",
    },
    completedAt: {
      type: Date,
      default: null,
    },
    createdBy: {
      type: ObjectId,
      ref: "User",
      required: true,
      immutable: true,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(doc, ret) {
        delete ret.__v;
        return ret;
      },
    },
  }
);

taskSchema.index({ firmId: 1, status: 1, dueDate: 1 });
taskSchema.index({ firmId: 1, assigneeId: 1, status: 1, dueDate: 1 });
taskSchema.index({ firmId: 1, matterId: 1, status: 1 });

const Task = mongoose.model("Task", taskSchema);

export default Task;
