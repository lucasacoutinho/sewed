import { writeFileSync } from "node:fs";

writeFileSync(new URL(import.meta.url).searchParams.get("pidFile"), String(process.pid));
await new Promise(() => {});
