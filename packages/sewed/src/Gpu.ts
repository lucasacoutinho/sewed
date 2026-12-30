import { app } from "electron";
import type { Gpu } from "./Application.ts";
import type { Declaration } from "./Declaration.ts";
import { gpu } from "./internal/Declarations.ts";

export type Options = Gpu;

/** Declares GPU settings that must precede readiness; `acceleration: false` disables the GPU. */
export const declare = (options: Options): Declaration => gpu(app, options);
