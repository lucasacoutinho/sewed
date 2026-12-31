# Sewed

Build Electron and Electrobun apps with TypeScript and [Effect](https://effect.website). Write the window and worker code against [one desktop API](docs/desktop-hosts.md). Each window can call only the services you bind to it.

[What is Sewed?](docs/introduction.md) · [Documentation](https://lucasacoutinho.github.io/sewed/) · [API reference](https://lucasacoutinho.github.io/sewed/reference/) · [Markdown for agents](https://lucasacoutinho.github.io/sewed/llms.txt)

## Quick start

Use Node.js 24 or later. Choose your package manager to create an Electron app, or follow the [Electrobun instructions](docs/installation.md#start-an-electrobun-project) to use Bun and a native webview.

### npm

```sh
npm create @sewed@1.3.0 my-app
cd my-app
npm install
npm run dev
```

### pnpm

```sh
pnpm dlx @sewed/create@1.3.0 my-app
cd my-app
pnpm install
pnpm run dev
```

### Bun

```sh
bunx @sewed/create@1.3.0 my-app
cd my-app
bun install
bun run dev
```

[How Sewed works](docs/overview.md) · [Electron walkthrough](docs/getting-started.md) · [Electrobun walkthrough](docs/electrobun.md)

Sewed 1.3.0 uses Effect 4.2.3 and supports Electron 41 through 45 and Electrobun 2.x.

## Electron example

The main process opens a window and gives it a clock, window controls and the native theme.

```ts
import { Effect } from "effect";
import { Binding, Renderer } from "@sewed/core";
import {
  App,
  BrowserWindow,
  Capability,
  NativeTheme,
  WindowControls,
  Worker,
} from "@sewed/core/main";
import { Clock, Controls, Theme, bindings } from "../shared/bindings.js";
import { ClockProtocol } from "../shared/contracts.js";

App.run(
  [],
  Effect.gen(function* () {
    const clock = yield* Worker.spawn(
      Worker.entry(new URL("../worker/clock.js", import.meta.url), ClockProtocol),
    );
    const theme = yield* Capability.serve(NativeTheme.capability).pipe(
      Effect.provide(NativeTheme.native({ allowSetSource: true })),
    );
    const window = yield* BrowserWindow.make({ title: "Sewed", width: 960, height: 640 });
    const controls = yield* Capability.serve(WindowControls.capability).pipe(
      Effect.provide(WindowControls.native(window)),
    );

    const url = new URL(
      process.env.SEWED_RENDERER_URL ?? "../renderer/index.html",
      import.meta.url,
    );
    yield* window.webContents.load(Renderer.entry(url, { bindings }), {
      bindings: [
        Binding.to(Clock, clock),
        Binding.to(Controls, controls),
        Binding.to(Theme, theme),
      ],
    });
  }),
);
```

In the renderer, `Renderer.run(entry, mount("#root", <App />))` ties the React root to the renderer's Effect scope. Components read streams and invoke bound operations through external-store hooks without `useEffect`:

```tsx
const clock = useClient(Clock);
const ticks = useStream(() => clock.ticks(), [clock]);
const theme = useClient(Theme);
const setTheme = useAction((source: "light" | "dark") => theme.setSource({ source }));
```

Operations carry their runtime requirement in the type system (`MainContext`, `WorkerContext`, `RendererContext`), so calling main APIs from a renderer or omitting a declared binding in `window.webContents.load` fails at compile time. Closing a scope tears down its windows, workers, sessions, capabilities, and ports. Renderers run sandboxed with context isolation enabled and Node integration disabled, talking to owners over private `MessagePort` channels instead of raw IPC.

Transport and native failures use `SewedError` codes `Startup`, `Protocol`, `Native`, `Closed`, `Limit`, and `Unknown`, with the original cause preserved. `Unknown` means the request left the client without a usable reply, so do not automatically retry side-effecting calls on `Unknown`. Native rules for permissions, navigation, cookies, certificates, and clipboard access are plain data and Effect deciders that run in Node tests via `@sewed/core/testing` and `memory` capability layers.

## Packages

| Package             | Role                                                                                                                                                            |
| ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@sewed/core`       | Core contracts, bindings, transport, portable `@sewed/core/desktop`, and `@sewed/core/main`, `@sewed/core/worker`, `@sewed/core/utility`, `@sewed/core/testing` |
| `@sewed/electron`   | Electron host runner (`run`) and Chromium-only APIs typed with `ElectronContext`                                                                                |
| `@sewed/electrobun` | Electrobun 2.x host runner (`run`), authenticated binary loopback bridge, Vite aliases, and Electrobun-only APIs typed with `ElectrobunContext`                 |
| `@sewed/react`      | `mount`, `useClient`, `useCapability`, `useAction`, `useStream`, and `useResource`                                                                              |
| `@sewed/vite`       | Vite development integration for Electron and Electrobun with React Fast Refresh                                                                                |
| `@sewed/devtools`   | Headless scoped diagnostic snapshots and Effect tracing                                                                                                         |
| `@sewed/builder`    | [Package desktop apps and configure updates](docs/builder.md) for both hosts                                                                                    |
| `@sewed/forge`      | Electron Forge config helper (`makeConfig`), auto-updater, and crash reporting                                                                                  |
| `@sewed/mcp`        | Model Context Protocol servers over Streamable HTTP and stdio, built on `effect/ai`                                                                             |
| `@sewed/create`     | Electron and Electrobun starters with a worker, a React window and Vite                                                                                         |

## Documentation

- Getting started: [installation](docs/installation.md), [Electron](docs/getting-started.md), [Electrobun](docs/electrobun.md), [API guide](docs/api.md)
- Runtime model: [native decisions and policies](docs/native-policy.md), [binding composition](docs/binding-composition.md), [worker dependencies](docs/worker-bindings.md), [stream transport](docs/transport.md), [binary streams](docs/binary-streams.md)
- Surfaces and tooling: [desktop hosts (Electron and Electrobun)](docs/desktop-hosts.md), [Electron API coverage](docs/electron-coverage.md), [testing](docs/testing.md), [Vite integration](docs/development.md), [Electron Forge](docs/forge.md), [headless DevTools](docs/devtools.md), [MCP servers](docs/mcp.md)
- Reference: [generated API reference](docs/reference.md), [changelog](CHANGELOG.md)

## Developing

```sh
pnpm install          # installs dependencies and patches tsc with @effect/tsgo
pnpm build            # builds all packages and bundles the preload
pnpm test             # builds, runs release and API reference checks, typechecks, and runs tests
pnpm test:affected    # runs the same checks and selects tests using a local Tiacore cache
pnpm lint             # runs type-aware lint checks across the workspace
pnpm format:check     # checks formatting with oxfmt
pnpm website:build    # builds the Astro and Starlight docs site
pnpm check:consumer   # packs all tarballs and tests fresh and frozen scaffolded consumers
pnpm check:packaging  # packages a scaffolded app with Electron Forge and boots it
```

The workspace pins Effect 4.2.3. Keep the Effect version from your starter when using a published release.

Run `pnpm build` before `pnpm lint` so the type-aware rules in [Cloudflare's Oxlint preset](https://github.com/cloudflare/oxlint-config) can resolve workspace declarations. To check one file or directory, run `pnpm exec oxlint <path>`. Compiler diagnostics stay with `pnpm test` and `pnpm website:check`, which use the workspace and Astro project settings.

`pnpm test:affected` records a baseline under `.artifacts/tiacore` on the first run and reruns affected test files after edits. It falls back to the full suite if the native adapter is unavailable or a file exceeds Tiacore's 30-second limit. `pnpm test` always runs the full suite with a 60-second timeout per test.

`pnpm install` patches TypeScript with `@effect/tsgo` so Effect diagnostics run alongside type errors. To see the same diagnostics in your editor, point your TypeScript server at `pnpm exec effect-tsgo get-exe-path`.

To bump versions or move the Effect pin across every workspace manifest and the scaffold template:

```sh
node scripts/release.mjs version <semver>
node scripts/release.mjs effect <semver>
pnpm release:pack
```

The [Sewed workflow](.github/workflows/release.yml) checks pull requests and pushes to `main` on Linux, macOS and Windows. Each push to `main` also [deploys the documentation](website/README.md#deployment).

Push a `v<version>` tag that matches the package manifests to release. After the checks pass, the workflow attaches the archives to a GitHub release and publishes them to npm with provenance. Configure npm trusted publishing for `release.yml` on each package or supply the `NPM_TOKEN` repository secret. To retry a release, run the workflow with the existing tag. It skips versions already on npm.

See [AGENTS.md](AGENTS.md) for architecture rules.

## Limits

- Type requirements keep main APIs out of renderers, but they cannot stop heavy JavaScript in a renderer. Put CPU-bound work in a `Worker` or `Utility` entry.
- Raw IPC and arbitrary script injection into Sewed renderers are excluded by design. Guest views expose declared, fenced automation, and `webview` tags require opt-in.
- Platform-specific macOS and Windows surfaces (updater, crash reporting, Touch Bar, dock, taskbar) have typed APIs and CI packaging checks, but still need dedicated native hardware verification.

## License

Apache-2.0. Sewed's binding and runtime foundations derive from [Alchemy](https://github.com/alchemy-run/alchemy), Copyright 2026 Functionless Corp., under the same license. See [NOTICE](NOTICE), [THIRD_PARTY_LICENSES.md](THIRD_PARTY_LICENSES.md), and [docs/upstream.md](docs/upstream.md).
