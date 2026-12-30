import { build } from "bun";

const result = await build({
  entrypoints: ["src/worker/clock.ts"],
  outdir: "dist/bun-worker",
  target: "bun",
});
if (!result.success) {
  throw new AggregateError(result.logs, "Could not bundle the clock worker");
}
