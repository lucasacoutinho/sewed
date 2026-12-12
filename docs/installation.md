# Install Sewed 1.0

Start a new desktop app with `@sewed/create`, or add `@sewed/core` and a host package to an existing project. Use Node 24 or later and pnpm 11 for the starter. Electrobun also needs Bun.

## Start with the GitHub release

Download the nine `.tgz` files from [v1.0.0](https://github.com/lucasacoutinho/sewed/releases/tag/v1.0.0) into a folder named `sewed-packages`. You can use the GitHub CLI from the directory where you want to create the app.

```sh
gh release download v1.0.0 --repo lucasacoutinho/sewed --pattern '*.tgz' --dir sewed-packages
```

Run the packaged CLI with npm. The default starter uses Electron.

```sh
npm exec --yes --package=./sewed-packages/sewed-create-1.0.0.tgz -- create-sewed my-app --local-packages ./sewed-packages
pnpm --dir my-app install
pnpm --dir my-app typecheck
pnpm --dir my-app dev
```

Choose a new or empty destination. The generated manifest uses absolute `file:` paths. Keep the archives in place for reinstalls. If you move the project to a different machine, regenerate these paths or switch to matching registry versions.

## Start an Electrobun project

The original v1.0.0 CLI archive generates an Electrobun app that expects an Electron theme service and uses the wrong Vite entry directory. Use the corrected scaffolder from the release branch with the same v1.0.0 runtime archives. From the directory containing `sewed-packages`, run

```sh
git clone --depth 1 --branch release/1.0.0 https://github.com/lucasacoutinho/sewed.git sewed-source
node sewed-source/packages/create/bin/create-sewed.mjs my-bun-app --runtime electrobun --local-packages ./sewed-packages
pnpm --dir my-bun-app install
pnpm --dir my-bun-app typecheck
pnpm --dir my-bun-app build
pnpm --dir my-bun-app dev
```

This starter shares the worker clock and window controls with the renderer. The [desktop hosts guide](desktop-hosts.md) describes which APIs work on both hosts.

## Use the npm registry

Check the exact version first. An unversioned command can select an older prototype while a release is reaching the registry.

```sh
npm view @sewed/create@1.0.0 version
```

If npm returns `1.0.0` and the matching packages are available, create the project with registry dependencies.

```sh
npx @sewed/create@1.0.0 my-app
pnpm --dir my-app install
pnpm --dir my-app dev
```

If npm returns `E404` or `ETARGET`, use the release archives above. The starter pins `@sewed/core`, `@sewed/react` and `@sewed/vite` to the CLI version. The Electrobun starter also pins `@sewed/electrobun`.

## Add Sewed to an existing app

Use the same version for all Sewed packages and install the exact Effect peer. The following commands assume you downloaded the archives inside the project. Choose one host.

```sh
# Electron
npm install --save-exact effect@4.1.6 ./sewed-packages/sewed-core-1.0.0.tgz ./sewed-packages/sewed-electron-1.0.0.tgz
npm install --save-dev --save-exact electron@45.5.0
```

```sh
# Electrobun
npm install --save-exact effect@4.1.6 ./sewed-packages/sewed-core-1.0.0.tgz ./sewed-packages/sewed-electrobun-1.0.0.tgz
npm install --save-dev electrobun@^2.0.8
```

With matching registry versions, replace each archive path with its scoped package name, such as `@sewed/core@1.0.0`. Import portable APIs from `@sewed/core/desktop` and the host runner from `@sewed/electron` or `@sewed/electrobun`.

Continue with the [application walkthrough](getting-started.md) to connect a worker, window and React renderer.
