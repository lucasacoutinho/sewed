# Install Sewed

Choose [Electron](#start-an-electron-project) or [Electrobun](#start-an-electrobun-project). Both starters include a React window, a clock worker and Vite. Use Node 24 or later, pnpm 11 and a new or empty directory. Electrobun also needs Bun.

If your registry lacks Sewed 1.0.1, [start with the GitHub release](#start-with-the-github-release).

## Start an Electron project

```sh
npm create @sewed@1.0.1 my-app
cd my-app
pnpm install
pnpm typecheck
pnpm dev
```

The [Electron walkthrough](getting-started.md) shows how to connect the worker to the window.

## Start an Electrobun project

```sh wrap
npm create @sewed@1.0.1 my-bun-app -- --runtime electrobun
cd my-bun-app
pnpm install
pnpm typecheck
pnpm dev
```

The first `--` passes the runtime choice through npm to the starter. Follow the [Electrobun walkthrough](electrobun.md) to change the clock and build a native bundle.

## Use the npm registry

`npm create @sewed` runs `@sewed/create`. The commands above pin the CLI to 1.0.1 so another version cannot change your template. If npm reports `E404` or `ETARGET`, use the [GitHub release](#start-with-the-github-release). Avoid mixing the prototype packages with v1.

## Add Sewed to an existing app

Install one host with `@sewed/core` and its exact Effect peer. Import shared APIs from `@sewed/core/desktop` and the host runner from the package you chose.

### Electron

```sh wrap
npm install --save-exact effect@4.1.7 @sewed/core@1.0.1 @sewed/electron@1.0.1
npm install --save-dev --save-exact electron@45.5.0
```

### Electrobun

```sh wrap
npm install --save-exact effect@4.1.7 @sewed/core@1.0.1 @sewed/electrobun@1.0.1
npm install --save-dev electrobun@^2.0.8
```

See [desktop hosts](desktop-hosts.md) for the same window program running on both hosts.

## Start with the GitHub release

Download the nine `.tgz` archives from [v1.0.1](https://github.com/lucasacoutinho/sewed/releases/tag/v1.0.1) into `sewed-packages`. If you use the GitHub CLI, run this command in the directory where you want to create the project.

```sh wrap
gh release download v1.0.1 --repo lucasacoutinho/sewed --pattern '*.tgz' --dir sewed-packages
```

Choose one command. The first creates an Electron app and the second creates an Electrobun app.

```sh wrap
npx --yes ./sewed-packages/sewed-create-1.0.1.tgz my-app --local-packages ./sewed-packages
```

```sh wrap
npx --yes ./sewed-packages/sewed-create-1.0.1.tgz my-bun-app --runtime electrobun --local-packages ./sewed-packages
```

Run `pnpm install` and `pnpm dev` inside the generated project. Keep the archives in place for reinstalls because the generated `package.json` uses absolute `file:` paths.
