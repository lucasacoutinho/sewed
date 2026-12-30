import { copyFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, join, relative, resolve } from "node:path";
import type { Plugin } from "vite";
import { isWithin } from "./internal/tsc.js";

export interface ElectronBundleOptions {
  /** Main process source, relative to the Vite config directory. */
  readonly main: string;
  /** Independently loaded worker and utility sources. */
  readonly entries?: ReadonlyArray<string>;
  /** Source tree whose relative paths are preserved in the output. Defaults to src. */
  readonly rootDir?: string;
  /** ESM output directory. Defaults to dist. */
  readonly outDir?: string;
  /** Additional dependencies to load at runtime, such as native Node modules. */
  readonly external?: ReadonlyArray<string>;
  readonly tsconfig?: string;
  readonly cwd?: string;
}

/** Bundles Electron's Node entries for production and places the sandbox preload beside main. */
export function bundleElectron(options: ElectronBundleOptions): Plugin {
  let projectDir = process.cwd();
  return {
    name: "sewed-bundle-electron",
    apply: "build",
    configResolved(config) {
      projectDir = resolve(
        options.cwd ?? (config.configFile ? dirname(config.configFile) : process.cwd()),
      );
    },
    async writeBundle() {
      const root = resolve(projectDir, options.rootDir ?? "src");
      const out = resolve(projectDir, options.outDir ?? "dist");
      const main = resolve(projectDir, options.main);
      const entries = [main, ...(options.entries ?? []).map((file) => resolve(projectDir, file))];
      for (const file of entries) {
        if (!isWithin(root, file) || isWithin(out, file) || !/\.(?:[jt]sx?|m[jt]s)$/.test(file)) {
          throw new Error(
            `Invalid Electron entry ${file}. Expected a source under ${root} outside ${out}.`,
          );
        }
      }
      const preload = createRequire(join(projectDir, "package.json")).resolve(
        "@sewed/core/preload",
      );
      const { build } = await import("esbuild");
      await build({
        absWorkingDir: projectDir,
        entryPoints: entries,
        outdir: out,
        outbase: root,
        bundle: true,
        platform: "node",
        format: "esm",
        external: ["electron", ...(options.external ?? [])],
        ...(options.tsconfig === undefined ? null : { tsconfig: options.tsconfig }),
      });
      await copyFile(preload, join(out, relative(root, dirname(main)), "preload.cjs"));
    },
  };
}
