import { Schema } from "effect";
import { Rpc, RpcGroup } from "effect/rpc";
import { define as capabilityDefine } from "./Capability.ts";
import { SewedError } from "./SewedError.ts";

const seg = (value: string) => encodeURIComponent(value);

const Segment = Schema.String.check(Schema.isPattern(/^[A-Za-z0-9](?:[A-Za-z0-9._-]{0,99})$/));
const Host = Schema.String.check(
  Schema.isPattern(/^[A-Za-z0-9](?:[A-Za-z0-9.-]*[A-Za-z0-9])?(?::\d{1,5})?$/),
);
const HttpsUrl = Schema.String.check(Schema.isPattern(/^https:\/\/[^\s/]+/));
const Channel = Schema.String.check(Schema.isPattern(/^[A-Za-z0-9][A-Za-z0-9._-]{0,31}$/));

export const Status = Schema.Literals([
  "unsupported",
  "idle",
  "checking",
  "available",
  "downloading",
  "downloaded",
  "up-to-date",
  "installing",
  "error",
]);
export type Status = typeof Status.Type;

export const State = Schema.Struct({
  status: Status,
  currentVersion: Schema.String,
  availableVersion: Schema.optionalKey(Schema.String),
  releaseNotes: Schema.optionalKey(Schema.String),
  percent: Schema.optionalKey(Schema.Finite),
  checkedAt: Schema.optionalKey(Schema.Finite),
  error: Schema.optionalKey(Schema.String),
  reason: Schema.optionalKey(Schema.String),
});
export type State = typeof State.Type;

/** GitHub Releases feed shared by Electron (`electron-updater` / Squirrel) and Electrobun (`bsdiff`). */
export const GithubFeed = Schema.Struct({
  provider: Schema.Literal("github"),
  owner: Segment,
  repo: Segment,
  host: Schema.optionalKey(Host),
  channel: Schema.optionalKey(Channel),
  prerelease: Schema.optionalKey(Schema.Boolean),
});
export type GithubFeed = typeof GithubFeed.Type;

/** Generic HTTPS release bucket serving `latest*.yml` (Electron) and/or `update.json` (Electrobun). */
export const GenericFeed = Schema.Struct({
  provider: Schema.Literal("generic"),
  url: HttpsUrl,
  headers: Schema.optionalKey(Schema.Record(Schema.String, Schema.String)),
  channel: Schema.optionalKey(Channel),
});
export type GenericFeed = typeof GenericFeed.Type;

/** Uses the host's packaged update metadata (`app-update.yml` on Electron, `version.json` on Electrobun). */
export const HostFeed = Schema.Struct({
  provider: Schema.Literal("host"),
  channel: Schema.optionalKey(Channel),
});
export type HostFeed = typeof HostFeed.Type;

export const Feed = Schema.Union([GithubFeed, GenericFeed, HostFeed]);
export type Feed = typeof Feed.Type;

export interface Options {
  /** Where updates come from. Defaults to `{ provider: "host" }` using packaged metadata. */
  readonly feed?: Feed;
  /** Disable update checks for this instance (e.g. from an app-specific flag or env var). */
  readonly enabled?: boolean;
  /** Human-readable reason shown when `enabled` is `false`. */
  readonly disabledReason?: string;
  /** Override the current version reported in updater states (defaults to the running app version). */
  readonly currentVersion?: string;
  /** Automatically download updates once discovered (default `true`). */
  readonly autoDownload?: boolean;
  /** Automatically apply downloaded updates on quit when supported by the host (default `true`). */
  readonly autoInstallOnAppQuit?: boolean;
  /** Delay before the first background check, or `null` to disable (default `15000` ms). */
  readonly initialCheckDelayMs?: number | null;
  /** Interval between background checks, or `null` to disable (default `14400000` ms / 4 hours). */
  readonly checkIntervalMs?: number | null;
  /** Runs immediately before the host quits and installs an update (e.g. release single-instance lock / tray hide guard). */
  readonly onBeforeInstall?: () => void;
}

export const protocol = RpcGroup.make(
  Rpc.make("state", { success: State, stream: true, error: SewedError }),
  Rpc.make("current", { success: State, error: SewedError }),
  Rpc.make("check", { success: State, error: SewedError }),
  Rpc.make("download", { success: State, error: SewedError }),
  Rpc.make("install", { success: Schema.Boolean, error: SewedError }),
);

/**
 * Portable desktop auto-updater capability: `Updater.make` acquires an updater handle on either
 * Electron or Electrobun, `Updater.native(handle)` serves it as a Sewed capability, and
 * `Testing.desktop()` supplies a deterministic in-memory updater for tests.
 */
export const capability = capabilityDefine("updater", protocol);

const decodeGithubFeed = Schema.decodeUnknownSync(GithubFeed);

/** Base download URL on GitHub Releases shared by Electrobun's `release.baseUrl` and generic feeds. */
export const githubReleaseBaseUrl = (feed: GithubFeed): string => {
  const valid = decodeGithubFeed(feed);
  const host = valid.host ?? "github.com";
  return `https://${host}/${encodeURIComponent(valid.owner)}/${encodeURIComponent(valid.repo)}/releases/latest/download`;
};

/** Electron Squirrel / `update.electronjs.org` feed URL for a GitHub repository. */
export const electronUpdateFeedUrl = (
  feed: GithubFeed,
  platform: string,
  arch: string,
  version: string,
): string => {
  const valid = decodeGithubFeed(feed);

  return `https://${valid.host ?? "update.electronjs.org"}/${seg(valid.owner)}/${seg(valid.repo)}/${seg(`${platform}-${arch}`)}/${seg(version)}`;
};
