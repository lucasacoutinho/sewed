# {{name}}

A Sewed Electron application: main owns the window and a worker, the worker owns the clock, and the renderer is an ordinary React app that calls explicitly bound owners.

```sh
{{manager}} install
{{manager}} run dev
```

If this project was created with `--local-packages`, its Sewed dependencies reference local tarballs by absolute `file:` paths. Keep those archives available for later installs and frozen-lockfile reinstalls.

`{{manager}} run dev` starts Vite with `@sewed/vite`, which compiles `src/main` and `src/worker`, launches Electron, keeps React Fast Refresh for the renderer, and restarts the application after a successful main or worker compilation.

| Directory      | Owns                                                     |
| -------------- | -------------------------------------------------------- |
| `src/shared`   | RPC contracts and binding slots; no runtime resources    |
| `src/worker`   | Worker definitions, run on Node worker threads by main   |
| `src/main`     | Windows, workers, and which owner each renderer receives |
| `src/renderer` | React components and the Effect-owned renderer entry     |

`src/renderer/main.tsx` calls `Renderer.run(entry, mount("#root", <App />))` directly. The SDK resolves the container when the Effect executes and releases the React root with the renderer scope. There is no application-defined mounting wrapper.

`{{manager}} install` patches TypeScript with the Effect language service, so `{{manager}} run typecheck` and `{{manager}} run build` report Effect mistakes, such as an Effect that is built and never run, beside type errors. The plugin options are in the two `tsconfig` files.

`{{manager}} run build` emits `dist/main`, `dist/worker`, and `dist/renderer`. In the Electron starter, the `bundleElectron` plugin bundles main and the clock worker separately and copies `preload.cjs` beside main. Add new worker and utility sources to its `entries` list in `vite.config.ts`. Run `{{manager}} run start` to build and launch the app.
