import { sewed } from "@sewed/vite";
import type { SewedViteOptions } from "@sewed/vite";

export const sewedDevTools = (options: SewedViteOptions): ReturnType<typeof sewed> =>
  sewed({ ...options, env: { ...options.env, SEWED_DEVTOOLS: "1" } });
