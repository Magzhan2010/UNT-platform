// Usage: npm run hash -- mypassword   → paste the output into Students.password
import { createHash } from "node:crypto";
const pw = process.argv[2];
if (!pw) { console.error("Usage: npm run hash -- <password>"); process.exit(1); }
console.log("sha256:" + createHash("sha256").update(pw).digest("hex"));
