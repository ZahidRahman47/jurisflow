import AppError from "../utils/AppError.js";

const SOURCES = ["body", "query", "params"];

export default function validate(schema, source = "body") {
  if (!SOURCES.includes(source)) {
    throw new Error(`validate() source must be one of: ${SOURCES.join(", ")}`);
  }

  return (req, res, next) => {
    const result = schema.safeParse(req[source] ?? {});

    if (!result.success) {
      const details = result.error.issues.map((issue) => ({
        field: issue.path.join(".") || null,
        message: issue.message,
      }));
      return next(AppError.badRequest("Validation failed", details));
    }

    req.validated = { ...req.validated, [source]: result.data };

    if (source === "body") {
      req.body = result.data;
    }

    next();
  };
}
