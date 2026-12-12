# {{name}}

This Sewed app runs on Electrobun. Main creates the window and a clock worker. The React renderer receives only the clock and window controls.

Install Node 24 or later, pnpm 11 and Bun. From the project directory, run

```sh
pnpm install
pnpm typecheck
pnpm dev
```

`pnpm dev` launches Electrobun through the Sewed Vite plugin. `pnpm start` runs the same development command. `pnpm build` compiles main, worker and renderer sources into `dist`.

For a local Electrobun bundle, run `pnpm build` followed by `pnpm exec electrobun build`. The prebuild script bundles the clock worker with Bun. Electrobun copies the worker and the Vite renderer into the app.

To change which owners the renderer can call, update the slots in `src/shared/bindings.ts`, their bindings in `src/main/app.ts` and the clients in `src/renderer/App.tsx` together.

If you used `--local-packages`, keep the tarballs available at the paths recorded in `package.json`.
