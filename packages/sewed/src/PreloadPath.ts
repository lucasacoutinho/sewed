import { fileURLToPath } from "node:url";

// This module lives beside preload.cjs in both the package and a bundled main process.
export const preloadPath = () => fileURLToPath(new URL("./preload.cjs", import.meta.url));
