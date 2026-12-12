# Installation

Choose **Electron** for a Chromium window or **Electrobun** for a Bun process and a native webview. Both starters open a React window and stream a counter from a worker.

Already have a project? [Add Sewed to an existing app](#add-sewed-to-an-existing-app).

## Before you start

- Install Node.js 24 or later. The starter uses Node even when you choose Bun as your package manager.
- Use npm, pnpm 11 or Bun. Install Bun for the Electrobun host regardless of your package manager.
- Pick an empty project directory. Run the commands in a POSIX shell such as Bash or zsh.

## Start with the GitHub release

Sewed 1.0.1 ships as [nine release archives](https://github.com/lucasacoutinho/sewed/releases/tag/v1.0.1). Download them into a folder called `sewed-packages`. If you have the GitHub CLI, one command downloads them all.

```sh wrap
gh release download v1.0.1 -R lucasacoutinho/sewed -p '*.tgz' -D sewed-packages
```

Keep this folder in place. The generated project records the absolute path to each archive. For a shared project, use [release URLs](#add-sewed-to-an-existing-app) so teammates can install the same versions.

## Start an Electron project

Run this in the directory that contains `sewed-packages`. The starter creates `my-app`.

```sh title="npm"
npx --yes ./sewed-packages/sewed-create-1.0.1.tgz my-app --local-packages ./sewed-packages
cd my-app
npm install
npm run dev
```

```sh title="pnpm"
pnpm dlx "$PWD/sewed-packages/sewed-create-1.0.1.tgz" my-app --local-packages ./sewed-packages
cd my-app
pnpm install
pnpm run dev
```

```sh title="bun"
bunx --package "$PWD/sewed-packages/sewed-create-1.0.1.tgz" create-sewed my-app --local-packages ./sewed-packages
cd my-app
bun install
bun run dev
```

When the window opens, look for **Worker ticks**. [Connect the worker to the window](getting-started.md) to see how each tick reaches React.

## Start an Electrobun project

The `--runtime electrobun` flag selects the Bun entry point and writes `electrobun.config.ts`.

```sh title="npm"
npx --yes ./sewed-packages/sewed-create-1.0.1.tgz my-bun-app --runtime electrobun --local-packages ./sewed-packages
cd my-bun-app
npm install
npm run dev
```

```sh title="pnpm"
pnpm dlx "$PWD/sewed-packages/sewed-create-1.0.1.tgz" my-bun-app --runtime electrobun --local-packages ./sewed-packages
cd my-bun-app
pnpm install
pnpm run dev
```

```sh title="bun"
bunx --package "$PWD/sewed-packages/sewed-create-1.0.1.tgz" create-sewed my-bun-app --runtime electrobun --local-packages ./sewed-packages
cd my-bun-app
bun install
bun run dev
```

Open [the Electrobun walkthrough](electrobun.md) to change the clock and build a native bundle.

## Add Sewed to an existing app

Install the core, one host and the matching Effect version. These commands fetch Sewed directly from the public GitHub release. They work without a local archive directory.

### Electron

```sh title="npm"
npm install -E effect@4.1.7 https://github.com/lucasacoutinho/sewed/releases/download/v1.0.1/sewed-core-1.0.1.tgz https://github.com/lucasacoutinho/sewed/releases/download/v1.0.1/sewed-electron-1.0.1.tgz
npm install -D -E electron@45.5.0
```

```sh title="pnpm"
pnpm add -E effect@4.1.7 https://github.com/lucasacoutinho/sewed/releases/download/v1.0.1/sewed-core-1.0.1.tgz https://github.com/lucasacoutinho/sewed/releases/download/v1.0.1/sewed-electron-1.0.1.tgz
pnpm add -D -E electron@45.5.0
```

```sh title="bun"
bun add -E effect@4.1.7 https://github.com/lucasacoutinho/sewed/releases/download/v1.0.1/sewed-core-1.0.1.tgz https://github.com/lucasacoutinho/sewed/releases/download/v1.0.1/sewed-electron-1.0.1.tgz
bun add -D -E electron@45.5.0
```

### Electrobun

```sh title="npm"
npm install -E effect@4.1.7 https://github.com/lucasacoutinho/sewed/releases/download/v1.0.1/sewed-core-1.0.1.tgz https://github.com/lucasacoutinho/sewed/releases/download/v1.0.1/sewed-electrobun-1.0.1.tgz
npm install -D -E electrobun@2.0.8
```

```sh title="pnpm"
pnpm add -E effect@4.1.7 https://github.com/lucasacoutinho/sewed/releases/download/v1.0.1/sewed-core-1.0.1.tgz https://github.com/lucasacoutinho/sewed/releases/download/v1.0.1/sewed-electrobun-1.0.1.tgz
pnpm add -D -E electrobun@2.0.8
```

```sh title="bun"
bun add -E effect@4.1.7 https://github.com/lucasacoutinho/sewed/releases/download/v1.0.1/sewed-core-1.0.1.tgz https://github.com/lucasacoutinho/sewed/releases/download/v1.0.1/sewed-electrobun-1.0.1.tgz
bun add -D -E electrobun@2.0.8
```

Import window and worker operations from `@sewed/core/desktop`. Import `run` from the host package. The [desktop hosts guide](desktop-hosts.md) shows both entry points for the same program.

## Use the npm registry

Check that your registry offers the same version of `@sewed/create`, `@sewed/core`, `@sewed/vite`, `@sewed/react` and your host before switching to package names. If it only lists prototype releases or returns `ETARGET`, use the [GitHub release](#start-with-the-github-release).

## Troubleshooting

- **Archive not found**. From the parent directory, check that `sewed-packages/sewed-create-1.0.1.tgz` exists. Keep `"$PWD"` in the pnpm and Bun commands. Both tools can unpack the CLI in a temporary directory.
- **Directory is not empty**. Choose a new name or move the files you want to keep. The CLI leaves an existing project alone.
- **Window stays blank**. Check the Vite terminal for a build error, then verify the renderer path in [Vite development](development.md).
