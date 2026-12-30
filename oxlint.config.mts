import cloudflare from "@cloudflare/oxlint-config";
import { defineConfig } from "oxlint";

export default defineConfig({
  extends: [cloudflare],
  env: cloudflare.env,
  // Sewed checks TypeScript with Effect's patched compiler and Astro in their own projects.
  options: { ...cloudflare.options, typeCheck: false },
  overrides: [{ files: ["website/**/*.astro"], globals: { Astro: "readonly" } }],
  ignorePatterns: [
    ...cloudflare.ignorePatterns,
    "**/.artifacts/**",
    ".remember/**",
    ".sewed-reference-*/**",
    "**/dist/**",
    "packages/*/lib/**",
    "packages/sewed/docs/**",
    "website/.astro/**",
    "website/src/content/docs/**",
    "website/public/markdown/**",
  ],
});
