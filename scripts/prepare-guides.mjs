import { join } from "node:path";
import { materializeWalkthrough } from "./internal/walkthrough.mjs";

if (process.argv.length !== 2) {
  console.error("Usage: prepare-guides.mjs");
  process.exit(2);
}

// Match the order used by the packed consumer. The workspace builds on the clock example.
const root = join(import.meta.dirname, "..");
const guides = join(root, ".artifacts", "guides");
for (const guide of ["getting-started.md", "binding-composition.md"]) {
  materializeWalkthrough(join(root, "docs", guide), guides);
}
