# @sewed/create

Create an app with a React window, a worker and Vite.

Use Node.js 24 or later and npm, pnpm 11 or Bun. Download the [1.0.1 release archives](https://github.com/lucasacoutinho/sewed/releases/tag/v1.0.1) into `sewed-packages` with the GitHub CLI or save them there manually.

```sh
gh release download v1.0.1 -R lucasacoutinho/sewed -p '*.tgz' -D sewed-packages
```

Choose one set of commands to create an Electron app. For Electrobun, install Bun and add `--runtime electrobun` after `my-app` on the first line.

### npm

```sh
npx --yes ./sewed-packages/sewed-create-1.0.1.tgz my-app --local-packages ./sewed-packages
cd my-app
npm install
npm run dev
```

### pnpm

```sh
pnpm dlx "$PWD/sewed-packages/sewed-create-1.0.1.tgz" my-app --local-packages ./sewed-packages
cd my-app
pnpm install
pnpm run dev
```

### Bun

```sh
bunx --package "$PWD/sewed-packages/sewed-create-1.0.1.tgz" create-sewed my-app --local-packages ./sewed-packages
cd my-app
bun install
bun run dev
```

Keep `sewed-packages` in place for reinstalls. Follow the [installation guide](https://lucasacoutinho.github.io/sewed/installation/) for v1. Choose the [Electron walkthrough](https://lucasacoutinho.github.io/sewed/getting-started/) or the [Electrobun walkthrough](https://lucasacoutinho.github.io/sewed/electrobun/).

## From a local checkout

Run these commands at the root of the Sewed repository. The default starter uses Electron. Add `--runtime electrobun` to the `npx` command for Electrobun.

```sh
pnpm install
pnpm release:pack
npx ./packages/create ../my-app --local-packages .artifacts
pnpm --dir ../my-app install
pnpm --dir ../my-app dev
```

Choose a new or empty directory for your app. Its directory name becomes the package name. Use `--name @acme/desktop` to choose another.

`--local-packages <directory>` selects the matching `@sewed/core`, `@sewed/react` and `@sewed/vite` archives produced by `pnpm release:pack`. Electrobun also needs Bun and the `@sewed/electrobun` archive. The CLI checks every required file before placing the project. Keep the archives in place for later installs because the generated paths are absolute.

Without `--local-packages`, the generated project requires matching versions of the Sewed packages on npm.

The root test script checks argument handling, destination protection and failed placement. `pnpm -C packages/create check` checks both TypeScript projects in the template against the workspace packages. `pnpm check:consumer` packs the CLI and libraries, invokes `--local-packages`, then installs, typechecks and builds a fresh application.
