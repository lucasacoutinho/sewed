import type { Session } from "electron";
import { Effect, Schema } from "effect";
import type { Scope, Stream } from "effect";
import { Partition, decodePartition, partitionKey } from "../SessionPartition.ts";
import { Session as DecidablesSession } from "../Decidables.ts";
import type { Owner, Requests } from "../Decision.ts";
import type { Change, UsbClass } from "../Device.ts";
import type { Resume, Handle as DownloadHandle } from "../Download.ts";
import type { Options, Info, Event } from "../Extension.ts";
import { ResolveHostOptions } from "../Net.ts";
import type { ResolvedHost, Emulation, SSLConfig } from "../Net.ts";
import type { Config } from "../Proxy.ts";
import { MainContext } from "../RuntimeContext.ts";
import { SewedError } from "../SewedError.ts";
import { ClearOptions } from "../SessionStorage.ts";
import type {
  ClearData,
  SharedDictionaryUsage,
  SharedDictionaryKey,
  SharedDictionary,
  Preconnect,
  DictionaryEvent,
  PreloadScript,
  RegisteredPreloadScript,
} from "../SessionStorage.ts";
import { documentKey, originOf, compile } from "../UrlRule.ts";
import type { Filter, Event as WebRequestDataEvent } from "../WebRequest.ts";
import { make as cookiesMake } from "./Cookies.ts";
import type { Handle as CookiesHandle } from "./Cookies.ts";
import { make as registryMake, hook, decide as registryDecide } from "./DecisionRegistry.ts";
import type { Resolver } from "./DecisionRegistry.ts";
import { hooks as deviceSelectionHooks } from "./DeviceSelection.ts";
import { install } from "./DisplayMedia.ts";
import { loadExtension as extensionsLoadExtension } from "./Extensions.ts";
import { run as nativeAnswerRun } from "./NativeAnswer.ts";
import { originOrNull } from "./Origin.ts";
import { decoded } from "./ProtocolError.ts";
import { remember } from "./SeenCertificates.ts";
import { serviceWorkers as serviceWorkersServiceWorkers } from "./ServiceWorkers.ts";
import type { ServiceWorkers } from "./ServiceWorkers.ts";
import {
  clearData as sessionDataClearData,
  setCodeCachePath as sessionDataSetCodeCachePath,
  sharedDictionaryUsage as sessionDataSharedDictionaryUsage,
  sharedDictionaries as sessionDataSharedDictionaries,
  clearSharedDictionaries as sessionDataClearSharedDictionaries,
  allowNtlmCredentialsForDomains as sessionDataAllowNtlmCredentialsForDomains,
  preconnect as sessionDataPreconnect,
  spellCheckerDictionaries as sessionDataSpellCheckerDictionaries,
  setSpellCheckerDictionaryDownloadUrl as sessionDataSetSpellCheckerDictionaryDownloadUrl,
  extensions as sessionDataExtensions,
  extensionEvents as sessionDataExtensionEvents,
  registerPreloadScript as sessionDataRegisterPreloadScript,
  preloadScripts as sessionDataPreloadScripts,
  isProtocolHandled as sessionDataIsProtocolHandled,
} from "./SessionData.ts";
import {
  deviceChanges as sessionDevicesDeviceChanges,
  setUsbProtectedClasses as sessionDevicesSetUsbProtectedClasses,
} from "./SessionDevices.ts";
import { resumeDownload as sessionDownloadsResumeDownload } from "./SessionDownloads.ts";
import { register, resolve, sessionHandle } from "./SessionRegistry.ts";
import type { SessionIdentity } from "./SessionRegistry.ts";
import {
  flushStorage as sessionSettingsFlushStorage,
  storagePath as sessionSettingsStoragePath,
  cacheSize as sessionSettingsCacheSize,
  clearCache as sessionSettingsClearCache,
  clearAuthCache as sessionSettingsClearAuthCache,
  clearHostResolverCache as sessionSettingsClearHostResolverCache,
  clearCodeCaches as sessionSettingsClearCodeCaches,
  setProxy as sessionSettingsSetProxy,
  resolveProxy as sessionSettingsResolveProxy,
  forceReloadProxyConfig as sessionSettingsForceReloadProxyConfig,
  setNetworkEmulation as sessionSettingsSetNetworkEmulation,
  clearNetworkEmulation as sessionSettingsClearNetworkEmulation,
  setSSLConfig as sessionSettingsSetSSLConfig,
  userAgent as sessionSettingsUserAgent,
  setUserAgent as sessionSettingsSetUserAgent,
  spellChecker as sessionSettingsSpellChecker,
  setSpellChecker as sessionSettingsSetSpellChecker,
  spellCheckerWords as sessionSettingsSpellCheckerWords,
  addSpellCheckerWord as sessionSettingsAddSpellCheckerWord,
  removeSpellCheckerWord as sessionSettingsRemoveSpellCheckerWord,
  setDownloadPath as sessionSettingsSetDownloadPath,
} from "./SessionSettings.ts";
import type { SpellChecker } from "./SessionSettings.ts";
import { observe, intercept as webRequestIntercept } from "./WebRequest.ts";

export { Partition, decodePartition, partitionKey, resolve };

/**
 * A selected browser session. The identity brand prevents structural fabrication; every session
 * operation lives on this handle, matching windows and web contents.
 */
export interface Handle extends SessionIdentity {
  /** Cookie access for this session; the handle is inert until an operation runs in main. */
  readonly cookies: CookiesHandle;
  /** Clears the selected storages, for the whole session or scoped to one origin. */
  readonly clearStorage: (options: ClearOptions) => Effect.Effect<void, SewedError, MainContext>;
  /** Clears browsing data by type and origin; with no options, everything the session stores. */
  readonly clearData: (options?: ClearData) => Effect.Effect<void, SewedError, MainContext>;
  /** Writes DOM storage that is still in memory to disk. */
  readonly flushStorage: Effect.Effect<void, SewedError, MainContext>;
  /** The directory the session persists to, or `null` for an in-memory session. */
  readonly storagePath: Effect.Effect<string | null, SewedError, MainContext>;
  /** Current HTTP cache size in bytes. */
  readonly cacheSize: Effect.Effect<number, SewedError, MainContext>;
  /** Clears the session's HTTP cache. */
  readonly clearCache: Effect.Effect<void, SewedError, MainContext>;
  /** Forgets the HTTP credentials the session cached, so the next challenge asks again. */
  readonly clearAuthCache: Effect.Effect<void, SewedError, MainContext>;
  /** Forgets the session's cached host resolutions. */
  readonly clearHostResolverCache: Effect.Effect<void, SewedError, MainContext>;
  /** Clears the generated code cache for the named URLs, or for every resource when omitted. */
  readonly clearCodeCaches: (
    urls?: ReadonlyArray<string>,
  ) => Effect.Effect<void, SewedError, MainContext>;
  /** Sets the directory V8's generated code cache is kept in; it must be absolute. */
  readonly setCodeCachePath: (directory: string) => Effect.Effect<void, SewedError, MainContext>;
  /** How much each isolation key's shared compression dictionaries occupy. */
  readonly sharedDictionaryUsage: Effect.Effect<
    ReadonlyArray<SharedDictionaryUsage>,
    SewedError,
    MainContext
  >;
  /** The shared compression dictionaries stored under one isolation key. */
  readonly sharedDictionaries: (
    key: SharedDictionaryKey,
  ) => Effect.Effect<ReadonlyArray<SharedDictionary>, SewedError, MainContext>;
  /** Clears shared compression dictionaries: one isolation key's, or all without a key. */
  readonly clearSharedDictionaries: (
    key?: SharedDictionaryKey,
  ) => Effect.Effect<void, SewedError, MainContext>;
  /** Closes every open connection in the session, for example after its proxy changes. */
  readonly closeAllConnections: Effect.Effect<void, SewedError, MainContext>;
  /** Resolves a host with the session's resolver; `cacheUsage: "disallowed"` skips cached answers. */
  readonly resolveHost: (
    host: string,
    options?: ResolveHostOptions,
  ) => Effect.Effect<ResolvedHost, SewedError, MainContext>;
  /** Reads one upload blob, for request deciders that take `body.blobs: "reference"`. */
  readonly blobData: (uuid: string) => Effect.Effect<Uint8Array, SewedError, MainContext>;
  /** Observes the request stages deciders never see, for the requests a filter selects. */
  readonly requests: (
    filter: Filter,
  ) => Stream.Stream<WebRequestDataEvent, SewedError, MainContext>;
  /** Sets the session's proxy configuration. */
  readonly setProxy: (config: Config) => Effect.Effect<void, SewedError, MainContext>;
  /** Resolves the proxy string Chromium uses for a URL. */
  readonly resolveProxy: (url: string) => Effect.Effect<string, SewedError, MainContext>;
  /** Makes the session read its proxy configuration again, for example after a PAC file changed. */
  readonly forceReloadProxyConfig: Effect.Effect<void, SewedError, MainContext>;
  /** Emulates the given network conditions for the session until {@link Handle.clearNetworkEmulation}. */
  readonly setNetworkEmulation: (
    conditions: Emulation,
  ) => Effect.Effect<void, SewedError, MainContext>;
  /** Returns the session to the real network. */
  readonly clearNetworkEmulation: Effect.Effect<void, SewedError, MainContext>;
  /** Sets the TLS configuration for the session's new connections. */
  readonly setSSLConfig: (config: SSLConfig) => Effect.Effect<void, SewedError, MainContext>;
  /** Names servers integrated authentication (NTLM, Negotiate) may send credentials to. */
  readonly allowNtlmCredentialsForDomains: (
    domains: ReadonlyArray<string>,
  ) => Effect.Effect<void, SewedError, MainContext>;
  /** Opens connections to an origin ahead of the requests that will use them. */
  readonly preconnect: (options: Preconnect) => Effect.Effect<void, SewedError, MainContext>;
  /** Reads the session's user agent string. */
  readonly userAgent: Effect.Effect<string, SewedError, MainContext>;
  /** Sets the session's user agent string and optional Accept-Language header. */
  readonly setUserAgent: (
    value: string,
    acceptLanguages?: string,
  ) => Effect.Effect<void, SewedError, MainContext>;
  /** Reads the session's spell checker state and languages. */
  readonly spellChecker: Effect.Effect<SpellChecker, SewedError, MainContext>;
  /** Updates whether the spell checker is enabled and its active languages. */
  readonly setSpellChecker: (settings: {
    readonly enabled?: boolean;
    readonly languages?: ReadonlyArray<string>;
  }) => Effect.Effect<void, SewedError, MainContext>;
  /** The words in the session's custom spell checker dictionary. */
  readonly spellCheckerWords: Effect.Effect<ReadonlyArray<string>, SewedError, MainContext>;
  /** Adds a word to the session's custom spell checker dictionary. */
  readonly addSpellCheckerWord: (word: string) => Effect.Effect<void, SewedError, MainContext>;
  /** Removes a word from the session's custom spell checker dictionary. */
  readonly removeSpellCheckerWord: (word: string) => Effect.Effect<void, SewedError, MainContext>;
  /** Spell checker dictionary files being fetched and becoming usable. */
  readonly spellCheckerDictionaries: Stream.Stream<DictionaryEvent, SewedError, MainContext>;
  /** Sets where spell checker dictionaries are downloaded from; URL must end in a slash. */
  readonly setSpellCheckerDictionaryDownloadUrl: (
    url: string,
  ) => Effect.Effect<void, SewedError, MainContext>;
  /** Sets the default directory for downloads in this session; must be absolute. */
  readonly setDownloadPath: (directory: string) => Effect.Effect<void, SewedError, MainContext>;
  /** Continues a download interrupted in an earlier run. */
  readonly resumeDownload: (
    options: Resume,
  ) => Effect.Effect<DownloadHandle, SewedError, MainContext>;
  /** Loads an unpacked extension for the scope's lifetime in a persistent session. */
  readonly loadExtension: (
    directory: string,
    options?: Options,
  ) => Effect.Effect<Info, SewedError, MainContext | Scope.Scope>;
  /** The extensions loaded in the session. */
  readonly extensions: Effect.Effect<ReadonlyArray<Info>, SewedError, MainContext>;
  /** Extensions being loaded, becoming ready, and being unloaded. */
  readonly extensionEvents: Stream.Stream<Event, SewedError, MainContext>;
  /** Registers a preload script for the scope's lifetime and answers its id. */
  readonly registerPreloadScript: (
    script: PreloadScript,
  ) => Effect.Effect<string, SewedError, MainContext | Scope.Scope>;
  /** The preload scripts registered on the session, Sewed's own bridge included. */
  readonly preloadScripts: Effect.Effect<
    ReadonlyArray<RegisteredPreloadScript>,
    SewedError,
    MainContext
  >;
  /** Service worker queries, lifecycle controls, and events for this session. */
  readonly serviceWorkers: ServiceWorkers;
  /** HID, USB, and serial device changes observed on this session. */
  readonly deviceChanges: Stream.Stream<Change, SewedError, MainContext>;
  /** Sets which USB classes pages cannot reach; `null` restores Chromium's defaults. */
  readonly setUsbProtectedClasses: (
    classes: ReadonlyArray<UsbClass> | null,
  ) => Effect.Effect<void, SewedError, MainContext>;
  /** Whether the session has a handler for a scheme, its own or one registered by the app. */
  readonly isProtocolHandled: (scheme: string) => Effect.Effect<boolean, SewedError, MainContext>;
  /**
   * Installs a decider for one of `Decidables.Session`'s decidables against this session's own
   * registry, for the caller's scope. Any number of deciders may be installed, and the decidable's
   * own composition decides among them. Sessions have application lifetime and no closed state of
   * their own, so nothing here ever refuses installation the way a window or web contents can once
   * closed.
   *
   * The three request stages are not among them: they name `owner: "requests"`, so this refuses
   * them at compile time and {@link Handle.intercept} is where they install.
   */
  readonly decide: Owner<"session">["decide"];
  /**
   * Installs a decider for one of the three request stages (`Decidables.Session.Request`,
   * `.RequestHeaders`, `.ResponseHeaders`) on the requests one filter selects, for the caller's
   * scope. Any number of deciders may be installed on any of them independently.
   */
  readonly intercept: Requests["intercept"];
}

const handles = new WeakMap<Session, Handle>();

const decodeClearOptions = Schema.decodeUnknownSync(ClearOptions);
const decodeHost = Schema.decodeUnknownSync(Schema.String.check(Schema.isMinLength(1)));
const decodeResolveHostOptions = Schema.decodeUnknownSync(ResolveHostOptions);
const decodeBlobId = Schema.decodeUnknownSync(Schema.String.check(Schema.isMinLength(1)));

/**
 * Device access follows the same permission decidable as browser permissions: `deviceType` becomes
 * `name`, the requesting origin becomes `origin` (or `null` if it is opaque), and `document` is
 * `null` — a device check identifies no requesting document at all, and the event says so rather
 * than reusing `origin`'s own value under the `document` key, which would make an origin
 * indistinguishable from a document key to a decider (see `Decidables.Session.Permission`'s own
 * doc). Wrapped in `try`/`catch` the same way `allowed` is: a native security handler is the one
 * place a catch around code that should not throw is justified, and the asymmetry of leaving it off
 * here, now that this calls `resolveSync` instead of the pure lookup it used to be, is exactly the
 * kind of gap that stops being unreachable later.
 */
const deviceAllowed = (
  registry: Resolver<"session">,
  details: Electron.DevicePermissionHandlerHandlerDetails,
): boolean => {
  try {
    const origin = URL.parse(details.origin);
    return (
      origin !== null &&
      registry.resolveSync(DecidablesSession.Permission, {
        name: details.deviceType,
        origin: originOrNull(origin),
        document: null,
        mediaTypes: [],
      }) === "allow"
    );
  } catch {
    return false;
  }
};

/**
 * The details shape either permission handler hands `allowed`: the check handler's own
 * `PermissionCheckHandlerHandlerDetails`, whose `mediaType` is singular, or the request handler's
 * `PermissionRequest | FilesystemPermissionRequest | MediaAccessPermissionRequest |
 * OpenExternalPermissionRequest` union, whose media member alone carries the plural `mediaTypes`
 * array — named at each handler's own real type rather than down-typed to the check handler's,
 * which is what used to make `mediaTypes` unreachable from the request handler's own call.
 */
type PermissionDetails =
  | Electron.PermissionCheckHandlerHandlerDetails
  | Electron.PermissionRequest
  | Electron.FilesystemPermissionRequest
  | Electron.MediaAccessPermissionRequest
  | Electron.OpenExternalPermissionRequest;

/**
 * The media types one permission check or request actually asks for: the request handler's own
 * `mediaTypes` array where Electron's typing carries one, else the check handler's singular
 * `mediaType` as a one-element list where it names `audio` or `video`, else empty — for every
 * permission that is not `media` or `display-capture`, and for a check whose `mediaType` is
 * `unknown` or absent alike.
 */
const mediaTypesOf = (details: PermissionDetails): ReadonlyArray<"audio" | "video"> => {
  if ("mediaTypes" in details && details.mediaTypes !== undefined) {
    return details.mediaTypes;
  }
  if ("mediaType" in details && (details.mediaType === "audio" || details.mediaType === "video")) {
    return [details.mediaType];
  }
  return [];
};

/**
 * The hard, undecidable gates a permission check always applied — no live web contents, a subframe,
 * a cross-document check, or a mismatched requesting origin are denied outright — followed by the
 * one part that is now decided: whether the named permission is granted to the requesting origin and
 * document. This is the event builder `Decidables.Session.Permission`'s own doc refers to, not the
 * decision.
 */
const allowed = (
  registry: Resolver<"session">,
  contents: Electron.WebContents | null,
  permission: string,
  details: PermissionDetails,
  origin?: string,
): boolean => {
  if (!contents || contents.isDestroyed() || !details.isMainFrame) {
    return false;
  }
  try {
    const current = new URL(contents.getURL());
    const requesting = new URL(details.requestingUrl ?? current.href);
    if (documentKey(current) !== documentKey(requesting)) {
      return false;
    }
    if (origin !== undefined && originOf(new URL(origin)) !== originOf(current)) {
      return false;
    }
    return (
      registry.resolveSync(DecidablesSession.Permission, {
        name: permission,
        origin: originOrNull(requesting),
        document: documentKey(requesting),
        mediaTypes: mediaTypesOf(details),
      }) === "allow"
    );
  } catch {
    return false;
  }
};

export const fromNative = (session: Session): Handle => {
  const existing = handles.get(session);
  if (existing !== undefined) {
    return existing;
  }

  const certificateProc = (request: Electron.Request, callback: (result: number) => void): void => {
    remember(request.certificate);
    nativeAnswerRun({
      label: DecidablesSession.Certificate.key,
      resolution: registry.resolveAsync(DecidablesSession.Certificate, {
        hostname: request.hostname,
        certificate: {
          fingerprint: request.certificate.fingerprint,
          subjectName: request.certificate.subjectName,
          issuerName: request.certificate.issuerName,
          validStart: request.certificate.validStart,
          validExpiry: request.certificate.validExpiry,
        },
      }),
      reply: (answer) => callback(answer === "trust" ? 0 : answer === "reject" ? -2 : -3),
      // The decidable's own contract: when deciding fails, the verification is rejected. Reaching
      // this at all means the resolution itself could not settle — `resolveAsync` never fails, so a
      // decider that throws is already `Session.Certificate`'s declared `failure: "reject"` by the
      // time it gets here — and answering `-3` would hand Chromium back a certificate the decider
      // that was installed exists to distrust.
      failed: () => callback(-2),
    });
  };

  // The certificate proc, the display-media handler and the device choosers exist only while a
  // decider for them is installed, the way base's `setCertificatePolicy`/
  // `setDisplayMedia` free functions used to install them and an empty policy or a `null` decider
  // used to remove them — a main-process TLS interception point and a screen-share handler should
  // not exist in every Sewed application whether or not anyone asked for one. The permission
  // handlers and the preconnect listener stay installed unconditionally at acquisition: that timing
  // is unchanged from base and deliberate.
  const registry = registryMake({
    owner: "session",
    hooks: [
      hook(DecidablesSession.Certificate, {
        attach: () => session.setCertificateVerifyProc(certificateProc),
        detach: () => session.setCertificateVerifyProc(null),
      }),
      hook(DecidablesSession.DisplayMedia, {
        attach: () => install(session, registry),
        detach: () => session.setDisplayMediaRequestHandler(null),
      }),
      ...deviceSelectionHooks(session, (): Resolver<"session"> => registry),
    ],
  });

  /**
   * A session holds decidables of two owner kinds, so it holds two registries: a registry is built
   * for exactly one kind, and widening `owner` to a set would give up the refusal that is the whole
   * point of naming it. `registry` above decides a session's own events through `decide`; this one
   * decides its three request stages, which install through `intercept` because that door also
   * takes a filter. Each refuses the other's decidables at compile time and at runtime, and both
   * are closure-private: `intercept` reaches this one by living on the handle, not by exporting an
   * accessor to it.
   */
  const stages = registryMake({ owner: "requests" });

  session.setPermissionCheckHandler((contents, permission, origin, details) =>
    allowed(registry, contents, permission, details, origin),
  );
  session.setPermissionRequestHandler((contents, permission, callback, details) =>
    callback(allowed(registry, contents, permission, details)),
  );
  session.setDevicePermissionHandler((details) => deviceAllowed(registry, details));
  session.on("preconnect", (event, preconnectUrl) => {
    if (registry.resolveSync(DecidablesSession.Preconnect, { url: preconnectUrl }) === "deny") {
      event.preventDefault();
    }
  });

  const clearStorage: Handle["clearStorage"] = (options) =>
    Effect.andThen(
      MainContext,
      Effect.tryPromise({
        try: () => {
          const parsed = decodeClearOptions(options);
          if (parsed.kind === "origin") {
            compile({ kind: "origin", origin: parsed.origin });
          }
          return session.clearStorageData({
            ...(parsed.kind === "origin" ? { origin: parsed.origin } : null),
            storages: [...parsed.storages],
          });
        },
        catch: (cause) =>
          new SewedError({ code: "Native", message: "Could not clear session storage", cause }),
      }),
    );

  const closeAllConnections: Handle["closeAllConnections"] = Effect.andThen(
    MainContext,
    Effect.tryPromise({
      try: () => session.closeAllConnections(),
      catch: (cause) =>
        new SewedError({ code: "Native", message: "Could not close session connections", cause }),
    }),
  );

  const resolveHost: Handle["resolveHost"] = (host, options = {}) =>
    Effect.andThen(
      decoded("Invalid host resolution request", () => ({
        host: decodeHost(host),
        options: decodeResolveHostOptions(options),
      })),
      (request) =>
        Effect.andThen(
          MainContext,
          Effect.tryPromise({
            try: async () => {
              const result = await session.resolveHost(request.host, { ...request.options });
              return {
                endpoints: result.endpoints.map(({ address, family }) => ({ address, family })),
              };
            },
            catch: (cause) =>
              new SewedError({ code: "Native", message: "Could not resolve host", cause }),
          }),
        ),
    );

  const blobData: Handle["blobData"] = (uuid) =>
    Effect.andThen(
      decoded("Invalid blob id", () => decodeBlobId(uuid)),
      (id) =>
        Effect.andThen(
          MainContext,
          Effect.tryPromise({
            try: async () => new Uint8Array(await session.getBlobData(id)),
            catch: (cause) =>
              new SewedError({ code: "Native", message: "Could not read blob data", cause }),
          }),
        ),
    );

  const requests: Handle["requests"] = (filter) => observe(session, filter);

  // Sessions have application lifetime and no closed state: `isClosed` never reports true, so
  // `decide` never refuses installation the way a window's or a web contents' own does once closed.
  const decide = registryDecide(registry, { isClosed: () => false });

  const intercept: Handle["intercept"] = (decidable, filter, decider) =>
    webRequestIntercept(session, stages, decidable, filter, decider);

  const ref: SessionIdentity = { [sessionHandle]: true };
  register(ref, session);

  const handle = Object.freeze<Handle>({
    [sessionHandle]: true,
    cookies: cookiesMake(session),
    clearStorage,
    clearData: (options) => sessionDataClearData(ref, options),
    flushStorage: sessionSettingsFlushStorage(ref),
    storagePath: sessionSettingsStoragePath(ref),
    cacheSize: sessionSettingsCacheSize(ref),
    clearCache: sessionSettingsClearCache(ref),
    clearAuthCache: sessionSettingsClearAuthCache(ref),
    clearHostResolverCache: sessionSettingsClearHostResolverCache(ref),
    clearCodeCaches: (urls) => sessionSettingsClearCodeCaches(ref, urls),
    setCodeCachePath: (directory) => sessionDataSetCodeCachePath(ref, directory),
    sharedDictionaryUsage: sessionDataSharedDictionaryUsage(ref),
    sharedDictionaries: (key) => sessionDataSharedDictionaries(ref, key),
    clearSharedDictionaries: (key) => sessionDataClearSharedDictionaries(ref, key),
    closeAllConnections,
    resolveHost,
    blobData,
    requests,
    setProxy: (config) => sessionSettingsSetProxy(ref, config),
    resolveProxy: (url) => sessionSettingsResolveProxy(ref, url),
    forceReloadProxyConfig: sessionSettingsForceReloadProxyConfig(ref),
    setNetworkEmulation: (conditions) => sessionSettingsSetNetworkEmulation(ref, conditions),
    clearNetworkEmulation: sessionSettingsClearNetworkEmulation(ref),
    setSSLConfig: (config) => sessionSettingsSetSSLConfig(ref, config),
    allowNtlmCredentialsForDomains: (domains) =>
      sessionDataAllowNtlmCredentialsForDomains(ref, domains),
    preconnect: (options) => sessionDataPreconnect(ref, options),
    userAgent: sessionSettingsUserAgent(ref),
    setUserAgent: (value, acceptLanguages) =>
      sessionSettingsSetUserAgent(ref, value, acceptLanguages),
    spellChecker: sessionSettingsSpellChecker(ref),
    setSpellChecker: (settings) => sessionSettingsSetSpellChecker(ref, settings),
    spellCheckerWords: sessionSettingsSpellCheckerWords(ref),
    addSpellCheckerWord: (word) => sessionSettingsAddSpellCheckerWord(ref, word),
    removeSpellCheckerWord: (word) => sessionSettingsRemoveSpellCheckerWord(ref, word),
    spellCheckerDictionaries: sessionDataSpellCheckerDictionaries(ref),
    setSpellCheckerDictionaryDownloadUrl: (url) =>
      sessionDataSetSpellCheckerDictionaryDownloadUrl(ref, url),
    setDownloadPath: (directory) => sessionSettingsSetDownloadPath(ref, directory),
    resumeDownload: (options) => sessionDownloadsResumeDownload(ref, options),
    loadExtension: (directory, options) => extensionsLoadExtension(ref, directory, options),
    extensions: sessionDataExtensions(ref),
    extensionEvents: sessionDataExtensionEvents(ref),
    registerPreloadScript: (script) => sessionDataRegisterPreloadScript(ref, script),
    preloadScripts: sessionDataPreloadScripts(ref),
    serviceWorkers: serviceWorkersServiceWorkers(ref),
    deviceChanges: sessionDevicesDeviceChanges(ref),
    setUsbProtectedClasses: (classes) => sessionDevicesSetUsbProtectedClasses(ref, classes),
    isProtocolHandled: (scheme) => sessionDataIsProtocolHandled(ref, scheme),
    decide,
    intercept,
  });
  handles.set(session, handle);
  register(handle, session);
  return handle;
};
