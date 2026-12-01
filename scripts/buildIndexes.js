// Creates all schema indexes. Run on deploy in production, where autoIndex is disabled:
//   npm run db:indexes
import "../src/app.js"; // registers every model
import { connectDatabase, disconnectDatabase, buildIndexes } from "../src/config/database.js";

try {
  await connectDatabase();
  await buildIndexes();
  console.info("[db] indexes are up to date");
  await disconnectDatabase();
} catch (err) {
  console.error("[db] could not build indexes:", err.message);
  process.exit(1);
}
