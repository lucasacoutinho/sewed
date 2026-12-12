# Installation

Choose a host for your React window. Both starters let you call a worker and control the window from React.

```mermaid
flowchart TD
    accDescr: Choose Electron for Node.js and Chromium, or Electrobun for Bun and a native webview.
    App[React window] -->|Chromium| Electron[Electron + Node.js]
    App -->|Native webview| Electrobun[Electrobun + Bun]
```

Already have a project? [Add Sewed to an existing app](#add-sewed-to-an-existing-app).

## Before you start

- Install Node.js 24 or later. Electrobun also needs Bun.
- Choose npm, pnpm 11 or 12, or Bun and an empty project directory.

## Use the npm registry

Sewed 1.0.1 is pending publication on public npm. These commands pin the version so you won’t install an older prototype. Check availability with `npm view @sewed/create@1.0.1 version`.

## Start an Electron project

The starter creates `my-app` in the current directory.

```sh title="npm"
npm create @sewed@1.0.1 my-app
cd my-app
npm install
npm run dev
```

```sh title="pnpm"
pnpm dlx @sewed/create@1.0.1 my-app
cd my-app
pnpm install
pnpm run dev
```

```sh title="bun"
bunx @sewed/create@1.0.1 my-app
cd my-app
bun install
bun run dev
```

When the window opens, look for **Worker ticks**. [Connect the worker to the window](getting-started.md) to see how each tick reaches React.

## Start an Electrobun project

Use `--runtime electrobun` to generate a Bun entry point and `electrobun.config.ts`. With npm, the extra `--` forwards the flag to Sewed.

```sh title="npm"
npm create @sewed@1.0.1 my-bun-app -- --runtime electrobun
cd my-bun-app
npm install
npm run dev
```

```sh title="pnpm"
pnpm dlx @sewed/create@1.0.1 my-bun-app --runtime electrobun
cd my-bun-app
pnpm install
pnpm run dev
```

```sh title="bun"
bunx @sewed/create@1.0.1 my-bun-app --runtime electrobun
cd my-bun-app
bun install
bun run dev
```

Open [the Electrobun walkthrough](electrobun.md) to change the clock and build a native bundle.

## Add Sewed to an existing app

Install `@sewed/core`, one host and the matching version of Effect. Keep all `@sewed/*` packages on the same version.

### Electron

```sh title="npm"
npm install -E effect@4.1.7 @sewed/core@1.0.1 @sewed/electron@1.0.1
npm install -D -E electron@45.7.0
```

```sh title="pnpm"
pnpm add -E effect@4.1.7 @sewed/core@1.0.1 @sewed/electron@1.0.1
pnpm add -D -E electron@45.7.0
```

```sh title="bun"
bun add -E effect@4.1.7 @sewed/core@1.0.1 @sewed/electron@1.0.1
bun add -D -E electron@45.7.0
```

### Electrobun

```sh title="npm"
npm install -E effect@4.1.7 @sewed/core@1.0.1 @sewed/electrobun@1.0.1
npm install -D -E electrobun@2.0.8
```

```sh title="pnpm"
pnpm add -E effect@4.1.7 @sewed/core@1.0.1 @sewed/electrobun@1.0.1
pnpm add -D -E electrobun@2.0.8
```

```sh title="bun"
bun add -E effect@4.1.7 @sewed/core@1.0.1 @sewed/electrobun@1.0.1
bun add -D -E electrobun@2.0.8
```

Import window and worker operations from `@sewed/core/desktop`. Import `run` from the host package. The [desktop hosts guide](desktop-hosts.md) shows both entry points for the same program.

## Troubleshooting

- **`ETARGET` or `E404`**. Check `npm config get registry` and verify that the registry has the requested version of each Sewed package.
- **Directory is not empty**. Choose a new name or move the files you want to keep. The CLI leaves an existing project alone.
- **Window stays blank**. Check the Vite terminal for a build error, then verify the renderer path in [Vite development](development.md).
