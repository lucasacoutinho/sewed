# Install Sewed

For a new app, choose [Electron](#start-an-electron-project) or [Electrobun](#start-an-electrobun-project). Both starters include a React window, a clock worker and Vite. Use Node 24 or later, pnpm 11 and a new or empty directory. Electrobun also needs Bun. For an app you already have, [install the host packages directly](#add-sewed-to-an-existing-app).

## Start with the GitHub release

Download the nine `.tgz` archives from [v1.0.1](https://github.com/lucasacoutinho/sewed/releases/tag/v1.0.1) into `sewed-packages`. If you use the GitHub CLI, run this command in the directory where you want to create the project.

```sh wrap
gh release download v1.0.1 --repo lucasacoutinho/sewed --pattern '*.tgz' --dir sewed-packages
```

Keep the archives in place. The starter writes absolute `file:` paths to `package.json`. For a project you plan to share, use the [release URLs](#add-sewed-to-an-existing-app) for each Sewed dependency.

## Start an Electron project

[Download the archives](#start-with-the-github-release) first. Run these commands next to the `sewed-packages` directory.

```sh wrap
npx --yes ./sewed-packages/sewed-create-1.0.1.tgz my-app --local-packages ./sewed-packages
cd my-app
pnpm install
pnpm typecheck
pnpm dev
```

The [Electron walkthrough](getting-started.md) shows how to connect the worker to the window.

## Start an Electrobun project

[Download the archives](#start-with-the-github-release) first. Run these commands next to the `sewed-packages` directory.

```sh wrap
npx --yes ./sewed-packages/sewed-create-1.0.1.tgz my-bun-app --runtime electrobun --local-packages ./sewed-packages
cd my-bun-app
pnpm install
pnpm typecheck
pnpm dev
```

Follow the [Electrobun walkthrough](electrobun.md) to change the clock and build a native bundle.

## Add Sewed to an existing app

npm can install Sewed straight from GitHub. Install one host with `@sewed/core` and its exact Effect peer. Import shared APIs from `@sewed/core/desktop` and the host runner from the package you chose.

### Electron

```sh wrap
npm install --save-exact effect@4.1.7 https://github.com/lucasacoutinho/sewed/releases/download/v1.0.1/sewed-core-1.0.1.tgz https://github.com/lucasacoutinho/sewed/releases/download/v1.0.1/sewed-electron-1.0.1.tgz
npm install --save-dev --save-exact electron@45.5.0
```

### Electrobun

```sh wrap
npm install --save-exact effect@4.1.7 https://github.com/lucasacoutinho/sewed/releases/download/v1.0.1/sewed-core-1.0.1.tgz https://github.com/lucasacoutinho/sewed/releases/download/v1.0.1/sewed-electrobun-1.0.1.tgz
npm install --save-dev electrobun@^2.0.8
```

See [desktop hosts](desktop-hosts.md) for the same window program running on both hosts.

## Use the npm registry

Sewed 1.0.1 is available on GitHub. If your registry only lists prototype versions, use the commands above. Check with `npm view @sewed/create@1.0.1 version` before using the shorter commands below. All Sewed dependencies in your project must come from the same release.

```sh wrap
# Electron
npm create @sewed@1.0.1 my-app

# Electrobun
npm create @sewed@1.0.1 my-bun-app -- --runtime electrobun
```

The first `--` passes the runtime choice through npm to the starter.
