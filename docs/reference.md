# API reference

Choose an import path, then find an export by name. Start with `@sewed/core/desktop` for portable windows and workers, `@sewed/core` for shared contracts, and `@sewed/react` for renderer hooks.

## `@sewed/core`

### `Application`

#### `Application.AboutPanel`

```ts
const AboutPanel: Schema.Struct<{
    readonly applicationName: Schema.optionalKey<Schema.String>;
    readonly applicationVersion: Schema.optionalKey<Schema.String>;
    readonly copyright: Schema.optionalKey<Schema.String>;
    readonly version: Schema.optionalKey<Schema.String>;
    readonly credits: Schema.optionalKey<Schema.String>;
    readonly authors: Schema.optionalKey<Schema.$Array<Schema.String>>;
    readonly website: Schema.optionalKey<Schema.String>;
    readonly iconPath: Schema.optionalKey<Schema.String>;
}>;
type AboutPanel = typeof AboutPanel.Type;
```

#### `Application.ActivationPolicy`

```ts
const ActivationPolicy: Schema.Literals<readonly ["regular", "accessory", "prohibited"]>;
type ActivationPolicy = typeof ActivationPolicy.Type;
```

#### `Application.Activity`

A macOS Handoff activity: `type` is the reverse-DNS name declared in the application's
`NSUserActivityTypes`, `userInfo` its JSON state, and `webpageUrl` what to open where the
application is not installed.

```ts
const Activity: Schema.Struct<{
    readonly type: Schema.String;
    readonly userInfo: Schema.Codec<Schema.Json, Schema.Json, never, never>;
    readonly webpageUrl: Schema.optionalKey<Schema.String>;
}>;
type Activity = typeof Activity.Type;
```

#### `Application.ActivityEvent`

What happens to a Handoff activity; `userInfo` is `null` when it is not JSON.

```ts
const ActivityEvent: Schema.Union<readonly [Schema.Struct<{
    readonly kind: Schema.Literal<"will-continue">;
    readonly type: Schema.String;
}>, Schema.Struct<{
    readonly kind: Schema.Literals<readonly ["continue", "was-continued", "update-state"]>;
    readonly type: Schema.String;
    readonly userInfo: Schema.Codec<Schema.Json, Schema.Json, never, never>;
    readonly webpageUrl: Schema.optionalKey<Schema.String>;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"continue-error">;
    readonly type: Schema.String;
    readonly error: Schema.String;
}>]>;
type ActivityEvent = typeof ActivityEvent.Type;
```

#### `Application.Badge`

```ts
const Badge: Schema.Int;
```

#### `Application.CertificateImport`

A PKCS#12 file to import into the platform certificate store, on Linux.

```ts
const CertificateImport: Schema.Struct<{
    readonly certificate: Schema.String;
    readonly password: Schema.Redacted<Schema.String>;
}>;
type CertificateImport = typeof CertificateImport.Type;
```

#### `Application.CertificatePassword`

```ts
const CertificatePassword: Schema.Union<readonly [Schema.Struct<{
    readonly kind: Schema.Literal<"cancel">;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"password">;
    readonly password: Schema.Redacted<Schema.String>;
}>]>;
type CertificatePassword = typeof CertificatePassword.Type;
```

#### `Application.CertificatePasswordRequest`

A client certificate store asking for the password of a token.

```ts
const CertificatePasswordRequest: Schema.Struct<{
    readonly hostname: Schema.String;
    readonly tokenName: Schema.String;
    readonly isRetry: Schema.Boolean;
}>;
type CertificatePasswordRequest = typeof CertificatePasswordRequest.Type;
```

#### `Application.ChildProcessGone`

```ts
const ChildProcessGone: Schema.Struct<{
    readonly type: Schema.Literals<readonly ["Utility", "Zygote", "Sandbox helper", "GPU", "Pepper Plugin", "Pepper Plugin Broker", "Unknown"]>;
    readonly reason: Schema.Literals<readonly ["clean-exit", "abnormal-exit", "killed", "crashed", "oom", "launch-failed", "integrity-failure", "memory-eviction"]>;
    readonly exitCode: Schema.Finite;
    readonly serviceName: Schema.optionalKey<Schema.String>;
    readonly name: Schema.optionalKey<Schema.String>;
}>;
type ChildProcessGone = typeof ChildProcessGone.Type;
```

#### `Application.ClientCertificateChoice`

Which client certificate a request is answered with: the store's first (`default`, what Electron
does by itself), one named by fingerprint, or none.

```ts
const ClientCertificateChoice: Schema.Union<readonly [Schema.Struct<{
    readonly kind: Schema.Literal<"default">;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"none">;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"select">;
    readonly fingerprint: Schema.String;
}>]>;
type ClientCertificateChoice = typeof ClientCertificateChoice.Type;
```

#### `Application.ClientCertificateRequest`

A server asking for a client certificate, with the certificates the store offers.

```ts
const ClientCertificateRequest: Schema.Struct<{
    /** The server as Electron names it here: its host and port, such as `example.com:443`. */
    readonly url: Schema.String;
    readonly certificates: Schema.$Array<Schema.Struct<{
        readonly fingerprint: Schema.String;
        readonly subjectName: Schema.String;
        readonly issuerName: Schema.String;
        readonly validStart: Schema.Finite;
        readonly validExpiry: Schema.Finite;
    }>>;
}>;
type ClientCertificateRequest = typeof ClientCertificateRequest.Type;
```

#### `Application.CommandLineSwitch`

A Chromium or Electron switch appended before readiness; the name carries no leading dashes.

```ts
const CommandLineSwitch: Schema.Struct<{
    readonly name: Schema.String;
    readonly value: Schema.optionalKey<Schema.String>;
}>;
type CommandLineSwitch = typeof CommandLineSwitch.Type;
```

#### `Application.ContentsPart`

Something that belongs to one web contents, to find that web contents by: a frame by its
routing id or its token, or a DevTools target by its id.

```ts
const ContentsPart: Schema.Union<readonly [Schema.Struct<{
    readonly kind: Schema.Literal<"frame">;
    readonly processId: Schema.Finite;
    readonly routingId: Schema.Finite;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"frame-token">;
    readonly processId: Schema.Finite;
    readonly token: Schema.String;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"devtools-target">;
    readonly id: Schema.String;
}>]>;
type ContentsPart = typeof ContentsPart.Type;
```

#### `Application.DockBounce`

```ts
const DockBounce: Schema.Literals<readonly ["critical", "informational"]>;
type DockBounce = typeof DockBounce.Type;
```

#### `Application.ErrorBox`

A fatal error with no window: `title` and `content` must both be non-empty strings.

```ts
const ErrorBox: Schema.Struct<{
    readonly title: Schema.String;
    readonly content: Schema.String;
}>;
type ErrorBox = typeof ErrorBox.Type;
```

#### `Application.ExitCode`

A process exit code: an integer from 0 to 255, the range Electron's own `app.exit` accepts.

```ts
const ExitCode: Schema.Int;
```

#### `Application.FileIconSize`

```ts
const FileIconSize: Schema.Literals<readonly ["small", "normal", "large"]>;
type FileIconSize = typeof FileIconSize.Type;
```

#### `Application.Gpu`

GPU settings that must precede readiness.

```ts
const Gpu: Schema.Struct<{
    readonly acceleration: Schema.Boolean;
    /**
     * `false` keeps WebGL and the other 3D APIs available to a domain after its GPU process has
     * crashed often; Chromium blocks them by default.
     */
    readonly domainBlockingFor3DAPIs: Schema.optionalKey<Schema.Boolean>;
}>;
type Gpu = typeof Gpu.Type;
```

#### `Application.GpuInfoKind`

```ts
const GpuInfoKind: Schema.Literals<readonly ["basic", "complete"]>;
type GpuInfoKind = typeof GpuInfoKind.Type;
```

#### `Application.HostResolver`

How the process resolves host names. Every field left out keeps Chromium's default.

```ts
const HostResolver: Schema.Struct<{
    /** Use Chromium's own resolver instead of the operating system's. */
    readonly enableBuiltInResolver: Schema.optionalKey<Schema.Boolean>;
    /** Race IPv4 and IPv6 connections; needs the built-in resolver. */
    readonly enableHappyEyeballs: Schema.optionalKey<Schema.Boolean>;
    readonly secureDnsMode: Schema.optionalKey<Schema.Literals<readonly ["off", "automatic", "secure"]>>;
    /** DNS-over-HTTPS server templates, such as `https://dns.example/dns-query{?dns}`. */
    readonly secureDnsServers: Schema.optionalKey<Schema.$Array<Schema.String>>;
    readonly enableAdditionalDnsQueryTypes: Schema.optionalKey<Schema.Boolean>;
}>;
type HostResolver = typeof HostResolver.Type;
```

#### `Application.Identity`

Facts about the application that must precede readiness.

```ts
const Identity: Schema.Struct<{
    /** The Windows application user model id. */
    readonly userModelId: Schema.optionalKey<Schema.String>;
    /** The application's name, which decides its default data directory. */
    readonly name: Schema.optionalKey<Schema.String>;
    /** The `.desktop` file the application is launched from, on Linux, such as `app.desktop`. */
    readonly desktopName: Schema.optionalKey<Schema.String>;
    /** `true` sandboxes every renderer the process creates, whatever a window asks for. */
    readonly sandbox: Schema.optionalKey<Schema.Boolean>;
}>;
type Identity = typeof Identity.Type;
```

#### `Application.Info`

```ts
const Info: Schema.Struct<{
    readonly name: Schema.String;
    readonly version: Schema.String;
    readonly locale: Schema.String;
    readonly localeCountryCode: Schema.String;
    readonly systemLocale: Schema.String;
    readonly preferredLanguages: Schema.$Array<Schema.String>;
    readonly packaged: Schema.Boolean;
    readonly appPath: Schema.String;
    readonly hardwareAcceleration: Schema.Boolean;
}>;
type Info = typeof Info.Type;
```

#### `Application.JumpListCategory`

```ts
const JumpListCategory: Schema.Struct<{
    readonly type: Schema.optionalKey<Schema.Literals<readonly ["tasks", "frequent", "recent", "custom"]>>;
    readonly name: Schema.optionalKey<Schema.String>;
    readonly items: Schema.optionalKey<Schema.$Array<Schema.Struct<{
        readonly type: Schema.optionalKey<Schema.Literals<readonly ["task", "separator", "file"]>>;
        readonly path: Schema.optionalKey<Schema.String>;
        readonly program: Schema.optionalKey<Schema.String>;
        readonly args: Schema.optionalKey<Schema.String>;
        readonly title: Schema.optionalKey<Schema.String>;
        readonly description: Schema.optionalKey<Schema.String>;
        readonly iconPath: Schema.optionalKey<Schema.String>;
        readonly iconIndex: Schema.optionalKey<Schema.Int>;
        readonly workingDirectory: Schema.optionalKey<Schema.String>;
    }>>>;
}>;
type JumpListCategory = typeof JumpListCategory.Type;
```

#### `Application.JumpListItem`

```ts
const JumpListItem: Schema.Struct<{
    readonly type: Schema.optionalKey<Schema.Literals<readonly ["task", "separator", "file"]>>;
    readonly path: Schema.optionalKey<Schema.String>;
    readonly program: Schema.optionalKey<Schema.String>;
    readonly args: Schema.optionalKey<Schema.String>;
    readonly title: Schema.optionalKey<Schema.String>;
    readonly description: Schema.optionalKey<Schema.String>;
    readonly iconPath: Schema.optionalKey<Schema.String>;
    readonly iconIndex: Schema.optionalKey<Schema.Int>;
    readonly workingDirectory: Schema.optionalKey<Schema.String>;
}>;
type JumpListItem = typeof JumpListItem.Type;
```

#### `Application.JumpListSettings`

What the user has removed from the Windows jump list, and how many items it shows at least.

```ts
const JumpListSettings: Schema.Struct<{
    readonly minItems: Schema.Finite;
    readonly removedItems: Schema.$Array<Schema.Struct<{
        readonly type: Schema.optionalKey<Schema.Literals<readonly ["task", "separator", "file"]>>;
        readonly path: Schema.optionalKey<Schema.String>;
        readonly program: Schema.optionalKey<Schema.String>;
        readonly args: Schema.optionalKey<Schema.String>;
        readonly title: Schema.optionalKey<Schema.String>;
        readonly description: Schema.optionalKey<Schema.String>;
        readonly iconPath: Schema.optionalKey<Schema.String>;
        readonly iconIndex: Schema.optionalKey<Schema.Int>;
        readonly workingDirectory: Schema.optionalKey<Schema.String>;
    }>>;
}>;
type JumpListSettings = typeof JumpListSettings.Type;
```

#### `Application.LoginChallenge`

```ts
const LoginChallenge: Schema.Struct<{
    readonly url: Schema.String;
    readonly isProxy: Schema.Boolean;
    readonly scheme: Schema.String;
    readonly host: Schema.String;
    readonly port: Schema.Finite;
    readonly realm: Schema.String;
    readonly isRequestForNavigation: Schema.Boolean;
}>;
type LoginChallenge = typeof LoginChallenge.Type;
```

#### `Application.LoginItems`

```ts
const LoginItems: Schema.Struct<{
    readonly openAtLogin: Schema.Boolean;
    readonly wasOpenedAtLogin: Schema.Boolean;
    readonly status: Schema.Literals<readonly ["not-registered", "enabled", "requires-approval", "not-found"]>;
}>;
type LoginItems = typeof LoginItems.Type;
```

#### `Application.LoginItemSettings`

```ts
const LoginItemSettings: Schema.Struct<{
    readonly openAtLogin: Schema.optionalKey<Schema.Boolean>;
    readonly openAsHidden: Schema.optionalKey<Schema.Boolean>;
    readonly path: Schema.optionalKey<Schema.String>;
    readonly args: Schema.optionalKey<Schema.$Array<Schema.String>>;
    readonly type: Schema.optionalKey<Schema.Literals<readonly ["mainAppService", "agentService", "daemonService", "loginItemService"]>>;
    readonly serviceName: Schema.optionalKey<Schema.String>;
    readonly name: Schema.optionalKey<Schema.String>;
}>;
type LoginItemSettings = typeof LoginItemSettings.Type;
```

#### `Application.LoginResponse`

The answer to an HTTP authentication challenge; the password stays redacted until Electron sends it.

```ts
const LoginResponse: Schema.Union<readonly [Schema.Struct<{
    readonly kind: Schema.Literal<"cancel">;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"credentials">;
    readonly username: Schema.String;
    readonly password: Schema.Redacted<Schema.String>;
}>]>;
type LoginResponse = typeof LoginResponse.Type;
```

#### `Application.PathName`

Inert schemas for the application surface that `App` in `@sewed/core/main` operates.

```ts
const PathName: Schema.Literals<readonly ["home", "appData", "assets", "userData", "sessionData", "temp", "exe", "module", "desktop", "documents", "downloads", "music", "pictures", "videos", "recent", "logs", "crashDumps"]>;
type PathName = typeof PathName.Type;
```

#### `Application.ProcessMetric`

One process of the application, as the operating system accounts for it.

```ts
const ProcessMetric: Schema.Struct<{
    readonly pid: Schema.Finite;
    readonly type: Schema.String;
    readonly name: Schema.optionalKey<Schema.String>;
    readonly serviceName: Schema.optionalKey<Schema.String>;
    /** Milliseconds since the Unix epoch. */
    readonly creationTime: Schema.Finite;
    readonly sandboxed: Schema.optionalKey<Schema.Boolean>;
    readonly cpu: Schema.Struct<{
        /** Percent of one core since the previous read; the first read answers zero. */
        readonly percentCPUUsage: Schema.Finite;
        /** Seconds of processor time since the process started. */
        readonly cumulativeCPUUsage: Schema.optionalKey<Schema.Finite>;
        readonly idleWakeupsPerSecond: Schema.Finite;
    }>;
    /** Kilobytes. */
    readonly memory: Schema.Struct<{
        readonly workingSetSize: Schema.Finite;
        readonly peakWorkingSetSize: Schema.Finite;
        readonly privateBytes: Schema.optionalKey<Schema.Finite>;
    }>;
}>;
type ProcessMetric = typeof ProcessMetric.Type;
```

#### `Application.ProtocolApplication`

The application registered for a URL's scheme; `icon` is PNG bytes.

```ts
const ProtocolApplication: Schema.Struct<{
    readonly name: Schema.String;
    readonly path: Schema.String;
    readonly icon: Bytes;
}>;
type ProtocolApplication = typeof ProtocolApplication.Type;
```

#### `Application.ProtocolClient`

```ts
const ProtocolClient: Schema.Struct<{
    readonly scheme: Schema.String;
    readonly path: Schema.optionalKey<Schema.String>;
    readonly args: Schema.optionalKey<Schema.$Array<Schema.String>>;
}>;
type ProtocolClient = typeof ProtocolClient.Type;
```

#### `Application.Relaunch`

How the next instance starts: its arguments and, when not this one, its executable.

```ts
const Relaunch: Schema.Struct<{
    readonly args: Schema.optionalKey<Schema.$Array<Schema.String>>;
    readonly execPath: Schema.optionalKey<Schema.String>;
}>;
type Relaunch = typeof Relaunch.Type;
```

#### `Application.Scheme`

```ts
const Scheme: Schema.String;
```

#### `Application.SessionCreated`

A session Electron created, described by where it stores its data.

```ts
const SessionCreated: Schema.Struct<{
    readonly persistent: Schema.Boolean;
    readonly storagePath: Schema.NullOr<Schema.String>;
}>;
type SessionCreated = typeof SessionCreated.Type;
```

#### `Application.Task`

```ts
const Task: Schema.Struct<{
    readonly program: Schema.String;
    readonly arguments: Schema.String;
    readonly title: Schema.String;
    readonly description: Schema.String;
    readonly iconPath: Schema.String;
    readonly iconIndex: Schema.Int;
    readonly workingDirectory: Schema.optionalKey<Schema.String>;
}>;
type Task = typeof Task.Type;
```

#### `Application.WebContentsCreated`

```ts
const WebContentsCreated: Schema.Struct<{
    readonly id: Schema.Finite;
    readonly type: Schema.String;
}>;
type WebContentsCreated = typeof WebContentsCreated.Type;
```

#### `Application.WebContentsEntry`

One web contents of the process; `id` is its Sewed owner's id, or `null` for an unowned one.

```ts
const WebContentsEntry: Schema.Struct<{
    readonly id: Schema.NullOr<Schema.String>;
    readonly nativeId: Schema.Finite;
    readonly type: Schema.String;
    readonly url: Schema.String;
    readonly focused: Schema.Boolean;
}>;
type WebContentsEntry = typeof WebContentsEntry.Type;
```

#### `Application.WindowEntry`

One native window of the process; `id` is its Sewed id, or `null` for one Sewed did not create.

```ts
const WindowEntry: Schema.Struct<{
    readonly id: Schema.NullOr<Schema.String>;
    readonly nativeId: Schema.Finite;
    readonly title: Schema.String;
    readonly focused: Schema.Boolean;
    readonly visible: Schema.Boolean;
}>;
type WindowEntry = typeof WindowEntry.Type;
```

#### `Application.WindowFocus`

Focus moved to or from a window; `window` is the Sewed window id, or null for a foreign window.

```ts
const WindowFocus: Schema.Struct<{
    readonly focused: Schema.Boolean;
    readonly window: Schema.NullOr<Schema.String>;
}>;
type WindowFocus = typeof WindowFocus.Type;
```

### `Automation`

#### `Automation.Declaration`

The automation web contents are created with; an undeclared operation does not exist on the handle.

```ts
const Declaration: Schema.Struct<{
    readonly evaluate: Schema.optionalKey<Schema.Literal<true>>;
    readonly devtools: Schema.optionalKey<Schema.NonEmptyArray<Schema.String>>;
    readonly input: Schema.optionalKey<Schema.Literal<true>>;
}>;
type Declaration = typeof Declaration.Type;
```

#### `Automation.DevToolsMethod`

A DevTools protocol method such as `Runtime.evaluate`.

```ts
const DevToolsMethod: Schema.String;
type DevToolsMethod = typeof DevToolsMethod.Type;
```

#### `Automation.DevToolsOf`

The DevTools methods a declaration allows; none when the declaration has no allowlist.

```ts
type DevToolsOf<A extends Declaration> = A extends {
  readonly devtools: ReadonlyArray<string>;
}
  ? A["devtools"][number]
  : never;
```

#### `Automation.EvaluateOptions`

```ts
const EvaluateOptions: Schema.Struct<{
    readonly userGesture: Schema.optionalKey<Schema.Boolean>;
    /**
     * Runs the script in an isolated world of this id instead of the page's own, so it shares the
     * DOM but none of the page's JavaScript state. Ids from 1000 up are free for applications.
     */
    readonly world: Schema.optionalKey<Schema.Int>;
}>;
type EvaluateOptions = typeof EvaluateOptions.Type;
```

#### `Automation.InputEvent`

```ts
const InputEvent: Schema.Union<readonly [Schema.Struct<{
    readonly modifiers: Schema.optionalKey<Schema.$Array<Schema.Literals<readonly ["shift", "control", "ctrl", "alt", "meta", "command", "cmd", "iskeypad", "isautorepeat", "leftbuttondown", "middlebuttondown", "rightbuttondown", "capslock", "numlock", "left", "right"]>>>;
    readonly x: Schema.Finite;
    readonly y: Schema.Finite;
    readonly globalX: Schema.optionalKey<Schema.Finite>;
    readonly globalY: Schema.optionalKey<Schema.Finite>;
    readonly movementX: Schema.optionalKey<Schema.Finite>;
    readonly movementY: Schema.optionalKey<Schema.Finite>;
    readonly type: Schema.Literals<readonly ["mouseDown", "mouseUp", "mouseEnter", "mouseLeave", "contextMenu", "mouseMove"]>;
    readonly button: Schema.optionalKey<Schema.Literals<readonly ["left", "middle", "right"]>>;
    readonly clickCount: Schema.optionalKey<Schema.Int>;
}>, Schema.Struct<{
    readonly modifiers: Schema.optionalKey<Schema.$Array<Schema.Literals<readonly ["shift", "control", "ctrl", "alt", "meta", "command", "cmd", "iskeypad", "isautorepeat", "leftbuttondown", "middlebuttondown", "rightbuttondown", "capslock", "numlock", "left", "right"]>>>;
    readonly x: Schema.Finite;
    readonly y: Schema.Finite;
    readonly globalX: Schema.optionalKey<Schema.Finite>;
    readonly globalY: Schema.optionalKey<Schema.Finite>;
    readonly movementX: Schema.optionalKey<Schema.Finite>;
    readonly movementY: Schema.optionalKey<Schema.Finite>;
    readonly type: Schema.Literal<"mouseWheel">;
    readonly deltaX: Schema.optionalKey<Schema.Finite>;
    readonly deltaY: Schema.optionalKey<Schema.Finite>;
    readonly wheelTicksX: Schema.optionalKey<Schema.Finite>;
    readonly wheelTicksY: Schema.optionalKey<Schema.Finite>;
    readonly accelerationRatioX: Schema.optionalKey<Schema.Finite>;
    readonly accelerationRatioY: Schema.optionalKey<Schema.Finite>;
    readonly hasPreciseScrollingDeltas: Schema.optionalKey<Schema.Boolean>;
    readonly canScroll: Schema.optionalKey<Schema.Boolean>;
}>, Schema.Struct<{
    readonly modifiers: Schema.optionalKey<Schema.$Array<Schema.Literals<readonly ["shift", "control", "ctrl", "alt", "meta", "command", "cmd", "iskeypad", "isautorepeat", "leftbuttondown", "middlebuttondown", "rightbuttondown", "capslock", "numlock", "left", "right"]>>>;
    readonly type: Schema.Literals<readonly ["rawKeyDown", "keyDown", "keyUp", "char"]>;
    readonly keyCode: Schema.String;
}>]>;
type InputEvent = typeof InputEvent.Type;
```

#### `Automation.KeyboardInput`

```ts
const KeyboardInput: Schema.Struct<{
    readonly modifiers: Schema.optionalKey<Schema.$Array<Schema.Literals<readonly ["shift", "control", "ctrl", "alt", "meta", "command", "cmd", "iskeypad", "isautorepeat", "leftbuttondown", "middlebuttondown", "rightbuttondown", "capslock", "numlock", "left", "right"]>>>;
    readonly type: Schema.Literals<readonly ["rawKeyDown", "keyDown", "keyUp", "char"]>;
    readonly keyCode: Schema.String;
}>;
type KeyboardInput = typeof KeyboardInput.Type;
```

#### `Automation.Members`

Every automation member, typed against one declaration.

```ts
interface Members<A extends Declaration> {
  readonly evaluate: <T, I>(
    script: string,
    result: Schema.Codec<T, I>,
    options?: EvaluateOptions,
  ) => Effect.Effect<T, SewedError, MainContext>;
  readonly devtools: <T, I>(
    method: DevToolsOf<A>,
    params: Schema.Json | undefined,
    result: Schema.Codec<T, I>,
  ) => Effect.Effect<T, SewedError, MainContext>;
  readonly input: (event: InputEvent) => Effect.Effect<void, SewedError, MainContext>;
}
```

#### `Automation.MouseInput`

Data mirrors of Electron's input structures; the library copies them before sending.

```ts
const MouseInput: Schema.Struct<{
    readonly modifiers: Schema.optionalKey<Schema.$Array<Schema.Literals<readonly ["shift", "control", "ctrl", "alt", "meta", "command", "cmd", "iskeypad", "isautorepeat", "leftbuttondown", "middlebuttondown", "rightbuttondown", "capslock", "numlock", "left", "right"]>>>;
    readonly x: Schema.Finite;
    readonly y: Schema.Finite;
    readonly globalX: Schema.optionalKey<Schema.Finite>;
    readonly globalY: Schema.optionalKey<Schema.Finite>;
    readonly movementX: Schema.optionalKey<Schema.Finite>;
    readonly movementY: Schema.optionalKey<Schema.Finite>;
    readonly type: Schema.Literals<readonly ["mouseDown", "mouseUp", "mouseEnter", "mouseLeave", "contextMenu", "mouseMove"]>;
    readonly button: Schema.optionalKey<Schema.Literals<readonly ["left", "middle", "right"]>>;
    readonly clickCount: Schema.optionalKey<Schema.Int>;
}>;
type MouseInput = typeof MouseInput.Type;
```

#### `Automation.MouseWheelInput`

```ts
const MouseWheelInput: Schema.Struct<{
    readonly modifiers: Schema.optionalKey<Schema.$Array<Schema.Literals<readonly ["shift", "control", "ctrl", "alt", "meta", "command", "cmd", "iskeypad", "isautorepeat", "leftbuttondown", "middlebuttondown", "rightbuttondown", "capslock", "numlock", "left", "right"]>>>;
    readonly x: Schema.Finite;
    readonly y: Schema.Finite;
    readonly globalX: Schema.optionalKey<Schema.Finite>;
    readonly globalY: Schema.optionalKey<Schema.Finite>;
    readonly movementX: Schema.optionalKey<Schema.Finite>;
    readonly movementY: Schema.optionalKey<Schema.Finite>;
    readonly type: Schema.Literal<"mouseWheel">;
    readonly deltaX: Schema.optionalKey<Schema.Finite>;
    readonly deltaY: Schema.optionalKey<Schema.Finite>;
    readonly wheelTicksX: Schema.optionalKey<Schema.Finite>;
    readonly wheelTicksY: Schema.optionalKey<Schema.Finite>;
    readonly accelerationRatioX: Schema.optionalKey<Schema.Finite>;
    readonly accelerationRatioY: Schema.optionalKey<Schema.Finite>;
    readonly hasPreciseScrollingDeltas: Schema.optionalKey<Schema.Boolean>;
    readonly canScroll: Schema.optionalKey<Schema.Boolean>;
}>;
type MouseWheelInput = typeof MouseWheelInput.Type;
```

#### `Automation.Of`

The automation members a declaration grants; undeclared members do not exist on the type.

```ts
type Of<A extends Declaration> = Pick<Members<A>, Extract<keyof A, keyof Members<A>>>;
```

### `Binary`

Use `Binary.protocol` on both ends of a binding that carries bytes. Split large byte sequences with `Binary.chunks` before sending them over a stream.

#### `Binary.bulk`

Declares that an operation's `field` may exceed the envelope limit, up to `maxBytes`. The
client sends such a request in acknowledged parts and the owner assembles it before the
handler runs; an honest client refuses a larger one before sending anything.

`maxBytes` bounds that one field exactly. The rest of the request keeps the ordinary envelope
allowance on top of it, so an operation that accepts a 12 MiB attachment declares 12 MiB and
the command, headers and envelope beside it still have their own 256 KiB.

The bound is a transport fact: an in-process call has no wire and no bound.

```ts
const bulk: <Tag extends string, Payload extends Schema.Top, Success extends Schema.Top, Failure extends Schema.Top, Middleware extends RpcMiddleware.AnyService, Requires>(rpc: Rpc.Rpc<Tag, Payload, Success, Failure, Middleware, Requires>, options: Options<Payload>) => Rpc.Rpc<Tag, Payload, Success, Failure, Middleware, Requires>;
```

#### `Binary.bulkAnswer`

Declares that a unary operation's answer may exceed the envelope limit, up to `maxBytes`. The
owner encodes its `Exit` once and, when it does not fit one envelope, sends it as acknowledged
parts; the client assembles them, up to `maxBytes` plus one envelope, before completing the
request. Symmetric with {@link bulk}: an answer past `maxBytes` fails typed, the host having
run, rather than sending anything past the bound. A stream-shaped operation already fragments
its own values between them and is refused here, at the declaration, not at a call.

The bound is a transport fact: an in-process call has no wire and no bound.

```ts
const bulkAnswer: <Tag extends string, Payload extends Schema.Top, Success extends Schema.Top, Failure extends Schema.Top, Middleware extends RpcMiddleware.AnyService, Requires>(rpc: Rpc.Rpc<Tag, Payload, Success, Failure, Middleware, Requires>, options: AnswerOptions) => Rpc.Rpc<Tag, Payload, Success, Failure, Middleware, Requires>;
```

#### `Binary.BulkAnswerOptions`

```ts
interface AnswerOptions {
  /** The largest the operation's encoded answer may be, in bytes. */
  readonly maxBytes: number;
}
export type { AnswerOptions as BulkAnswerOptions };
```

#### `Binary.BulkOptions`

```ts
interface Options<Payload extends Schema.Top> {
  /** The payload field carrying the bytes; it is `Binary.Bytes` in a `Binary.protocol`. */
  readonly field: BytesField<Payload>;
  /** The largest that field may be, in bytes. */
  readonly maxBytes: number;
}
export type { Options as BulkOptions };
```

#### `Binary.Bytes`

Native bytes in a Binary.protocol; structural RPC codecs preserve this declaration.

Bytes are recognized by what they are rather than by which realm made them, and a field is
re-viewed into this realm on its way to the packer. A test environment that installs its own
`Uint8Array` over the global — vitest's `jsdom` is the one consumers meet — therefore encodes
and decodes a byte field the way a renderer does.

The name is the type. A byte field is `Uint8Array` on both sides of the codec, and naming that
here is what keeps every schema built on it — and the declaration a consumer hovers — reading as
`Bytes` rather than as the declaration and the transformation it is assembled from.

```ts
interface Bytes extends Schema.decodeTo<Schema.declare<Uint8Array>, Schema.declare<Uint8Array>, never, never> {
    readonly Type: Uint8Array;
}
const Bytes: Bytes;
```

#### `Binary.BytesField`

The payload fields a bulk declaration may name: the ones that carry bytes. Naming any other
field, or one the payload does not have, is a compile error, so the field the transport
measures always exists and is always the one holding the bulk.

```ts
type BytesField<Payload extends Schema.Top> = {
  [Key in keyof Payload["Type"]]: Payload["Type"][Key] extends Uint8Array ? Key : never;
}[keyof Payload["Type"]] &
  string;
```

#### `Binary.chunkBytes`

```ts
const chunkBytes: number;
```

#### `Binary.chunks`

Splits byte chunks lazily; callers retain ownership of their input buffers.

```ts
const chunks: <E, R>(source: Stream.Stream<Uint8Array, E, R>) => Stream.Stream<Uint8Array<ArrayBufferLike>, E, R>;
```

#### `Binary.protocol`

```ts
const binary: <Rpcs extends Rpc.Any>(protocol: RpcGroup.RpcGroup<Rpcs>) => RpcGroup.RpcGroup<Rpcs>;
export { binary as protocol };
```

### `Binding`

A slot names a service. Main connects it to a running instance with `Binding.to`. A consumer asks for the slot and gets a client for that instance.

The slot belongs in shared code. In this example `ClockProtocol` is the RPC group shared by the worker and the window.

```ts
import { Binding } from "@sewed/core";

export const Clock = Binding.slot("clock", ClockProtocol);
```

#### `Binding.Bound`

```ts
interface Bound<Key extends string = string> {
  readonly slot: Context.Service<typeof slotIdentifier, ConnectionFactory>;
  readonly key: Key;
  readonly ownerId: string;
}
```

#### `Binding.client`

```ts
const client: <Rpcs extends Rpc.Any>(binding: Slot<Rpcs>) => Effect.Effect<Client<Rpcs>, SewedError, ClientContext | Scope.Scope | Rpc.MiddlewareClient<Rpcs>>;
```

#### `Binding.Client`

```ts
type Client<Rpcs extends Rpc.Any> = {
  readonly [Current in Rpcs as Current["_tag"]]: (
    input: Rpc.PayloadConstructor<Current>,
  ) => Current extends Rpc.Rpc<
    infer _Tag,
    infer _Payload,
    infer Success,
    infer Error,
    infer Middleware,
    infer _Requires
  >
    ? Success extends RpcSchema.Stream<infer A, infer E>
      ? Stream.Stream<
          A["Type"],
          | E["Type"]
          | Error["Type"]
          | Middleware["error"]["Type"]
          | Middleware["~ClientError"]
          | SewedError,
          ClientContext | Scope.Scope | Rpc.ServicesClient<Current> | Rpc.MiddlewareClient<Rpcs>
        >
      : Effect.Effect<
          Success["Type"],
          Error["Type"] | Middleware["error"]["Type"] | Middleware["~ClientError"] | SewedError,
          ClientContext | Scope.Scope | Rpc.ServicesClient<Current> | Rpc.MiddlewareClient<Rpcs>
        >
    : never;
};
```

#### `Binding.clientContext`

One `ClientContext` service over `bindings`, with no placement requirement of its own: `layer`
builds this the same way but also requires `MainContext`. A caller that supplies its own
identity instead — a renderer's own testing store, for instance — calls this directly.

```ts
const clientContext: (bindings: ReadonlyArray<Bound>) => Effect.Effect<{
    readonly identity: object;
    readonly bindings: Context.Context<never>;
    readonly owners: ReadonlyMap<string, string>;
    readonly isClosed: () => boolean;
}, SewedError, Scope.Scope>;
```

#### `Binding.Connection`

How a deferred client reaches its owner: one connection per slot for the client environment,
or one connection per operation. The renderer bridge handshake dominates small calls, so
`shared` is the default and `per-call` is the isolation opt-out.

```ts
type Connection = "shared" | "per-call";
```

#### `Binding.deferred`

```ts
const deferred: <Rpcs extends Rpc.Any>(binding: Slot<Rpcs>, options?: {
    readonly connection?: Connection;
}) => Effect.Effect<Client<Rpcs>, never, ClientContext>;
```

#### `Binding.layer`

```ts
const layer: (bindings: ReadonlyArray<Bound>) => Layer.Layer<ClientContext, SewedError, MainContext>;
```

#### `Binding.Owner`

```ts
interface Owner<Rpcs extends Rpc.Any> {
  readonly id: string;
  readonly protocol: RpcGroup.RpcGroup<Rpcs>;
  readonly [ownerType]: (rpc: Rpcs) => Rpcs;
}
```

#### `Binding.pending`

A client over a context that is not known yet: `options.context` is an Effect the caller is
still waiting on, still running, or has already failed — a runtime store's own future state, for
instance. Every call `flatMap`s it first, so a call made before it resolves parks there until it
does; a call made after it has failed `Closed` fails `Closed` the same way every other call does.
The returned `Client<Rpcs>` is one object built once: its identity does not change as `context`
moves through those states, only what each call does when it runs.

```ts
const pending: <Rpcs extends Rpc.Any>(binding: Slot<Rpcs>, options: {
    readonly context: Effect.Effect<ClientContext["Service"], SewedError>;
    readonly connection?: Connection;
}) => Client<Rpcs>;
```

#### `Binding.slot`

```ts
const slot: <const Name extends string, Rpcs extends Rpc.Any>(name: Name, protocol: RpcGroup.RpcGroup<Rpcs>) => Slot<Rpcs, `${typeof prefix}${Name}`>;
```

#### `Binding.Slot`

```ts
interface Slot<Rpcs extends Rpc.Any, Key extends string = string> extends Context.Service<
  typeof slotIdentifier,
  ConnectionFactory
> {
  readonly key: Key;
  readonly protocol: RpcGroup.RpcGroup<Rpcs>;
  (): Effect.Effect<
    Client<Rpcs>,
    SewedError,
    ClientContext | Scope.Scope | Rpc.MiddlewareClient<Rpcs>
  >;
}
```

#### `Binding.to`

```ts
const to: <Rpcs extends Rpc.Any, Key extends string>(slot: Slot<Rpcs, Key>, owner: Owner<NoInfer<Rpcs>>) => Bound<Key>;
```

### `Capability`

Use a capability when the same operation needs several implementations. A native layer can call the operating system, a client can send requests to an owner, and a memory layer can record calls in a test.

#### `Capability.Capability`

```ts
interface Capability<Rpcs extends Rpc.Any, Key extends string = string> extends Context.Service<
  Capability<Rpcs, Key>,
  Operations<Rpcs>
> {
  readonly key: Key;
  readonly protocol: RpcGroup.RpcGroup<Rpcs>;
  readonly slot: Slot<Rpcs, Key>;
}
```

#### `Capability.client`

```ts
const client: <Rpcs extends Rpc.Any, Key extends string>(capability: Capability<Rpcs, Key>, options?: {
    readonly connection?: Connection;
}) => Layer.Layer<Capability<Rpcs, Key>, never, ClientContext>;
```

#### `Capability.Client`

A capability's operations: what `yield* capability` answers, named so a helper can take it as a
parameter instead of writing out `Operations<Rpcs>` by hand.

```ts
type Client<C extends HasProtocol> = Operations<RpcsOf<C>>;
```

#### `Capability.declaration`

The slot a served capability's owner binds to, for a renderer entry's `bindings` list.
`Binding.to(capability.slot, owner)` pairs it with the owner `serve` returns.

```ts
const declaration: <Rpcs extends Rpc.Any, Key extends string>(capability: Capability<Rpcs, Key>) => Declaration<Key>;
```

#### `Capability.define`

```ts
const define: <const Name extends string, Rpcs extends Rpc.Any>(name: Name, protocol: RpcGroup.RpcGroup<Rpcs>) => Capability<Rpcs, `sewed/binding/${Name}`>;
```

#### `Capability.fromHandlers`

```ts
const fromHandlers: <Rpcs extends Rpc.Any, Key extends string, E, R>(capability: Capability<Rpcs, Key>, handlers: HandlerLayer<Rpcs, E, R>) => Layer.Layer<Capability<Rpcs, Key>, E, R>;
```

#### `Capability.Handlers`

The handlers a host serves for a capability's protocol: a Layer of the protocol's handlers, or
a function of `implement` (the protocol's `toLayer`) returning one. This is what
{@link fromHandlers}, `Testing.client`, and `Testing.layer` all take, named so a function can
take a host as a parameter.

```ts
type Handlers<Rpcs extends Rpc.Any, E = never, R = never> = HandlerLayer<Rpcs, E, R>;
```

#### `Capability.Implementation`

A capability's handler record — one function per operation — sharing the requirement `R`.
Effect's own `RpcGroup.HandlersFrom` types every handler's requirement as `any`, because its
`Rpc.ToHandlerFn` defaults `R` to `any` when nothing supplies one; a record annotated with
`HandlersFrom` therefore makes `toLayer` infer `R = any`, and a host built over it collapses
`R | MainContext | Scope` to `any` — a requirement no caller can discharge, so `Effect.runPromise`
accepts it though nothing was actually provided. A record typed with `Implementation` keeps `R`,
so the host built from it carries a requirement a caller can still discharge, and `R` defaults to
`never` for a record whose handlers need nothing.

```ts
type Implementation<C extends HasProtocol, R = never> = {
  readonly [Current in RpcsOf<C> as Current["_tag"]]: Rpc.ToHandlerFn<Current, R>;
};
```

#### `Capability.Operations`

What a capability offers its caller: one method per RPC, carrying only the requirements that are
genuinely the caller's to provide — the protocol's own schema services. Acquiring the capability
is what proves the environment, so an operation needs no client context, no scope, and no
middleware service. Both layers satisfy this: the native one calls handlers directly, and the
client one captures its environment when it is built.

```ts
type Operations<Rpcs extends Rpc.Any> = {
  readonly [Current in Rpcs as Current["_tag"]]: (
    input: Rpc.PayloadConstructor<Current>,
  ) => Current extends Rpc.Rpc<
    infer _Tag,
    infer _Payload,
    infer Success,
    infer Error,
    infer _Middleware,
    infer _Requires
  >
    ? Success extends RpcSchema.Stream<infer A, infer E>
      ? Stream.Stream<
          A["Type"],
          E["Type"] | Error["Type"] | SewedError,
          Rpc.ServicesClient<Current>
        >
      : Effect.Effect<Success["Type"], Error["Type"] | SewedError, Rpc.ServicesClient<Current>>
    : never;
};
```

#### `Capability.pending`

A capability's operations over a `ClientContext` that may not exist yet (for example, a
framework runtime store). Every call resolves `options.context` first, provides it, and runs
in its own scope, returning one stable `Operations<Rpcs>` object across runtime transitions.

```ts
const pending: <Rpcs extends Rpc.Any, Key extends string>(capability: Capability<Rpcs, Key>, options: {
    readonly context: Effect.Effect<ClientContext["Service"], SewedError>;
    readonly connection?: Connection;
}) => Operations<Rpcs>;
```

#### `Capability.withKey`

Derives a capability with a distinct binding key over an existing capability's protocol, so
one document can bind multiple owners of the same surface (such as two guest tabs or two
windows) while staying inside the `Capability` model.

```ts
const withKey: <const Name extends string, Rpcs extends Rpc.Any, Key extends string>(capability: Capability<Rpcs, Key>, name: Name) => Capability<Rpcs, `sewed/binding/${Name}`>;
```

### `Certificate`

#### `Certificate.Policy`

A certificate policy: it names the least it needs from an event — `{ hostname, certificate:
{ fingerprint } }` — and answers `"trust" | "reject" | Pass`. The first matching rule within one
policy wins; hostnames compare lowercased; a `*.` pattern matches the bare suffix and any
subdomain. `trust: "system"` and no match both answer {@link Decision.Pass}, which is why the same
policy installs on `Session.Certificate` (a three-answer decidable: `"reject" | "system" |
"trust"`) and on `App.CertificateError` (two: `"reject" | "trust"`) alike. `"always"` trusts; a
`{ fingerprint }` rule trusts on equality and rejects on mismatch. An empty `hostname` — what
`App.CertificateError`'s event carries for a URL Chromium could not parse — always answers
{@link Decision.Pass}, ahead of matching any rule: `Rule`'s own schema already refuses every
malformed pattern that could otherwise match it, but this is the belt to that schema's braces —
it covers the event this compiles against, not the rules.

```ts
const Policy: Decision.Policy<readonly {
    readonly hostname: string;
    readonly trust: "always" | "system" | {
        readonly fingerprint: string;
    };
}[], {
    readonly hostname: string;
    readonly certificate: {
        readonly fingerprint: string;
    };
}, "reject" | "trust">;
```

#### `Certificate.Presented`

What Electron's `certificate-error` callback hands over about the offending certificate, narrowed
to the fields a trust decision actually needs: the fingerprint a rule pins against, the subject and
issuer names a decider can show or match, and the validity window. Electron's own `Certificate`
carries more (the PEM data, the full principal objects, a recursive issuer certificate, and the
serial number); none of it is needed to answer "trust" or "reject", so it stays out of the
decidable's event.

```ts
const Presented: Schema.Struct<{
    readonly fingerprint: Schema.String;
    readonly subjectName: Schema.String;
    readonly issuerName: Schema.String;
    /** Seconds since the epoch, as Electron's `Certificate.validStart` reports it. */
    readonly validStart: Schema.Finite;
    /** Seconds since the epoch, as Electron's `Certificate.validExpiry` reports it. */
    readonly validExpiry: Schema.Finite;
}>;
type Presented = typeof Presented.Type;
```

#### `Certificate.Rule`

Hostnames are exact or a `*.` suffix; hosts without a rule keep Chromium's verdict. A pattern
{@link canonicalPattern} cannot resolve to a real host is refused at decode: write a bare
hostname with no scheme, port, or path; an internationalized host in its punycode (`xn--`) form,
since Chromium reports a host that way and a Unicode spelling would never match it; or an IPv6
address in brackets; and within DNS's own length bounds, which the host parser does not apply.
A malformed _grant_ fails closed: it matches nothing, so nothing new is trusted. A malformed
**pin** fails open instead, and that asymmetry is why this is checked at decode rather than left
silently inert: `{ hostname: "api.example.com ", trust: { fingerprint } }` — one pasted trailing
space — would otherwise never match, so the pin contributes nothing, Chromium's ordinary verdict
stands, and the author believes the host is pinned.

Two differences from base, deliberate: a pin now also fires for the trailing-dot form of its
host — at base, a request to `example.com.` missed a rule for `example.com`, so appending a dot
was a pin bypass, and both sides now drop one trailing dot before comparing — and an IPv6
pattern matches whether the event's own hostname arrives bracketed or not, because
`Session.Certificate`'s event brackets one (`URL.hostname` does) while `App.CertificateError`'s
need not.

```ts
const Rule: Schema.Struct<{
    readonly hostname: Schema.String;
    readonly trust: Schema.Union<readonly [Schema.Literal<"system">, Schema.Literal<"always">, Schema.Struct<{
        readonly fingerprint: Schema.String;
    }>]>;
}>;
type Rule = typeof Rule.Type;
```

#### `Certificate.Rules`

```ts
const Rules: Schema.$Array<Schema.Struct<{
    readonly hostname: Schema.String;
    readonly trust: Schema.Union<readonly [Schema.Literal<"system">, Schema.Literal<"always">, Schema.Struct<{
        readonly fingerprint: Schema.String;
    }>]>;
}>>;
type Rules = typeof Rules.Type;
```

#### `Certificate.Trust`

How a host's certificate is judged: Chromium's verdict, unconditional trust, or one pinned fingerprint.

```ts
const Trust: Schema.Union<readonly [Schema.Literal<"system">, Schema.Literal<"always">, Schema.Struct<{
    readonly fingerprint: Schema.String;
}>]>;
type Trust = typeof Trust.Type;
```

### `ClientContext`

```ts
class ClientContext extends ClientContext_base {}
```

### `Clipboard`

#### `Clipboard.capability`

The whole clipboard surface as one capability: `Clipboard.native` in `@sewed/core/main` carries the
format policy, `Capability.client` reaches it from a document, and `Testing.Clipboard.memory`
stands in for tests.

```ts
const capability: Capability.Capability<Rpc.Rpc<"clear", Schema.Void, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"formats", Schema.Void, Schema.$Array<Schema.Literals<readonly ["text", "html", "rtf", "image", "bookmark"]>>, typeof SewedError, never, never> | Rpc.Rpc<"read", Schema.Struct<{
    format: Schema.Literals<readonly ["text", "html", "rtf", "image", "bookmark"]>;
}>, Schema.NullOr<Schema.Union<readonly [Schema.Struct<{
    readonly kind: Schema.Literal<"text">;
    readonly text: Schema.String;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"html">;
    readonly html: Schema.String;
    readonly text: Schema.optionalKey<Schema.String>;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"rtf">;
    readonly rtf: Schema.String;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"image">;
    readonly png: Bytes;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"bookmark">;
    readonly title: Schema.String;
    readonly url: Schema.String;
}>]>>, typeof SewedError, never, never> | Rpc.Rpc<"write", Schema.Struct<{
    content: Schema.Union<readonly [Schema.Struct<{
        readonly kind: Schema.Literal<"text">;
        readonly text: Schema.String;
    }>, Schema.Struct<{
        readonly kind: Schema.Literal<"html">;
        readonly html: Schema.String;
        readonly text: Schema.optionalKey<Schema.String>;
    }>, Schema.Struct<{
        readonly kind: Schema.Literal<"rtf">;
        readonly rtf: Schema.String;
    }>, Schema.Struct<{
        readonly kind: Schema.Literal<"image">;
        readonly png: Bytes;
    }>, Schema.Struct<{
        readonly kind: Schema.Literal<"bookmark">;
        readonly title: Schema.String;
        readonly url: Schema.String;
    }>]>;
}>, Schema.Void, typeof SewedError, never, never>, "sewed/binding/clipboard">;
```

#### `Clipboard.Content`

```ts
const Content: Schema.Union<readonly [Schema.Struct<{
    readonly kind: Schema.Literal<"text">;
    readonly text: Schema.String;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"html">;
    readonly html: Schema.String;
    readonly text: Schema.optionalKey<Schema.String>;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"rtf">;
    readonly rtf: Schema.String;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"image">;
    readonly png: Bytes;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"bookmark">;
    readonly title: Schema.String;
    readonly url: Schema.String;
}>]>;
type Content = typeof Content.Type;
```

#### `Clipboard.Format`

```ts
const Format: Schema.Literals<readonly ["text", "html", "rtf", "image", "bookmark"]>;
type Format = typeof Format.Type;
```

#### `Clipboard.Png`

PNG bytes, checked by signature so malformed images never reach the clipboard.

A check is a runtime filter and rebuilds the same schema type, so naming that type here loses
nothing and keeps every protocol carrying this field readable.

```ts
const Png: Bytes;
```

#### `Clipboard.Policy`

Formats this capability may read and write; anything omitted is denied.

```ts
const Policy: Schema.Struct<{
    readonly read: Schema.$Array<Schema.Literals<readonly ["text", "html", "rtf", "image", "bookmark"]>>;
    readonly write: Schema.$Array<Schema.Literals<readonly ["text", "html", "rtf", "image", "bookmark"]>>;
}>;
type Policy = typeof Policy.Type;
```

#### `Clipboard.protocol`

```ts
const protocol: RpcGroup.RpcGroup<Rpc.Rpc<"clear", Schema.Void, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"formats", Schema.Void, Schema.$Array<Schema.Literals<readonly ["text", "html", "rtf", "image", "bookmark"]>>, typeof SewedError, never, never> | Rpc.Rpc<"read", Schema.Struct<{
    format: Schema.Literals<readonly ["text", "html", "rtf", "image", "bookmark"]>;
}>, Schema.NullOr<Schema.Union<readonly [Schema.Struct<{
    readonly kind: Schema.Literal<"text">;
    readonly text: Schema.String;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"html">;
    readonly html: Schema.String;
    readonly text: Schema.optionalKey<Schema.String>;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"rtf">;
    readonly rtf: Schema.String;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"image">;
    readonly png: Bytes;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"bookmark">;
    readonly title: Schema.String;
    readonly url: Schema.String;
}>]>>, typeof SewedError, never, never> | Rpc.Rpc<"write", Schema.Struct<{
    content: Schema.Union<readonly [Schema.Struct<{
        readonly kind: Schema.Literal<"text">;
        readonly text: Schema.String;
    }>, Schema.Struct<{
        readonly kind: Schema.Literal<"html">;
        readonly html: Schema.String;
        readonly text: Schema.optionalKey<Schema.String>;
    }>, Schema.Struct<{
        readonly kind: Schema.Literal<"rtf">;
        readonly rtf: Schema.String;
    }>, Schema.Struct<{
        readonly kind: Schema.Literal<"image">;
        readonly png: Bytes;
    }>, Schema.Struct<{
        readonly kind: Schema.Literal<"bookmark">;
        readonly title: Schema.String;
        readonly url: Schema.String;
    }>]>;
}>, Schema.Void, typeof SewedError, never, never>>;
```

### `ContentTracing`

#### `ContentTracing.BufferUsage`

```ts
const BufferUsage: Schema.Struct<{
    readonly value: Schema.Finite;
    readonly percentage: Schema.Finite;
}>;
type BufferUsage = typeof BufferUsage.Type;
```

#### `ContentTracing.Mode`

```ts
const Mode: Schema.Literals<readonly ["record-until-full", "record-continuously", "record-as-much-as-possible", "trace-to-console"]>;
type Mode = typeof Mode.Type;
```

#### `ContentTracing.NativeHeapProfiling`

Native (C/C++) heap allocation profiling options for a trace recording.

```ts
const NativeHeapProfiling: Schema.Struct<{
    /** Milliseconds between snapshots; 0 writes one snapshot when tracing stops. */
    readonly dumpInterval: Schema.optionalKey<Schema.Int>;
    /** Average bytes allocated between samples; must be greater than 0. */
    readonly samplingInterval: Schema.optionalKey<Schema.Int>;
}>;
type NativeHeapProfiling = typeof NativeHeapProfiling.Type;
```

#### `ContentTracing.Options`

```ts
const Options: Schema.Struct<{
    readonly included: Schema.optionalKey<Schema.$Array<Schema.String>>;
    readonly excluded: Schema.optionalKey<Schema.$Array<Schema.String>>;
    readonly mode: Schema.optionalKey<Schema.Literals<readonly ["record-until-full", "record-continuously", "record-as-much-as-possible", "trace-to-console"]>>;
    readonly bufferKb: Schema.optionalKey<Schema.Int>;
    readonly argumentFilter: Schema.optionalKey<Schema.Boolean>;
    readonly nativeHeapProfiling: Schema.optionalKey<Schema.Struct<{
        /** Milliseconds between snapshots; 0 writes one snapshot when tracing stops. */
        readonly dumpInterval: Schema.optionalKey<Schema.Int>;
        /** Average bytes allocated between samples; must be greater than 0. */
        readonly samplingInterval: Schema.optionalKey<Schema.Int>;
    }>>;
}>;
type Options = typeof Options.Type;
```

### `Cookies`

#### `Cookies.capability`

A session's cookies as one capability: `Cookies.native(session, policy)` in `@sewed/core/main` carries
the origin policy for one acquired session, `Capability.client` reaches it from a document, and
`Testing.Cookies.memory` stands in for tests.

```ts
const capability: Capability.Capability<Rpc.Rpc<"changes", Schema.Void, RpcSchema.Stream<Schema.Struct<{
    readonly cookie: Schema.Struct<{
        readonly name: Schema.String;
        readonly value: Schema.String;
        readonly domain: Schema.optionalKey<Schema.String>;
        readonly hostOnly: Schema.optionalKey<Schema.Boolean>;
        readonly path: Schema.optionalKey<Schema.String>;
        readonly secure: Schema.optionalKey<Schema.Boolean>;
        readonly httpOnly: Schema.optionalKey<Schema.Boolean>;
        readonly session: Schema.optionalKey<Schema.Boolean>;
        readonly expirationDate: Schema.optionalKey<Schema.Finite>;
        readonly sameSite: Schema.Literals<readonly ["unspecified", "no_restriction", "lax", "strict"]>;
    }>;
    readonly cause: Schema.Literals<readonly ["inserted", "inserted-no-change-overwrite", "inserted-no-value-change-overwrite", "explicit", "overwrite", "expired", "evicted", "expired-overwrite"]>;
    readonly removed: Schema.Boolean;
}>, typeof SewedError>, Schema.Never, never, never> | Rpc.Rpc<"flush", Schema.Void, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"get", Schema.Struct<{
    filter: Schema.Struct<{
        readonly url: Schema.optionalKey<Schema.String>;
        readonly name: Schema.optionalKey<Schema.String>;
        readonly domain: Schema.optionalKey<Schema.String>;
        readonly path: Schema.optionalKey<Schema.String>;
        readonly secure: Schema.optionalKey<Schema.Boolean>;
        readonly session: Schema.optionalKey<Schema.Boolean>;
        readonly httpOnly: Schema.optionalKey<Schema.Boolean>;
    }>;
}>, Schema.$Array<Schema.Struct<{
    readonly name: Schema.String;
    readonly value: Schema.String;
    readonly domain: Schema.optionalKey<Schema.String>;
    readonly hostOnly: Schema.optionalKey<Schema.Boolean>;
    readonly path: Schema.optionalKey<Schema.String>;
    readonly secure: Schema.optionalKey<Schema.Boolean>;
    readonly httpOnly: Schema.optionalKey<Schema.Boolean>;
    readonly session: Schema.optionalKey<Schema.Boolean>;
    readonly expirationDate: Schema.optionalKey<Schema.Finite>;
    readonly sameSite: Schema.Literals<readonly ["unspecified", "no_restriction", "lax", "strict"]>;
}>>, typeof SewedError, never, never> | Rpc.Rpc<"remove", Schema.Struct<{
    url: Schema.String;
    name: Schema.String;
}>, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"set", Schema.Struct<{
    details: Schema.Struct<{
        readonly url: Schema.String;
        readonly name: Schema.String;
        readonly value: Schema.String;
        readonly domain: Schema.optionalKey<Schema.String>;
        readonly path: Schema.optionalKey<Schema.String>;
        readonly secure: Schema.optionalKey<Schema.Boolean>;
        readonly httpOnly: Schema.optionalKey<Schema.Boolean>;
        readonly expirationDate: Schema.optionalKey<Schema.Finite>;
        readonly sameSite: Schema.optionalKey<Schema.Literals<readonly ["unspecified", "no_restriction", "lax", "strict"]>>;
    }>;
}>, Schema.Void, typeof SewedError, never, never>, "sewed/binding/cookies">;
```

#### `Cookies.Cause`

```ts
const Cause: Schema.Literals<readonly ["inserted", "inserted-no-change-overwrite", "inserted-no-value-change-overwrite", "explicit", "overwrite", "expired", "evicted", "expired-overwrite"]>;
type Cause = typeof Cause.Type;
```

#### `Cookies.Change`

```ts
const Change: Schema.Struct<{
    readonly cookie: Schema.Struct<{
        readonly name: Schema.String;
        readonly value: Schema.String;
        readonly domain: Schema.optionalKey<Schema.String>;
        readonly hostOnly: Schema.optionalKey<Schema.Boolean>;
        readonly path: Schema.optionalKey<Schema.String>;
        readonly secure: Schema.optionalKey<Schema.Boolean>;
        readonly httpOnly: Schema.optionalKey<Schema.Boolean>;
        readonly session: Schema.optionalKey<Schema.Boolean>;
        readonly expirationDate: Schema.optionalKey<Schema.Finite>;
        readonly sameSite: Schema.Literals<readonly ["unspecified", "no_restriction", "lax", "strict"]>;
    }>;
    readonly cause: Schema.Literals<readonly ["inserted", "inserted-no-change-overwrite", "inserted-no-value-change-overwrite", "explicit", "overwrite", "expired", "evicted", "expired-overwrite"]>;
    readonly removed: Schema.Boolean;
}>;
type Change = typeof Change.Type;
```

#### `Cookies.Cookie`

```ts
const Cookie: Schema.Struct<{
    readonly name: Schema.String;
    readonly value: Schema.String;
    readonly domain: Schema.optionalKey<Schema.String>;
    readonly hostOnly: Schema.optionalKey<Schema.Boolean>;
    readonly path: Schema.optionalKey<Schema.String>;
    readonly secure: Schema.optionalKey<Schema.Boolean>;
    readonly httpOnly: Schema.optionalKey<Schema.Boolean>;
    readonly session: Schema.optionalKey<Schema.Boolean>;
    readonly expirationDate: Schema.optionalKey<Schema.Finite>;
    readonly sameSite: Schema.Literals<readonly ["unspecified", "no_restriction", "lax", "strict"]>;
}>;
type Cookie = typeof Cookie.Type;
```

#### `Cookies.Details`

```ts
const Details: Schema.Struct<{
    readonly url: Schema.String;
    readonly name: Schema.String;
    readonly value: Schema.String;
    readonly domain: Schema.optionalKey<Schema.String>;
    readonly path: Schema.optionalKey<Schema.String>;
    readonly secure: Schema.optionalKey<Schema.Boolean>;
    readonly httpOnly: Schema.optionalKey<Schema.Boolean>;
    readonly expirationDate: Schema.optionalKey<Schema.Finite>;
    readonly sameSite: Schema.optionalKey<Schema.Literals<readonly ["unspecified", "no_restriction", "lax", "strict"]>>;
}>;
type Details = typeof Details.Type;
```

#### `Cookies.Filter`

```ts
const Filter: Schema.Struct<{
    readonly url: Schema.optionalKey<Schema.String>;
    readonly name: Schema.optionalKey<Schema.String>;
    readonly domain: Schema.optionalKey<Schema.String>;
    readonly path: Schema.optionalKey<Schema.String>;
    readonly secure: Schema.optionalKey<Schema.Boolean>;
    readonly session: Schema.optionalKey<Schema.Boolean>;
    readonly httpOnly: Schema.optionalKey<Schema.Boolean>;
}>;
type Filter = typeof Filter.Type;
```

#### `Cookies.Policy`

Origins this capability may read, write, and observe cookies for; nothing else is reachable.

```ts
const Policy: Schema.$Array<Schema.Struct<{
    readonly kind: Schema.Literal<"origin">;
    readonly origin: Schema.String;
}>>;
type Policy = typeof Policy.Type;
```

#### `Cookies.protocol`

```ts
const protocol: RpcGroup.RpcGroup<Rpc.Rpc<"changes", Schema.Void, RpcSchema.Stream<Schema.Struct<{
    readonly cookie: Schema.Struct<{
        readonly name: Schema.String;
        readonly value: Schema.String;
        readonly domain: Schema.optionalKey<Schema.String>;
        readonly hostOnly: Schema.optionalKey<Schema.Boolean>;
        readonly path: Schema.optionalKey<Schema.String>;
        readonly secure: Schema.optionalKey<Schema.Boolean>;
        readonly httpOnly: Schema.optionalKey<Schema.Boolean>;
        readonly session: Schema.optionalKey<Schema.Boolean>;
        readonly expirationDate: Schema.optionalKey<Schema.Finite>;
        readonly sameSite: Schema.Literals<readonly ["unspecified", "no_restriction", "lax", "strict"]>;
    }>;
    readonly cause: Schema.Literals<readonly ["inserted", "inserted-no-change-overwrite", "inserted-no-value-change-overwrite", "explicit", "overwrite", "expired", "evicted", "expired-overwrite"]>;
    readonly removed: Schema.Boolean;
}>, typeof SewedError>, Schema.Never, never, never> | Rpc.Rpc<"flush", Schema.Void, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"get", Schema.Struct<{
    filter: Schema.Struct<{
        readonly url: Schema.optionalKey<Schema.String>;
        readonly name: Schema.optionalKey<Schema.String>;
        readonly domain: Schema.optionalKey<Schema.String>;
        readonly path: Schema.optionalKey<Schema.String>;
        readonly secure: Schema.optionalKey<Schema.Boolean>;
        readonly session: Schema.optionalKey<Schema.Boolean>;
        readonly httpOnly: Schema.optionalKey<Schema.Boolean>;
    }>;
}>, Schema.$Array<Schema.Struct<{
    readonly name: Schema.String;
    readonly value: Schema.String;
    readonly domain: Schema.optionalKey<Schema.String>;
    readonly hostOnly: Schema.optionalKey<Schema.Boolean>;
    readonly path: Schema.optionalKey<Schema.String>;
    readonly secure: Schema.optionalKey<Schema.Boolean>;
    readonly httpOnly: Schema.optionalKey<Schema.Boolean>;
    readonly session: Schema.optionalKey<Schema.Boolean>;
    readonly expirationDate: Schema.optionalKey<Schema.Finite>;
    readonly sameSite: Schema.Literals<readonly ["unspecified", "no_restriction", "lax", "strict"]>;
}>>, typeof SewedError, never, never> | Rpc.Rpc<"remove", Schema.Struct<{
    url: Schema.String;
    name: Schema.String;
}>, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"set", Schema.Struct<{
    details: Schema.Struct<{
        readonly url: Schema.String;
        readonly name: Schema.String;
        readonly value: Schema.String;
        readonly domain: Schema.optionalKey<Schema.String>;
        readonly path: Schema.optionalKey<Schema.String>;
        readonly secure: Schema.optionalKey<Schema.Boolean>;
        readonly httpOnly: Schema.optionalKey<Schema.Boolean>;
        readonly expirationDate: Schema.optionalKey<Schema.Finite>;
        readonly sameSite: Schema.optionalKey<Schema.Literals<readonly ["unspecified", "no_restriction", "lax", "strict"]>>;
    }>;
}>, Schema.Void, typeof SewedError, never, never>>;
```

#### `Cookies.SameSite`

```ts
const SameSite: Schema.Literals<readonly ["unspecified", "no_restriction", "lax", "strict"]>;
type SameSite = typeof SameSite.Type;
```

### `Decidables`

#### `Decidables.App`

```ts
const App: {
    /**
     * Asked before the application quits; a denial keeps it running. Nobody objecting allows the
     * quit, but a *broken* quit guard denies it: a decider that throws, dies, or answers off-schema
     * decided nothing, and quitting on the strength of that would lose whatever it was guarding.
     */
    Quit: Decision.Decidable<{}, "allow" | "deny", "async", "restrictive", "app">;
    /**
     * Asked when the last window closes. The fallback preserves today's platform default
     * (`options.quitOnLastWindowClosed ?? process.platform !== "darwin"`): a constant would silently
     * change macOS behavior, and a library-installed darwin decider would out-rank every consumer
     * decider under `first` composition, since it would install before any of them.
     */
    LastWindowClosed: Decision.Decidable<{}, "quit" | "stay", "sync", "first", "app">;
    /** Asked for each HTTP authentication challenge; without an answer the challenge is cancelled. */
    Login: Decision.Decidable<{
        readonly url: string;
        readonly isProxy: boolean;
        readonly scheme: string;
        readonly host: string;
        readonly port: number;
        readonly realm: string;
        readonly isRequestForNavigation: boolean;
    }, {
        readonly kind: "cancel";
    } | {
        readonly kind: "credentials";
        readonly username: string;
        readonly password: Redacted.Redacted<string>;
    }, "async", "first", "app">;
    /**
     * Asked for each TLS error; without an answer Chromium's rejection stands. The event carries only
     * what a trust decision needs from the presented certificate — see {@link Certificate.Presented}
     * — plus `hostname` (`URL.parse(url)?.hostname ?? ""` in `App.ts`'s builder), so `Certificate.Policy`
     * installs here the same way it installs on `Session.Certificate`.
     */
    CertificateError: Decision.Decidable<{
        readonly url: string;
        readonly hostname: string;
        readonly certificate: {
            readonly fingerprint: string;
            readonly subjectName: string;
            readonly issuerName: string;
            readonly validStart: number;
            readonly validExpiry: number;
        };
    }, "reject" | "trust", "async", "restrictive", "app">;
    /**
     * Asked when a server requests a client certificate, with the certificates the store offers.
     * `default` sends the store's first, which is what Electron does by itself and so the fallback;
     * `select` sends the one named by fingerprint, and `none` sends none. It composes restrictively,
     * `none` first, and a decider that fails sends none: a broken chooser must not present an
     * identity nobody chose. A fingerprint the request did not offer sends none.
     */
    ClientCertificate: Decision.Decidable<{
        readonly url: string;
        readonly certificates: readonly {
            readonly fingerprint: string;
            readonly subjectName: string;
            readonly issuerName: string;
            readonly validStart: number;
            readonly validExpiry: number;
        }[];
    }, {
        readonly kind: "default";
    } | {
        readonly kind: "none";
    } | {
        readonly kind: "select";
        readonly fingerprint: string;
    }, "async", "restrictive", "app">;
    /**
     * Asked when a client certificate store needs the password of a token to answer a request, on
     * Linux. Without an answer, and when a decider fails, the request goes on without a password.
     */
    ClientCertificatePassword: Decision.Decidable<{
        readonly hostname: string;
        readonly tokenName: string;
        readonly isRetry: boolean;
    }, {
        readonly kind: "cancel";
    } | {
        readonly kind: "password";
        readonly password: Redacted.Redacted<string>;
    }, "async", "first", "app">;
};
```

#### `Decidables.Session`

```ts
const Session: {
    /**
     * Asked for each permission check or request, and for each HID, serial, or USB device check,
     * which shares this same decidable: `name` is the permission or device type Electron reports.
     * `document` is the requesting document's key for a permission check, and `null` for a device
     * check, which Electron identifies by origin only. Both checks are gated on main-frame,
     * same-document, and origin checks before any decider runs. `document: null` makes a decider that has
     * not handled the device case a compile error at the first `document.startsWith(...)` it writes,
     * rather than a same-shaped string that silently widens a document-scoped grant to the whole
     * origin — the same reasoning applies to `origin`, one level down: `URL.origin` is the literal
     * string `"null"`, not the value `null`, for `file:`, `data:`, and any other opaque-origin
     * document, so `file:///a.html` and `file:///b.html` would otherwise reach a decider with the
     * identical, non-identifying `origin: "null"`. `origin: null` here means exactly that — the
     * document has no origin to grant by — so a decider must key an opaque document by `document`
     * instead; a `document`-keyed grant is unaffected, since `document` stays exact for every request.
     *
     * `mediaTypes` names which of `audio`/`video` a `media` or `display-capture` request actually
     * asks for: Electron's request handler reports the array `MediaAccessPermissionRequest.mediaTypes`
     * carries, and its check handler — consulted once per requested type, probed on Linux — reports
     * its own singular `mediaType` as a one-element list. Every other permission, and a check whose
     * `mediaType` is `unknown` or absent, carries an empty list: `mediaTypes` only says which media
     * types a request asks for once `name` already says `"media"` or `"display-capture"`; it never
     * distinguishes a media request from any other.
     * The fallback denies.
     */
    Permission: Decision.Decidable<{
        readonly name: string;
        readonly origin: string | null;
        readonly document: string | null;
        readonly mediaTypes: readonly ("audio" | "video")[];
    }, "allow" | "deny", "sync", "restrictive", "session">;
    /**
     * Asked for each of the renderer's speculative preconnections; the fallback allows them, matching
     * a session's previous default. A failing decider denies instead, which costs a preconnection's
     * latency and nothing else.
     */
    Preconnect: Decision.Decidable<{
        readonly url: string;
    }, "allow" | "deny", "sync", "restrictive", "session">;
    /**
     * Asked for each server certificate verification; without an answer Chromium's own verdict stands.
     * A decider that *fails* rejects instead: a broken fingerprint pin must not silently become no pin
     * by deferring to the CA validity the pin exists to distrust. `trust`, `reject`, and `system` map
     * onto Electron's `setCertificateVerifyProc` return codes (`0`, `-2`, and `-3`).
     */
    Certificate: Decision.Decidable<{
        readonly hostname: string;
        readonly certificate: {
            readonly fingerprint: string;
            readonly subjectName: string;
            readonly issuerName: string;
            readonly validStart: number;
            readonly validExpiry: number;
        };
    }, "reject" | "system" | "trust", "async", "restrictive", "session">;
    /**
     * Asked for each screen-share request; without an answer, or when a decider fails, it is denied.
     * `order`'s two entries are `DesktopCapturer.Decision`'s own discriminants — it has no `"grant"`
     * member.
     */
    DisplayMedia: Decision.Decidable<{
        readonly origin: string | null;
        readonly videoRequested: boolean;
        readonly audioRequested: boolean;
        readonly userGesture: boolean;
    }, {
        readonly kind: "deny";
    } | {
        readonly kind: "source";
        readonly id: string;
        readonly audio?: "loopback" | "loopbackWithMute";
    }, "async", "restrictive", "session">;
    /**
     * Asked when a page uses the File System Access API on a file or directory Chromium treats as
     * sensitive, such as the home directory. `allow` gives the page the path, `tryAgain` reopens the
     * picker, and `deny` refuses. Without an answer, and when a decider fails, the path is denied.
     */
    FileSystemAccess: Decision.Decidable<{
        readonly origin: string | null;
        readonly document: string | null;
        readonly path: string;
        readonly isDirectory: boolean;
    }, "allow" | "deny" | "tryAgain", "async", "restrictive", "session">;
    /**
     * Asked when a page calls `navigator.hid.requestDevice`, with the devices that match its filters.
     * Without an answer the request is cancelled, which is also what Electron does with no listener;
     * a selected id the request did not offer cancels it too. The native listener exists only while a
     * decider is installed. Whether the page may then use the device is still
     * {@link Session.Permission}'s to say.
     */
    HidDevice: Decision.Decidable<{
        readonly origin: string | null;
        readonly document: string | null;
        readonly devices: readonly {
            readonly deviceId: string;
            readonly name: string;
            readonly vendorId: number;
            readonly productId: number;
            readonly serialNumber?: string;
            readonly guid?: string;
        }[];
    }, {
        readonly kind: "cancel";
    } | {
        readonly kind: "select";
        readonly id: string;
    }, "async", "first", "session">;
    /** Asked when a page calls `navigator.usb.requestDevice`; behaves as {@link Session.HidDevice}. */
    UsbDevice: Decision.Decidable<{
        readonly origin: string | null;
        readonly document: string | null;
        readonly devices: readonly {
            readonly deviceId: string;
            readonly vendorId: number;
            readonly productId: number;
            readonly deviceClass: number;
            readonly deviceSubclass: number;
            readonly deviceProtocol: number;
            readonly productName?: string;
            readonly manufacturerName?: string;
            readonly serialNumber?: string;
        }[];
    }, {
        readonly kind: "cancel";
    } | {
        readonly kind: "select";
        readonly id: string;
    }, "async", "first", "session">;
    /**
     * Asked when a page calls `navigator.serial.requestPort`; behaves as {@link Session.HidDevice}.
     * Electron names the requesting web contents rather than a frame, so `origin` and `document` are
     * its top-level document's.
     */
    SerialPort: Decision.Decidable<{
        readonly origin: string | null;
        readonly document: string | null;
        readonly ports: readonly {
            readonly portId: string;
            readonly portName: string;
            readonly displayName?: string;
            readonly vendorId?: string;
            readonly productId?: string;
            readonly serialNumber?: string;
        }[];
    }, {
        readonly kind: "cancel";
    } | {
        readonly kind: "select";
        readonly id: string;
    }, "async", "first", "session">;
    /**
     * Asked when `navigator.credentials.get()` finds several discoverable WebAuthn credentials and
     * one must be chosen. Without an answer the request is cancelled and the page receives a
     * `NotAllowedError`; a credential id the request did not offer cancels it too.
     */
    WebAuthnAccount: Decision.Decidable<{
        readonly origin: string | null;
        readonly document: string | null;
        readonly relyingPartyId: string;
        readonly accounts: readonly {
            readonly credentialId: string;
            readonly name?: string;
            readonly displayName?: string;
            readonly userHandle?: string;
        }[];
    }, {
        readonly kind: "cancel";
    } | {
        readonly kind: "select";
        readonly id: string;
    }, "async", "first", "session">;
    /**
     * Asked when a Bluetooth device needs confirmation or a pin before it pairs, on Linux and Windows;
     * macOS pairs by itself and never asks. Without an answer the pairing is cancelled, and so is an
     * answer of the wrong kind for its prompt.
     */
    BluetoothPairing: Decision.Decidable<{
        readonly origin: string | null;
        readonly document: string | null;
        readonly deviceId: string;
        readonly kind: "confirm" | "confirmPin" | "providePin";
        readonly pin?: string;
    }, {
        readonly kind: "cancel";
    } | {
        readonly kind: "confirm";
    } | {
        readonly kind: "pin";
        readonly pin: string;
    }, "async", "first", "session">;
    /**
     * Asked before each request the filter selects leaves the session. Nobody objecting allows it,
     * and a *broken* decider blocks it: a tracker gate that throws has not established that the
     * request is safe to make, and a filter narrow enough to be worth installing is narrow enough
     * that failing its requests closed costs one feature rather than the application.
     *
     * `body` on this stage's filter is what makes `body` reach a decider here eagerly, capped in
     * bytes and assembled per install — see `session.intercept`. The event's own `readBody(options?)`
     * assembles lazily instead, under the options given or the install's own `body` filter when it
     * named one, so an install over `<all_urls>` pays for a body only on the request whose decider
     * asks. This is the only one of the three stages that carries upload data at all, and the other
     * two refuse a filter that asks for it — and so have no `readBody` on their own events.
     *
     * A decider that *fails* blocks; a decider that never **settles** leaves its request unanswered,
     * and the page waits. Liveness is the decider's own, and closing the installing scope does not
     * release a request already in flight: bound a decider that can wait on anything with
     * `Effect.timeout`, and let the timeout fail so it blocks.
     */
    Request: Decision.Decidable<{
        readonly id: number;
        readonly url: string;
        readonly method: string;
        readonly resourceType: "cspReport" | "font" | "image" | "mainFrame" | "media" | "object" | "other" | "ping" | "script" | "stylesheet" | "subFrame" | "webSocket" | "xhr";
        readonly referrer: string;
        readonly timestamp: number;
        readonly webContentsId?: number;
        readonly sourceId?: string;
        readonly body?: {
            readonly parts: readonly ({
                readonly kind: "bytes";
                readonly bytes: Uint8Array<ArrayBufferLike>;
            } | {
                readonly kind: "file";
                readonly path: string;
                readonly offset?: number;
                readonly length?: number;
                readonly modificationTime?: number;
            } | {
                readonly kind: "blob";
                readonly id: string;
                readonly bytes?: Uint8Array<ArrayBufferLike>;
            })[];
            readonly bytes: number;
            readonly truncated: boolean;
        };
        readonly readBody: WebRequest.ReadBody;
    }, {
        readonly kind: "allow";
    } | {
        readonly kind: "block";
    } | {
        readonly kind: "redirect";
        readonly url: string;
    }, "async", "restrictive", "requests">;
    /**
     * Asked before the request headers are sent, and it **chains** rather than ranks: each decider is
     * handed the headers the previous one produced, so one feature adding an authorization header and
     * another adding a trace header both land. A ranking cannot express that — two `headers` answers
     * rank equal, so the first-installed would win and the second feature's headers would silently
     * vanish, which is Electron's own single-listener clobbering reintroduced one level up. A `block`
     * from any decider ends the chain and cancels the request, later deciders unconsulted, and a
     * broken decider contributes that same `block`.
     *
     * A decider that *fails* blocks; a decider that never **settles** leaves its request unanswered,
     * and the page waits. Liveness is the decider's own, and closing the installing scope does not
     * release a request already in flight: bound a decider that can wait on anything with
     * `Effect.timeout`, and let the timeout fail so it blocks.
     */
    RequestHeaders: Decision.Decidable<{
        readonly id: number;
        readonly url: string;
        readonly method: string;
        readonly resourceType: "cspReport" | "font" | "image" | "mainFrame" | "media" | "object" | "other" | "ping" | "script" | "stylesheet" | "subFrame" | "webSocket" | "xhr";
        readonly referrer: string;
        readonly timestamp: number;
        readonly webContentsId?: number;
        readonly sourceId?: string;
        readonly headers: {
            readonly [x: string]: string;
        };
    }, {
        readonly kind: "allow";
    } | {
        readonly kind: "block";
    } | {
        readonly kind: "headers";
        readonly headers: {
            readonly [x: string]: string;
        };
    }, "async", "chain", "requests">;
    /**
     * Asked when the response headers arrive, chaining exactly as {@link RequestHeaders} does. Its
     * `advance` spreads `statusLine` back only when the answer carried one, so a status line set by
     * one decider survives a later decider that rewrites headers alone — the cumulative `statusLine`
     * the hand-rolled listener this replaces tracked by hand.
     *
     * A decider that *fails* blocks; a decider that never **settles** leaves its request unanswered,
     * and the page waits. Liveness is the decider's own, and closing the installing scope does not
     * release a request already in flight: bound a decider that can wait on anything with
     * `Effect.timeout`, and let the timeout fail so it blocks.
     */
    ResponseHeaders: Decision.Decidable<{
        readonly id: number;
        readonly url: string;
        readonly method: string;
        readonly resourceType: "cspReport" | "font" | "image" | "mainFrame" | "media" | "object" | "other" | "ping" | "script" | "stylesheet" | "subFrame" | "webSocket" | "xhr";
        readonly referrer: string;
        readonly timestamp: number;
        readonly webContentsId?: number;
        readonly sourceId?: string;
        readonly statusLine: string;
        readonly statusCode: number;
        readonly headers: {
            readonly [x: string]: readonly string[];
        };
    }, {
        readonly kind: "allow";
    } | {
        readonly kind: "block";
    } | {
        readonly kind: "headers";
        readonly headers: {
            readonly [x: string]: readonly string[];
        };
        readonly statusLine?: string;
    }, "async", "chain", "requests">;
};
```

#### `Decidables.WebContents`

```ts
const WebContents: {
    /**
     * Asked for each main-frame navigation or redirect the page starts. `kind` also admits
     * `"webview"` in its type, reserved for the day webview attachment becomes decidable — nothing
     * dispatches that kind today: webview attach is denied unconditionally and never resolves this
     * decidable.
     */
    Navigation: Decision.Decidable<{
        readonly url: string;
        readonly kind: "navigation" | "redirect" | "webview";
    }, "allow" | "deny", "sync", "restrictive", "contents">;
    /**
     * Asked when a page with the `webviewTag` option attaches a `<webview>`. Without an answer the
     * attachment is denied, as it always is for a page without the option. An allowed webview is
     * forced to be isolated and sandboxed with no preload and no Node integration, whatever its
     * attributes ask for, and arrives on the page's `webContents.webviews` stream as an owned
     * handle with a guest's posture: its own navigations, popups and downloads are denied unless a
     * decider on that handle allows them.
     */
    WebviewAttach: Decision.Decidable<{
        readonly src: string;
        readonly partition: string | null;
    }, "allow" | "deny", "sync", "restrictive", "contents">;
    /** Asked when the page requests a new window; without an answer the popup is denied. */
    Popup: Decision.Decidable<{
        readonly url: string;
    }, "allow" | "deny", "sync", "restrictive", "contents">;
    /** Asked when the page sets its title; the fallback keeps whatever title main last set. */
    TitleUpdate: Decision.Decidable<{
        readonly title: string;
    }, "accept" | "keep", "sync", "first", "contents">;
    /** Asked when the page tries to prevent its own unload; the fallback honors the page's request. */
    Unload: Decision.Decidable<{
        readonly url: string;
    }, "honor" | "override", "sync", "first", "contents">;
    /**
     * Asked for each keyboard or mouse event; without an answer input reaches the page. Deliberately
     * declares no `failure`, unlike the guards that close a window or quit the application: its closed
     * answer is `block`, asked of every keystroke and every click, so a buggy input decider that
     * contributed it would brick the application. A failing decider here contributes the fallback and
     * input keeps reaching the page — the one place in this catalog where a broken decider is the
     * lesser hazard.
     */
    Input: Decision.Decidable<{
        readonly kind: "key" | "mouse";
    }, "allow" | "block", "sync", "restrictive", "contents">;
    /**
     * Asked for each download a document starts. The catalog fallback is `deny`, the safe end for any
     * owner that declares nothing; a guest view keeps it, and a plain window web contents overrides
     * it to `prompt`.
     *
     * The failure is declared rather than left to that fallback, which is what makes this decidable
     * unlike the other two-posture cases: an undeclared failure *is* the effective fallback, per-owner
     * override included, so on a window a decider that throws, dies, or answers off-schema would
     * contribute `prompt` and hand the file to Electron's save dialog. A download guard that vets a
     * file and crashes has established nothing about that file, on either owner — the same reasoning
     * `Window.Close` and `App.Quit` declare a failure for, on the one decidable whose fallback is not
     * the same answer for everyone who resolves it.
     */
    Download: Decision.Decidable<{
        readonly url: string;
        readonly filename: string;
        readonly mimeType: string;
        readonly totalBytes: number;
        readonly sourceId: string;
        readonly urlChain: readonly string[];
        readonly userGesture: boolean;
        readonly contentDisposition: string;
    }, {
        readonly kind: "deny";
    } | {
        readonly kind: "save";
        readonly path: string;
    } | {
        readonly kind: "prompt";
        readonly dialog?: {
            readonly title?: string;
            readonly defaultPath?: string;
            readonly buttonLabel?: string;
            readonly filters?: readonly [{
                readonly name: string;
                readonly extensions: readonly [string, ...string[]];
            }, ...{
                readonly name: string;
                readonly extensions: readonly [string, ...string[]];
            }[]];
            readonly properties?: readonly ("createDirectory" | "dontAddToRecent" | "showHiddenFiles" | "showOverwriteConfirmation" | "treatPackageAsDirectory")[];
        };
    }, "sync", "restrictive", "contents">;
    /**
     * Asked each time a page's `navigator.bluetooth.requestDevice` scan reports the devices found so
     * far. `select` gives the page one of them, `cancel` ends the request, and `wait` keeps scanning:
     * the next report asks again, and interrupts a decider still deciding on the older list. Without
     * an answer the request is cancelled, which is also what Electron does with no listener; the
     * native listener exists only while a decider is installed.
     */
    BluetoothDevice: Decision.Decidable<{
        readonly origin: string | null;
        readonly document: string | null;
        readonly devices: readonly {
            readonly deviceId: string;
            readonly deviceName: string;
        }[];
    }, {
        readonly kind: "cancel";
    } | {
        readonly kind: "select";
        readonly id: string;
    } | {
        readonly kind: "wait";
    }, "async", "first", "contents">;
};
```

#### `Decidables.Window`

```ts
const Window: {
    /**
     * Asked before a window closes; a denial keeps it open. The decider sees which window. Nobody
     * objecting closes the window, but a *broken* guard keeps it open: an unsaved-changes decider that
     * throws has not established that there is nothing to lose.
     */
    Close: Decision.Decidable<{
        readonly windowId: string;
    }, "allow" | "deny", "async", "restrictive", "window">;
    /**
     * Asked on Windows when the user's session is about to end (shutdown, restart or log off) and
     * the system asks each window whether it may. A denial asks the system to wait, which it shows
     * the user and may override. Nobody objecting allows it.
     */
    SessionEnd: Decision.Decidable<{
        readonly windowId: string;
        readonly reasons: readonly ("close-app" | "critical" | "logoff" | "shutdown")[];
    }, "allow" | "deny", "sync", "restrictive", "window">;
};
```

### `Decision`

#### `Decision.async`

A decider for a decidable whose answer may arrive later. See {@link sync} for why this is a single signature.

```ts
const async: <Event, Answer, R>(decide: (event: Event) => Effect.Effect<Answer | Pass, never, R>) => Async<Event, Answer, R>;
```

#### `Decision.Async`

```ts
interface Async<Event, Answer, R> {
  readonly _tag: "async";
  readonly decide: (event: Event) => Effect.Effect<Answer | Pass, never, R>;
}
```

#### `Decision.Chain`

How a `chain` decidable folds: which answers end it, and what the next decider sees.

`advance` is the library's own code, not a decider's — it is declared beside the event, where the
shape of both the event and the answer is known, so it is the one place that knows how to put an
answer back into an event.

```ts
interface Chain<Event, Answer> {
  /** Discriminants that end the chain with that answer, leaving later deciders unconsulted. */
  readonly stop: ReadonlyArray<DiscriminantOf<Answer>>;
  /** What the next decider sees, given what this one answered. */
  readonly advance: (event: Event, answer: Answer) => Event;
}
```

#### `Decision.ChainOutcome`

What a `chain` resolution produced: an answer that stopped it, or the event it folded to.

```ts
type ChainOutcome<Event, Answer> =
  | {
      readonly kind: "stopped";
      readonly answer: Answer;
    }
  | {
      readonly kind: "completed";
      readonly event: Event;
    };
```

#### `Decision.Composition`

How a decidable's deciders combine, declared where the event is rather than decided by whoever
resolves it:

- `first` keeps the earliest non-{@link Pass} answer, which is install order.
- `restrictive` ranks every answer by {@link DecidableOptions.order} and keeps the best-ranked, so
  no decider can widen another's denial.
- `chain` is a fold rather than a ranking: each decider sees the event the previous one produced,
  and an answer in {@link Chain.stop} ends the resolution. Header rewriting is the case a ranking
  cannot express — two `headers` answers rank equal, so one feature's headers would silently
  vanish, which is Electron's own single-listener clobbering reintroduced one level up.

```ts
type Composition = "first" | "restrictive" | "chain";
```

#### `Decision.decidable`

Declares a decidable native event. The declaration is inert: it installs nothing and creates no
native object. It does validate itself, and fails `Protocol` rather than let a broken decidable
reach installation:

- `owner` must be an {@link OwnerKind}. The type says so, so this is for a caller who is not
  compiling against it — a `.mjs` fixture, a JavaScript consumer — and the refusal names the
  kinds there are, which is the JavaScript half of the `TS2820 Did you mean '"window"'?` a
  misspelling gets in TypeScript.
- `key` must carry its own owner's prefix (`app/`, `window/`, `contents/`, `session/`, or `requests/`). Every shipped key already
  spells its owner — `"window/close"`, `"contents/navigation"` — and that convention is now what
  a reader of a diagnostic goes by, so this is what stops the two drifting apart: a decidable
  declared `owner: "contents"` under a `window/` key would read as a window's in every log and
  refuse every window install.
- A restrictive decidable must declare the order its answers rank in, because "most restrictive"
  is data rather than a convention.
- Any other composition must not declare an order: `first` means the earliest non-`Pass` answer
  wins and `chain` folds rather than ranks, so an order would have no meaning in either, and
  honoring it as a filter would blur compositions that are deliberately distinct.
- `order`, when declared, cannot repeat an entry.
- A `chain` decidable must declare its `chain`, and only a `chain` decidable may: the fold is what
  the composition _is_, and a `chain` block anywhere else is data nothing reads.
- A `chain` decidable must be `"async"`. Nothing needs a synchronous fold, so no synchronous fold
  is built, and a `"sync"` one would otherwise declare cleanly and never be resolvable.
- `chain.stop`, like `order`, cannot repeat an entry.
- `fallback` must decode against `answer` — it is what a registry answers when no candidate is
  eligible, and, absent a declared `failure`, it is also what each broken decider contributes, so
  an invalid one is the least acceptable place for a typo to hide.
- Under restrictive composition, `fallback`'s own discriminant must appear in `order`, or nothing
  a decider could ever return would rank below it.
- `failure`, when declared, is validated exactly as `fallback` is, for the same reasons: it
  decodes against `answer`, and under restrictive composition its discriminant must appear in
  `order` — an unrankable failure would be filtered out and a broken decider would contribute
  nothing, which is the hole the whole field exists to close.
- A `first` decidable must not declare a `failure`: there a broken decider contributes nothing, so
  the field would read as if it mattered while changing nothing.

The returned decidable is frozen, and `order` and `chain` are copied, so a caller cannot change
resolution for every registry by mutating the object it declared.

Declaring one of your own works, and is for a test against a `@sewed/core/testing` stand-in rather than
for production: nothing outside `Decidables` has a native event behind it. A decidable you
declare naming an existing owner kind installs on a real owner cleanly and is never consulted,
because every native listener in the library resolves a catalog decidable by name — a session's
`intercept` is the one door that refuses one outright. `Testing.owner` and `Testing.contents`
install and answer one; `Testing.requests` refuses it, because its door is that same production
`intercept`.

An already-declared decidable is refused rather than re-declared: a registry keys its deciders by
decidable identity, so a second declaration would answer with the same `key` while being invisible
to every decider installed on the first. The optional `never` brand on the parameter is what makes
that a type error instead of a decidable that silently decides nothing.

```ts
const decidable: <Event, Answer, Timing extends "sync" | "async", C extends Composition, O extends OwnerKind>(options: DecidableOptions<Event, Answer, Timing, C, O> & {
    readonly [decidableIdentity]?: never;
}) => Decidable<Event, Answer, Timing, C, O>;
```

#### `Decision.Decidable`

A declared decidable: what {@link decidable} returns, and the only thing a registry installs on or
resolves. It is deliberately not the type a caller writes.

- The brand is why. It makes a decidable impossible to _assemble_: an object literal satisfies
  {@link DecidableOptions} structurally, and without the brand it would install and resolve while
  having skipped every check `decidable` makes — an unvalidated fallback included, which is what
  resolution answers with when no decider does. The limit of that: a spread of a declared
  decidable carries the brand along, so overriding a field of one produces a decidable the type
  still accepts and the checks never saw. Fabrication is what this prevents; sabotage is not.
- `decodeAnswer` is the `answer` schema's decoder, built once at declaration with `Answer` fully
  in scope. Resolution decodes every candidate through it, inside Electron's own callback for a
  `"sync"` decidable, so building it per resolution would be work done in the worst place for it;
  and because it is built where `Answer` is known, neither resolution nor this type needs a cast
  to recover what the schema decodes to.

`C` defaults to everything _except_ `"chain"`, which keeps chain decidables out of resolvers
that cannot fold them, while install doors that accept every composition name {@link Composition}
explicitly.

`O` defaults to all of {@link OwnerKind} so helpers accepting any decidable can write
`Decidable<Event, Answer, Timing>`, while install doors name `O` explicitly to accept only their
own decidables.

```ts
interface Decidable<
  Event,
  Answer,
  Timing extends "sync" | "async",
  C extends Composition = "first" | "restrictive",
  O extends OwnerKind = OwnerKind,
> extends DecidableOptions<Event, Answer, Timing, C, O> {
  readonly [decidableIdentity]: true;
  readonly decodeAnswer: (candidate: unknown) => Answer;
}
```

#### `Decision.DecidableOptions`

What {@link decidable} is declared with.

`event` and `answer` are `Schema.Codec`, not the more general `Schema.Schema`: a decidable is
decoded synchronously (`resolveSync`, and every declaration-time check below), which requires a
schema that needs no decoding services. `Schema.Codec` defaults its `Encoded` type to `Type`, so a
transforming codec (`Schema.NumberFromString`, `Schema.DateFromString`, ...) is a declaration-time
type error here — describe the decoded shape directly instead.

```ts
interface DecidableOptions<
  Event,
  Answer,
  Timing extends "sync" | "async",
  C extends Composition,
  O extends OwnerKind,
> {
  readonly key: string;
  /**
   * The owner that resolves this event, and so the only owner a decider for it installs on — see
   * {@link OwnerKind}. It must agree with `key`'s own prefix, which {@link decidable} checks.
   */
  readonly owner: O;
  readonly event: Schema.Codec<Event>;
  readonly answer: Schema.Codec<Answer>;
  /**
   * What a resolution answers when *nobody has an opinion*: no decider is installed, or every one
   * of them {@link Pass}es. An owner may override it for its own registry.
   *
   * `NoInfer`d so `Answer` is fixed by `answer` alone: without it, a `fallback` outside `answer`'s
   * type would still type-check, because a type parameter shared by two properties infers to the
   * union of both instead of requiring them equal.
   */
  readonly fallback: NoInfer<Answer>;
  /**
   * What a *broken* decider contributes: one that throws, dies, or answers something this
   * decidable's own `answer` schema rejects. Defaults to the effective fallback — the owner's
   * override included — so leaving it undeclared changes nothing.
   *
   * Separate from `fallback` because the two jobs only coincide when the fallback is the closed
   * answer. A `Window.Close` whose fallback is `"allow"` (nobody objects, so the window closes) must
   * not let a crashing unsaved-changes guard close that same window; declaring `failure: "deny"` is
   * what says so at the event, where a reader of the decidable can see it. Refused on a `first`
   * decidable, where a failing decider contributes nothing and this would be dead data.
   */
  readonly failure?: NoInfer<Answer>;
  readonly timing: Timing;
  readonly composition: C;
  /**
   * Discriminant values, most restrictive first. Required when composition is "restrictive", and
   * refused on any other, since only a ranking has anything to rank. Typed against `Answer`'s own
   * discriminants ({@link DiscriminantOf}) rather than a bare string, so a misspelled entry is a
   * compile error rather than a candidate that silently never wins.
   *
   * `NoInfer`d for the same reason `fallback` is, and proven differential rather than kept for
   * symmetry: for a bare string-literal `Answer`, `DiscriminantOf<Answer>` alone — `Answer` still
   * inferred from `order` too — lets a misspelled entry widen `Answer` to admit itself instead of
   * being checked against it, silently defeating the whole point; pinned in `decision-types.ts`. A
   * `kind`-tagged `Answer` happens to still catch the same typo without `NoInfer` (its wider object
   * shape does not admit a stray string literal into the union the same way), which is exactly the
   * kind of shape-dependent gap `NoInfer<Event>`'s own history in `CloseGate.ts` already warns about.
   */
  readonly order?: ReadonlyArray<DiscriminantOf<NoInfer<Answer>>>;
  /**
   * How a `chain` decidable folds. Required when composition is "chain", and refused on any other.
   * `NoInfer`d on both parameters for the same reason `fallback` and `order` are — and this is what
   * lets `advance` be written unannotated: `Event` and `Answer` are fixed by the sibling schemas, so
   * both its parameters arrive already typed, and a misspelled discriminant inside its body is a
   * compile error rather than a branch that never runs.
   */
  readonly chain?: Chain<NoInfer<Event>, NoInfer<Answer>>;
}
```

#### `Decision.Decider`

```ts
type Decider<Event, Answer, R = never> = Sync<Event, Answer> | Async<Event, Answer, R>;
```

#### `Decision.DeciderFor`

A decider whose timing fits the decidable it is installed on. A `"sync"` decidable refuses an
async decider outright: the answer is required inside Electron's own callback, which cannot wait,
so a decider that might suspend could never honor it. That is a type error rather than a runtime
one — the registry's synchronous resolution is written so it can never meet an async decider.

`Timing` is tuple-wrapped so the conditional does not distribute, and the test is for `"async"`
rather than `"sync"` so that anything less specific than `"async"` lands on the synchronous side.
Both halves are load-bearing: `timing` is a covariant `readonly` property, so a `"sync"` decidable
widens to `Decidable<Event, Answer, "sync" | "async">` with no cast, and a distributing conditional
would evaluate at each member and union the results — `Sync | Decider`, which admits exactly the
async decider `resolveSync` would then meet inside a native callback.

```ts
type DeciderFor<Event, Answer, Timing extends "sync" | "async", R = never> = [Timing] extends [
  "async",
]
  ? Decider<Event, Answer, R>
  : Sync<Event, Answer>;
```

#### `Decision.definePolicy`

Declares a policy: rule data plus the compile that turns it into a decider. `compile`'s own `rules`
parameter is `NoInfer`d against the `rules` schema so a policy's `Rules` type is fixed by its schema
alone — the same idiom `DecidableOptions.fallback` uses against `answer`, for the same reason: a
type parameter shared by two properties would otherwise infer to the union of both instead of
requiring them equal. The declaration is inert like {@link decidable}'s: nothing is installed until
{@link policy} compiles it against rule data and a caller installs the result.

```ts
const definePolicy: <Rules, Event, Answer>(options: {
    readonly rules: Schema.Codec<Rules>;
    readonly compile: (rules: NoInfer<Rules>) => (event: Event) => Answer | Pass;
}) => Policy<Rules, Event, Answer>;
```

#### `Decision.DiscriminantOf`

The discriminant a value of `Answer` ranks by under restrictive composition: a bare literal answer
is its own discriminant, and a `kind`-tagged answer's is its `kind`. Deliberately not the
outer `Answer` itself: without this, `order` typed as bare `readonly string[]` accepted any
string, so a transposed character (`"blcok"` for `"block"`) compiled, constructed, and silently
ranked `Infinity` — never winning, on the composition whose entire purpose is that a denial cannot
be lost. Under this type, that same typo is `TS2820` at the declaration site instead.

This does not mean the type and the runtime can never drift apart. `order`'s own use of this type
wraps it in `NoInfer` (see `DecidableOptions.order`), and a distributive conditional does not
distribute under `NoInfer` — so for an `Answer` that mixes string literals with `kind`-tagged
members (`Certificate.Trust`, for one: `"system" | "always" | { fingerprint: string }`),
`DiscriminantOf<NoInfer<Answer>>` measures as `never` even though `discriminantOf` reads a real
discriminant off `"system"` or `"always"` at runtime. That is fail-closed, not broken: a decidable
whose answer mixes the two discriminant shapes cannot declare an `order` under this type at all,
which is a real, load-bearing limit worth hitting at the declaration site rather than a bug to
work around by reaching for `readonly string[]` again.

```ts
type DiscriminantOf<Answer> = Answer extends string
  ? Answer
  : Answer extends {
        readonly kind: infer Kind extends string;
      }
    ? Kind
    : never;
```

#### `Decision.fromRead`

A synchronous decider that answers from a plain read, evaluated fresh at decision time — beside
{@link fromState}, for a consumer whose current value lives somewhere other than a
`SubscriptionRef` (a mutable closure, a ref cell a framework already owns, a getter over derived
state). `read` runs inside Electron's own callback exactly as `fromState`'s `SubscriptionRef.get`
does, so it must be synchronous and current, never a stale snapshot captured once at installation.

```ts
const fromRead: <S, Event, Answer>(read: () => S, decide: (state: S, event: Event) => Answer | Pass) => Sync<Event, Answer>;
```

#### `Decision.fromState`

A synchronous decider that answers from main-owned state. The read is atomic and current at the
callback: a synchronous decider cannot wait for an update that has not been applied, because
Electron requires the answer inside its callback.

```ts
const fromState: <S, Event, Answer>(state: SubscriptionRef.SubscriptionRef<S>, decide: (state: S, event: Event) => Answer | Pass) => Sync<Event, Answer>;
```

#### `Decision.Owner`

What an owner exposes so a caller can decide the owner's events.

The install lives for the caller's scope and removes itself when that scope closes: a decider is
not consulted by any resolution that _begins_ after its scope closes, which is the property the
shapes this replaces lack. That is narrower than "cannot outlive the code that installed it" — a
resolution already in flight when the scope closes is unaffected by the removal and still completes
with every decider installed when it began, this one included, because the registry resolves
against a snapshot of its entries taken at the start of each resolution, not against the live list.
Installing on an owner that has already closed fails `Closed` rather than registering a decider
nothing will ever consult. An asynchronous decider's services reach the returned Effect's
requirements, because the owner runs that decider later, with the context its installer had.
`Scope` is the one service it does not inherit: a decider that acquires something scoped gets a
fresh scope per _decision_, released when that decision completes, fails, or is interrupted, so a
decider that opens a dialog for one event does not hold one per event until its install ends.
That release is part of the decision: a finalizer that dies makes its decider a failed one and
discards the answer it gave, and one that never returns leaves the decision unsettled — an
`Effect.timeout` on the decider does not bound it, because it runs on this scope, outside the
decider's own effect.

`O` is the owner's own kind, so a decidable belonging to a _different_ owner is a compile error at
the call site rather than an install nothing ever consults — see {@link OwnerKind}. An owner has
one kind and no default: naming it is what each owner's handle does, and what makes
`contents.decide(Decidables.Window.Close, …)` say `Type '"window"' is not assignable to type
'"contents"'`.

```ts
interface Owner<O extends OwnerKind> {
  readonly decide: <Event, Answer, Timing extends "sync" | "async", R = never>(
    decidable: Decidable<Event, Answer, Timing, Composition, O>,
    decider: DeciderFor<NoInfer<Event>, NoInfer<Answer>, NoInfer<Timing>, R>,
  ) => Effect.Effect<void, SewedError, MainContext | Scope.Scope | R>;
}
```

#### `Decision.OwnerKind`

Which owner resolves a decidable's event, and therefore the only owner a decider for it may be
installed on. Declared on the decidable rather than left to a convention, because a decider
installed on the wrong owner is not a decider that fails: it registers, it never runs, and the
resolution it was meant to influence answers the fallback forever. On a fallback-open decidable
— `Window.Close` answers `"allow"` when nobody objects — that is a guard that silently does not
guard, which `window.webContents.decide(Decidables.Window.Close, …)` used to compile into.

`"requests"` is a session's _other_ owner: `Decidables.Session.Request`, `.RequestHeaders`, and
`.ResponseHeaders` declare it, and they install through a door that also takes a filter, so a
session holds two registries and each refuses the other's decidables.

```ts
type OwnerKind = "app" | "window" | "contents" | "session" | "requests";
```

#### `Decision.parsePolicy`

Compiles `rules` against a declared {@link Policy} as an Effect, failing with a `Protocol`
`SewedError` when `rules` fail schema validation instead of throwing synchronously.

```ts
const parsePolicy: <Rules, Event, Answer>(kind: Policy<Rules, Event, Answer>, rules: NoInfer<Rules>) => Effect.Effect<Sync<Event, Answer>, SewedError>;
```

#### `Decision.pass`

A decider that never answers: always `Pass`, so it never contributes to any resolution and the
remaining deciders and the fallback apply. `Answer` is `never` rather than `Pass`'s own type, which
is a real decider answer's subtype and so installs on any decidable, whatever its event or answer
shape. `Decision.sync(() => Pass)` now infers the same `never` (see {@link sync}'s own doc comment),
so this is no longer the only spelling that installs — it stays the explicit one: naming the intent
reads better than a lambda whose body is the whole story, and it costs nothing to declare once here
instead of at every call site that only ever passes.

```ts
const pass: Sync<unknown, never>;
```

#### `Decision.Pass`

Returned by a decider that declines to answer, so the remaining deciders and the fallback apply.

```ts
const Pass: unique symbol;
type Pass = typeof Pass;
```

#### `Decision.policy`

Compiles `rules` against a declared {@link Policy}, decoding them through the policy's own schema
into a synchronous decider. It throws immediately, at construction, before anything is installed:
rule data is usually static, so a defect here is the right failure mode. For dynamic rules, use
{@link parsePolicy}.

```ts
const policy: <Rules, Event, Answer>(kind: Policy<Rules, Event, Answer>, rules: NoInfer<Rules>) => Sync<Event, Answer>;
```

#### `Decision.Policy`

Rule data plus the compile that turns it into a decider. A policy is declared once, by the module
that owns the matching logic (`Navigation.Policy`, `Permission.Policy`, `Certificate.Policy`), and
installed by a caller through {@link policy}, which supplies only the rule data. The rule every
policy follows: a policy answers only for what its rules match, and answers {@link Pass}
for everything else, so two features' policies compose as a union of grants instead of vetoing each
other. A decider that must deny on a miss — a cap nobody can widen — is a plain {@link sync}
decider instead, not a `Policy`.

```ts
interface Policy<Rules, Event, Answer> {
  readonly rules: Schema.Codec<Rules>;
  readonly compile: (rules: Rules) => (event: Event) => Answer | Pass;
}
```

#### `Decision.Requests`

The other install door: {@link Owner}'s scoped install, plus the filter that says which requests
the decider is ever asked about. A session exposes it as `session.intercept`, and
`@sewed/core/testing`'s request stand-in exposes it too, so a feature that intercepts names this
interface and takes either.

The filter is a separate, required parameter rather than part of the decidable because it is a
cost, not a key: a listener over every URL routes every request in the session through main, and
naming the scope at the call site is what keeps that visible. What the registry receives is a
decider already wrapped to answer {@link Pass} for a request its own filter does not select, so
the composition sees exactly the deciders that had an opinion to have. A `body` option on the
filter is what makes upload data reach a request decider, capped in bytes and assembled only for
the installs that asked; the two header stages carry none and refuse a filter that asks for one.

A decider with no opinion about a request answers {@link Pass}, and so do _all_ of them for a
request their own filter does not select — so two features' deciders compose as declared rather
than as a race. `Decidables.Session.Request` ranks its answers (`block` beats `redirect` beats
`allow`); the two header stages chain, each decider seeing the headers the previous one produced.
On all three, a decider that fails or dies blocks its request — but one that never _settles_
leaves its request unanswered rather than blocked, and closing the installing scope does not
release a request already in flight, so bound a decider that can wait on anything with
`Effect.timeout`.

`O` is the owner kind of the decidables this door takes, for the reason {@link Owner}'s own `O`
exists: a decidable belonging to a different owner is a compile error at the call site rather
than an install nothing ever consults. It defaults to `"requests"`, the only kind the shipped
catalog declares a filtered decidable for, so a caller writes `Decision.Requests` unparameterized.
This is the one place in this module that names a schema from another surface — a request filter
is a `WebRequest.Filter` and nothing more general would say which requests it selects.

```ts
interface Requests<O extends OwnerKind = "requests"> {
  readonly intercept: <Event, Answer, R = never>(
    decidable: Decidable<Event, Answer, "async", Composition, O>,
    filter: Filter,
    decider: Decider<NoInfer<Event>, NoInfer<Answer>, R>,
  ) => Effect.Effect<void, SewedError, MainContext | Scope.Scope | R>;
}
```

#### `Decision.sync`

A decider Electron can run inside its own callback. It cannot suspend, so it returns no Effect.

A single signature deliberately: an earlier overloaded form (one signature for a decider that only
ever passes, one for the general case) broke contextual typing at every call site instead of
helping it. Overload resolution does not apply the contextual type a decidable's `decide` parameter
offers, so `Decision.sync(() => "quit")` inferred `Sync<Event, string>` — the literal widened —
instead of `Sync<Event, "quit" | "stay">`, and every answer needed an `as const` or an annotated
return type to compile. A single signature lets the argument context flow through normally, so the
natural spelling infers the literal answer type with no annotation.

`Answer` is not the type parameter TypeScript infers directly: it is `Exclude<Raw, Pass>`, where
`Raw` is whatever the callback's return type unifies to. Neither `sync<Event, Answer = never>` nor
a second overload works: a default never applies, because `Decision.Pass` is a plain expression (not a
contextually-sensitive literal), so it always contributes `typeof Pass` as an inference candidate
for `Answer` whether or not a default exists; a second overload reintroduces exactly the broken
contextual typing the paragraph above describes, for the same reason. `Exclude` runs _after_
inference, over whatever `Raw` already is, so it costs nothing when `Raw` is a real answer type
(`Exclude<"quit" | "stay", Pass>` is `"quit" | "stay"` unchanged) and collapses a pass-only lambda's
`Raw = typeof Pass` down to `never` — installing on any decidable, exactly like {@link pass}.

The implementation overload accounts for a TypeScript limitation: `decide`'s own return type is
`Raw | Pass`, and the object literal's declared shape needs `Exclude<Raw, Pass> | Pass`. TypeScript
cannot derive that relation for an unconstrained `Raw` — conditional types are not generally
invertible — but the runtime value never changes: `Pass` is a `unique symbol` with exactly one
inhabitant, so any value of type `Raw | Pass` is either that exact symbol (already valid under
`| Pass`) or a value of `Raw` that is not that symbol, which is definitionally within
`Exclude<Raw, Pass>`. The invariant is closed over by `decision-types.ts`'s pass-only, natural-
spelling, mixed-answer, and wrong-answer contracts.

```ts
function sync<Event, Raw>(decide: (event: Event) => Raw | Pass): Sync<Event, Exclude<Raw, Pass>>;
```

#### `Decision.Sync`

```ts
interface Sync<Event, Answer> {
  readonly _tag: "sync";
  readonly decide: (event: Event) => Answer | Pass;
}
```

### `DesktopCapturer`

#### `DesktopCapturer.Decision`

What a display media request receives: nothing, or one capture source with optional system audio.

```ts
const Decision: Schema.Union<readonly [Schema.Struct<{
    readonly kind: Schema.Literal<"deny">;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"source">;
    readonly id: Schema.String;
    readonly audio: Schema.optionalKey<Schema.Literals<readonly ["loopback", "loopbackWithMute"]>>;
}>]>;
type Decision = typeof Decision.Type;
```

#### `DesktopCapturer.Options`

```ts
const Options: Schema.Struct<{
    readonly types: Schema.NonEmptyArray<Schema.Literals<readonly ["screen", "window"]>>;
    readonly thumbnailSize: Schema.optionalKey<Schema.Struct<{
        readonly width: Schema.Int;
        readonly height: Schema.Int;
    }>>;
    readonly fetchWindowIcons: Schema.optionalKey<Schema.Boolean>;
}>;
type Options = typeof Options.Type;
```

#### `DesktopCapturer.Request`

`origin` is `null` when the requesting document's origin is opaque (`file:`, `data:`, an
unregistered scheme): `URL.origin` reports the literal string `"null"` for every such document,
which is Chromium's own spelling for "this document has no origin", not a real identity — the same
reasoning `Decidables.Session.Permission` gives for its `origin` field.

```ts
const Request: Schema.Struct<{
    readonly origin: Schema.NullOr<Schema.String>;
    readonly videoRequested: Schema.Boolean;
    readonly audioRequested: Schema.Boolean;
    readonly userGesture: Schema.Boolean;
}>;
type Request = typeof Request.Type;
```

#### `DesktopCapturer.Source`

A capturable screen or window; thumbnails and icons are PNG bytes, empty when not fetched.

```ts
const Source: Schema.Struct<{
    readonly id: Schema.String;
    readonly name: Schema.String;
    readonly displayId: Schema.String;
    readonly thumbnail: Bytes;
    readonly icon: Schema.NullOr<Bytes>;
}>;
type Source = typeof Source.Type;
```

#### `DesktopCapturer.SourceType`

```ts
const SourceType: Schema.Literals<readonly ["screen", "window"]>;
type SourceType = typeof SourceType.Type;
```

### `Device`

#### `Device.Bluetooth`

A Bluetooth device found while a page's request is scanning.

```ts
const Bluetooth: Schema.Struct<{
    readonly deviceId: Schema.String;
    readonly deviceName: Schema.String;
}>;
type Bluetooth = typeof Bluetooth.Type;
```

#### `Device.BluetoothRequest`

```ts
const BluetoothRequest: Schema.Struct<{
    readonly origin: Schema.NullOr<Schema.String>;
    readonly document: Schema.NullOr<Schema.String>;
    readonly devices: Schema.$Array<Schema.Struct<{
        readonly deviceId: Schema.String;
        readonly deviceName: Schema.String;
    }>>;
}>;
type BluetoothRequest = typeof BluetoothRequest.Type;
```

#### `Device.BluetoothSelection`

What a Bluetooth request receives each time its scan reports devices: `wait` keeps the request
scanning, so the next report asks again.

```ts
const BluetoothSelection: Schema.Union<readonly [Schema.Struct<{
    readonly kind: Schema.Literal<"cancel">;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"select">;
    readonly id: Schema.String;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"wait">;
}>]>;
type BluetoothSelection = typeof BluetoothSelection.Type;
```

#### `Device.Change`

A device that appeared or went away while a chooser request is pending (`added`, `removed`), or
whose access a page gave up (`revoked`, which carries the origin when Electron reports one).

```ts
const Change: Schema.Union<readonly [Schema.Struct<{
    readonly kind: Schema.Literal<"hid">;
    readonly change: Schema.Literals<readonly ["added", "removed", "revoked"]>;
    readonly device: Schema.Struct<{
        readonly deviceId: Schema.String;
        readonly name: Schema.String;
        readonly vendorId: Schema.Finite;
        readonly productId: Schema.Finite;
        readonly serialNumber: Schema.optionalKey<Schema.String>;
        readonly guid: Schema.optionalKey<Schema.String>;
    }>;
    readonly origin: Schema.NullOr<Schema.String>;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"usb">;
    readonly change: Schema.Literals<readonly ["added", "removed", "revoked"]>;
    readonly device: Schema.Struct<{
        readonly deviceId: Schema.String;
        readonly vendorId: Schema.Finite;
        readonly productId: Schema.Finite;
        readonly deviceClass: Schema.Finite;
        readonly deviceSubclass: Schema.Finite;
        readonly deviceProtocol: Schema.Finite;
        readonly productName: Schema.optionalKey<Schema.String>;
        readonly manufacturerName: Schema.optionalKey<Schema.String>;
        readonly serialNumber: Schema.optionalKey<Schema.String>;
    }>;
    readonly origin: Schema.NullOr<Schema.String>;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"serial">;
    readonly change: Schema.Literals<readonly ["added", "removed", "revoked"]>;
    readonly port: Schema.Struct<{
        readonly portId: Schema.String;
        readonly portName: Schema.String;
        readonly displayName: Schema.optionalKey<Schema.String>;
        readonly vendorId: Schema.optionalKey<Schema.String>;
        readonly productId: Schema.optionalKey<Schema.String>;
        readonly serialNumber: Schema.optionalKey<Schema.String>;
    }>;
    readonly origin: Schema.NullOr<Schema.String>;
}>]>;
type Change = typeof Change.Type;
```

#### `Device.Hid`

A HID device a page may be given. Carries what identifies a device to a person or a policy; the
report descriptors Electron also reports (`collections`) are not copied.

```ts
const Hid: Schema.Struct<{
    readonly deviceId: Schema.String;
    readonly name: Schema.String;
    readonly vendorId: Schema.Finite;
    readonly productId: Schema.Finite;
    readonly serialNumber: Schema.optionalKey<Schema.String>;
    readonly guid: Schema.optionalKey<Schema.String>;
}>;
type Hid = typeof Hid.Type;
```

#### `Device.HidRequest`

```ts
const HidRequest: Schema.Struct<{
    readonly origin: Schema.NullOr<Schema.String>;
    readonly document: Schema.NullOr<Schema.String>;
    readonly devices: Schema.$Array<Schema.Struct<{
        readonly deviceId: Schema.String;
        readonly name: Schema.String;
        readonly vendorId: Schema.Finite;
        readonly productId: Schema.Finite;
        readonly serialNumber: Schema.optionalKey<Schema.String>;
        readonly guid: Schema.optionalKey<Schema.String>;
    }>>;
}>;
type HidRequest = typeof HidRequest.Type;
```

#### `Device.Pairing`

A Bluetooth pairing prompt. `confirm` asks whether to pair, `confirmPin` asks whether `pin`
matches the one the device shows, and `providePin` asks for the device's pin.

```ts
const Pairing: Schema.Struct<{
    readonly origin: Schema.NullOr<Schema.String>;
    readonly document: Schema.NullOr<Schema.String>;
    readonly deviceId: Schema.String;
    readonly kind: Schema.Literals<readonly ["confirm", "confirmPin", "providePin"]>;
    readonly pin: Schema.optionalKey<Schema.String>;
}>;
type Pairing = typeof Pairing.Type;
```

#### `Device.PairingAnswer`

The answer to a pairing prompt. `confirm` answers `confirm` and `confirmPin`; `pin` answers
`providePin`. An answer of the wrong kind for its prompt cancels the pairing.

```ts
const PairingAnswer: Schema.Union<readonly [Schema.Struct<{
    readonly kind: Schema.Literal<"cancel">;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"confirm">;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"pin">;
    readonly pin: Schema.String;
}>]>;
type PairingAnswer = typeof PairingAnswer.Type;
```

#### `Device.Selection`

What a chooser request receives: nothing, or the id of one of the entries it offered. An id the
request did not offer cancels it.

```ts
const Selection: Schema.Union<readonly [Schema.Struct<{
    readonly kind: Schema.Literal<"cancel">;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"select">;
    readonly id: Schema.String;
}>]>;
type Selection = typeof Selection.Type;
```

#### `Device.SerialPort`

A serial port a page may be given; Electron reports its USB ids as strings.

```ts
const SerialPort: Schema.Struct<{
    readonly portId: Schema.String;
    readonly portName: Schema.String;
    readonly displayName: Schema.optionalKey<Schema.String>;
    readonly vendorId: Schema.optionalKey<Schema.String>;
    readonly productId: Schema.optionalKey<Schema.String>;
    readonly serialNumber: Schema.optionalKey<Schema.String>;
}>;
type SerialPort = typeof SerialPort.Type;
```

#### `Device.SerialPortRequest`

```ts
const SerialPortRequest: Schema.Struct<{
    readonly origin: Schema.NullOr<Schema.String>;
    readonly document: Schema.NullOr<Schema.String>;
    readonly ports: Schema.$Array<Schema.Struct<{
        readonly portId: Schema.String;
        readonly portName: Schema.String;
        readonly displayName: Schema.optionalKey<Schema.String>;
        readonly vendorId: Schema.optionalKey<Schema.String>;
        readonly productId: Schema.optionalKey<Schema.String>;
        readonly serialNumber: Schema.optionalKey<Schema.String>;
    }>>;
}>;
type SerialPortRequest = typeof SerialPortRequest.Type;
```

#### `Device.Usb`

A USB device a page may be given. Carries what identifies a device to a person or a policy; the
configuration and interface descriptors Electron also reports are not copied.

```ts
const Usb: Schema.Struct<{
    readonly deviceId: Schema.String;
    readonly vendorId: Schema.Finite;
    readonly productId: Schema.Finite;
    readonly deviceClass: Schema.Finite;
    readonly deviceSubclass: Schema.Finite;
    readonly deviceProtocol: Schema.Finite;
    readonly productName: Schema.optionalKey<Schema.String>;
    readonly manufacturerName: Schema.optionalKey<Schema.String>;
    readonly serialNumber: Schema.optionalKey<Schema.String>;
}>;
type Usb = typeof Usb.Type;
```

#### `Device.UsbClass`

A USB class Chromium can keep away from pages.

```ts
const UsbClass: Schema.Literals<readonly ["audio", "audio-video", "hid", "mass-storage", "smart-card", "video", "wireless"]>;
type UsbClass = typeof UsbClass.Type;
```

#### `Device.UsbRequest`

```ts
const UsbRequest: Schema.Struct<{
    readonly origin: Schema.NullOr<Schema.String>;
    readonly document: Schema.NullOr<Schema.String>;
    readonly devices: Schema.$Array<Schema.Struct<{
        readonly deviceId: Schema.String;
        readonly vendorId: Schema.Finite;
        readonly productId: Schema.Finite;
        readonly deviceClass: Schema.Finite;
        readonly deviceSubclass: Schema.Finite;
        readonly deviceProtocol: Schema.Finite;
        readonly productName: Schema.optionalKey<Schema.String>;
        readonly manufacturerName: Schema.optionalKey<Schema.String>;
        readonly serialNumber: Schema.optionalKey<Schema.String>;
    }>>;
}>;
type UsbRequest = typeof UsbRequest.Type;
```

#### `Device.WebAuthnAccount`

One discoverable WebAuthn credential; `credentialId` is URL-safe base64 without padding.

```ts
const WebAuthnAccount: Schema.Struct<{
    readonly credentialId: Schema.String;
    readonly name: Schema.optionalKey<Schema.String>;
    readonly displayName: Schema.optionalKey<Schema.String>;
    readonly userHandle: Schema.optionalKey<Schema.String>;
}>;
type WebAuthnAccount = typeof WebAuthnAccount.Type;
```

#### `Device.WebAuthnRequest`

```ts
const WebAuthnRequest: Schema.Struct<{
    readonly origin: Schema.NullOr<Schema.String>;
    readonly document: Schema.NullOr<Schema.String>;
    readonly relyingPartyId: Schema.String;
    readonly accounts: Schema.$Array<Schema.Struct<{
        readonly credentialId: Schema.String;
        readonly name: Schema.optionalKey<Schema.String>;
        readonly displayName: Schema.optionalKey<Schema.String>;
        readonly userHandle: Schema.optionalKey<Schema.String>;
    }>>;
}>;
type WebAuthnRequest = typeof WebAuthnRequest.Type;
```

### `Diagnostics`

#### `Diagnostics.BlockingEvent`

```ts
const BlockingEvent: Schema.TaggedStruct<"BlockingEvent", {
    readonly runtime: Schema.Literals<readonly ["main", "worker", "utility", "renderer", "unknown"]>;
    readonly threadId: Schema.Finite;
    readonly processId: Schema.optionalKey<Schema.Finite>;
    readonly runtimeId: Schema.String;
    readonly kind: Schema.Literals<readonly ["long-animation-frame", "long-task", "animation-frame-drop", "effect-turn", "event-loop"]>;
    readonly durationMs: Schema.Number;
    readonly blockingMs: Schema.optionalKey<Schema.Number>;
    readonly spanName: Schema.optionalKey<Schema.String>;
    readonly ownerId: Schema.optionalKey<Schema.String>;
    readonly binding: Schema.optionalKey<Schema.String>;
    readonly scriptUrl: Schema.optionalKey<Schema.String>;
    readonly invoker: Schema.optionalKey<Schema.String>;
}>;
type BlockingEvent = typeof BlockingEvent.Type;
```

#### `Diagnostics.BlockingKind`

```ts
const BlockingKind: Schema.Literals<readonly ["long-animation-frame", "long-task", "animation-frame-drop", "effect-turn", "event-loop"]>;
type BlockingKind = typeof BlockingKind.Type;
```

#### `Diagnostics.Collector`

```ts
type Collector = Effect.Success<ReturnType<typeof make>>;
```

#### `Diagnostics.Event`

```ts
const Event: Schema.Union<readonly [Schema.TaggedStruct<"OwnerStarted", {
    readonly runtime: Schema.Literals<readonly ["main", "worker", "utility", "renderer", "unknown"]>;
    readonly threadId: Schema.Finite;
    readonly processId: Schema.optionalKey<Schema.Finite>;
    readonly runtimeId: Schema.String;
    readonly ownerId: Schema.String;
}>, Schema.TaggedStruct<"OwnerClosed", {
    readonly ownerId: Schema.String;
    readonly reason: Schema.Literals<readonly ["scope-closed", "shutdown", "terminated", "exited", "startup-failed"]>;
    /** Absent when no process or thread exit code exists, such as after a fatal signal. */
    readonly exitCode: Schema.optionalKey<Schema.Int>;
    readonly crash: Schema.optionalKey<Schema.Literals<readonly ["uncaught-error", "fatal-error", "runtime-failure", "protocol-error", "signal", "nonzero-exit"]>>;
}>, Schema.TaggedStruct<"RuntimeClosed", {
    readonly runtimeId: Schema.String;
}>, Schema.TaggedStruct<"BindingOpened", {
    readonly runtime: Schema.Literals<readonly ["main", "worker", "utility", "renderer", "unknown"]>;
    readonly threadId: Schema.Finite;
    readonly processId: Schema.optionalKey<Schema.Finite>;
    readonly runtimeId: Schema.String;
    readonly bindingId: Schema.String;
    readonly slot: Schema.String;
    readonly ownerId: Schema.String;
}>, Schema.TaggedStruct<"BindingClosed", {
    readonly bindingId: Schema.String;
    readonly reason: Schema.Literals<readonly ["scope-closed", "navigation", "renderer-gone", "renderer-disconnected", "replaced"]>;
}>, Schema.TaggedStruct<"RequestStarted", {
    readonly ownerId: Schema.String;
    readonly clientId: Schema.Finite;
    readonly requestId: Schema.String;
    readonly procedure: Schema.String;
    readonly traceId: Schema.optionalKey<Schema.String>;
    readonly spanId: Schema.optionalKey<Schema.String>;
}>, Schema.TaggedStruct<"RequestEnded", {
    readonly ownerId: Schema.String;
    readonly clientId: Schema.Finite;
    readonly requestId: Schema.String;
    readonly outcome: Schema.Literals<readonly ["success", "failure", "interrupted", "disconnected"]>;
    readonly reason: Schema.String;
}>, Schema.TaggedStruct<"EventsDropped", {
    readonly ownerId: Schema.String;
    readonly count: Schema.Finite;
}>, Schema.TaggedStruct<"ResourceChanged", {
    readonly runtime: Schema.Literals<readonly ["main", "worker", "utility", "renderer", "unknown"]>;
    readonly threadId: Schema.Finite;
    readonly processId: Schema.optionalKey<Schema.Finite>;
    readonly runtimeId: Schema.String;
    readonly resourceId: Schema.String;
    readonly ownerId: Schema.String;
    readonly clientId: Schema.Finite;
    readonly state: Schema.Literals<readonly ["acquiring", "ready", "releasing"]>;
}>, Schema.TaggedStruct<"ResourceClosed", {
    readonly runtime: Schema.Literals<readonly ["main", "worker", "utility", "renderer", "unknown"]>;
    readonly threadId: Schema.Finite;
    readonly processId: Schema.optionalKey<Schema.Finite>;
    readonly runtimeId: Schema.String;
    readonly resourceId: Schema.String;
    readonly ownerId: Schema.String;
    readonly clientId: Schema.Finite;
    readonly outcome: Schema.Literals<readonly ["success", "failure", "interrupted", "disconnected"]>;
    readonly reason: Schema.String;
}>, Schema.TaggedStruct<"TransferProgress", {
    readonly runtime: Schema.Literals<readonly ["main", "worker", "utility", "renderer", "unknown"]>;
    readonly threadId: Schema.Finite;
    readonly processId: Schema.optionalKey<Schema.Finite>;
    readonly runtimeId: Schema.String;
    readonly ownerId: Schema.String;
    readonly clientId: Schema.Finite;
    readonly requestId: Schema.String;
    readonly frames: Schema.Int;
    readonly wireBytes: Schema.Int;
    readonly terminal: Schema.Boolean;
}>, Schema.TaggedStruct<"TraceSpan", {
    readonly runtime: Schema.Literals<readonly ["main", "worker", "utility", "renderer", "unknown"]>;
    readonly threadId: Schema.Finite;
    readonly processId: Schema.optionalKey<Schema.Finite>;
    readonly runtimeId: Schema.String;
    readonly traceId: Schema.String;
    readonly spanId: Schema.String;
    readonly parentId: Schema.optionalKey<Schema.String>;
    readonly name: Schema.String;
    readonly startTime: Schema.String;
    readonly endTime: Schema.optionalKey<Schema.String>;
    readonly outcome: Schema.Literals<readonly ["running", "success", "failure"]>;
    readonly ownerId: Schema.optionalKey<Schema.String>;
    readonly binding: Schema.optionalKey<Schema.String>;
}>, Schema.TaggedStruct<"TraceEvent", {
    readonly runtime: Schema.Literals<readonly ["main", "worker", "utility", "renderer", "unknown"]>;
    readonly threadId: Schema.Finite;
    readonly processId: Schema.optionalKey<Schema.Finite>;
    readonly runtimeId: Schema.String;
    readonly traceId: Schema.String;
    readonly spanId: Schema.String;
    readonly name: Schema.String;
    readonly time: Schema.String;
}>, Schema.TaggedStruct<"RuntimeSample", {
    readonly runtime: Schema.Literals<readonly ["main", "worker", "utility", "renderer", "unknown"]>;
    readonly threadId: Schema.Finite;
    readonly processId: Schema.optionalKey<Schema.Finite>;
    readonly runtimeId: Schema.String;
    readonly delayMs: Schema.Number;
    readonly intervalMs: Schema.Number;
}>, Schema.TaggedStruct<"QueueSample", {
    readonly runtime: Schema.Literals<readonly ["main", "worker", "utility", "renderer", "unknown"]>;
    readonly threadId: Schema.Finite;
    readonly processId: Schema.optionalKey<Schema.Finite>;
    readonly runtimeId: Schema.String;
    readonly queueId: Schema.String;
    readonly ownerId: Schema.optionalKey<Schema.String>;
    readonly kind: Schema.Literals<readonly ["rpc-server", "rpc-client"]>;
    readonly size: Schema.Number;
    readonly capacity: Schema.Number;
    readonly activeRequests: Schema.optionalKey<Schema.Number>;
}>, Schema.TaggedStruct<"QueueClosed", {
    readonly runtime: Schema.Literals<readonly ["main", "worker", "utility", "renderer", "unknown"]>;
    readonly threadId: Schema.Finite;
    readonly processId: Schema.optionalKey<Schema.Finite>;
    readonly runtimeId: Schema.String;
    readonly queueId: Schema.String;
}>, Schema.TaggedStruct<"BlockingEvent", {
    readonly runtime: Schema.Literals<readonly ["main", "worker", "utility", "renderer", "unknown"]>;
    readonly threadId: Schema.Finite;
    readonly processId: Schema.optionalKey<Schema.Finite>;
    readonly runtimeId: Schema.String;
    readonly kind: Schema.Literals<readonly ["long-animation-frame", "long-task", "animation-frame-drop", "effect-turn", "event-loop"]>;
    readonly durationMs: Schema.Number;
    readonly blockingMs: Schema.optionalKey<Schema.Number>;
    readonly spanName: Schema.optionalKey<Schema.String>;
    readonly ownerId: Schema.optionalKey<Schema.String>;
    readonly binding: Schema.optionalKey<Schema.String>;
    readonly scriptUrl: Schema.optionalKey<Schema.String>;
    readonly invoker: Schema.optionalKey<Schema.String>;
}>, Schema.TaggedStruct<"MemorySample", {
    readonly runtime: Schema.Literals<readonly ["main", "worker", "utility", "renderer", "unknown"]>;
    readonly threadId: Schema.Finite;
    readonly processId: Schema.optionalKey<Schema.Finite>;
    readonly runtimeId: Schema.String;
    readonly heapUsedBytes: Schema.Number;
    readonly heapTotalBytes: Schema.optionalKey<Schema.Number>;
    readonly rssBytes: Schema.optionalKey<Schema.Number>;
    readonly externalBytes: Schema.optionalKey<Schema.Number>;
    readonly arrayBuffersBytes: Schema.optionalKey<Schema.Number>;
}>]>;
type Event = typeof Event.Type;
```

#### `Diagnostics.HealthOptions`

```ts
interface HealthOptions {
  readonly intervalMs?: number;
  /** Emit a `BlockingEvent` when event-loop lag meets or exceeds this threshold (ms). */
  readonly blockingThresholdMs?: number;
  /** Interval between `MemorySample` emissions (ms, defaults to `intervalMs * 4`). */
  readonly memoryIntervalMs?: number;
}
```

#### `Diagnostics.instrument`

Opt-in trace observations, blocking-turn attribution, and scoped health sampling for one Effect runtime.

```ts
const instrument: <A, E, R>(program: Effect.Effect<A, E, R>, options?: InstrumentOptions) => Effect.Effect<A, E, R | Scope.Scope>;
```

#### `Diagnostics.InstrumentOptions`

```ts
type InstrumentOptions = HealthOptions;
```

#### `Diagnostics.make`

Scope this collector outside the resources it observes so their finalizers are recorded.

```ts
const make: (options?: {
    readonly capacity?: number;
    readonly tracing?: boolean;
}) => Effect.Effect<{
    layer: Layer.Layer<Sink, never, never>;
    snapshot: Effect.Effect<Snapshot, never, never>;
    changes: Stream.Stream<Record, never, never>;
}, never, Scope.Scope>;
```

#### `Diagnostics.MemorySample`

```ts
const MemorySample: Schema.TaggedStruct<"MemorySample", {
    readonly runtime: Schema.Literals<readonly ["main", "worker", "utility", "renderer", "unknown"]>;
    readonly threadId: Schema.Finite;
    readonly processId: Schema.optionalKey<Schema.Finite>;
    readonly runtimeId: Schema.String;
    readonly heapUsedBytes: Schema.Number;
    readonly heapTotalBytes: Schema.optionalKey<Schema.Number>;
    readonly rssBytes: Schema.optionalKey<Schema.Number>;
    readonly externalBytes: Schema.optionalKey<Schema.Number>;
    readonly arrayBuffersBytes: Schema.optionalKey<Schema.Number>;
}>;
type MemorySample = typeof MemorySample.Type;
```

#### `Diagnostics.Observation`

```ts
const Observation: Schema.Union<readonly [Schema.TaggedStruct<"TraceSpan", {
    readonly runtime: Schema.Literals<readonly ["main", "worker", "utility", "renderer", "unknown"]>;
    readonly threadId: Schema.Finite;
    readonly processId: Schema.optionalKey<Schema.Finite>;
    readonly runtimeId: Schema.String;
    readonly traceId: Schema.String;
    readonly spanId: Schema.String;
    readonly parentId: Schema.optionalKey<Schema.String>;
    readonly name: Schema.String;
    readonly startTime: Schema.String;
    readonly endTime: Schema.optionalKey<Schema.String>;
    readonly outcome: Schema.Literals<readonly ["running", "success", "failure"]>;
    readonly ownerId: Schema.optionalKey<Schema.String>;
    readonly binding: Schema.optionalKey<Schema.String>;
}>, Schema.TaggedStruct<"TraceEvent", {
    readonly runtime: Schema.Literals<readonly ["main", "worker", "utility", "renderer", "unknown"]>;
    readonly threadId: Schema.Finite;
    readonly processId: Schema.optionalKey<Schema.Finite>;
    readonly runtimeId: Schema.String;
    readonly traceId: Schema.String;
    readonly spanId: Schema.String;
    readonly name: Schema.String;
    readonly time: Schema.String;
}>, Schema.TaggedStruct<"RuntimeSample", {
    readonly runtime: Schema.Literals<readonly ["main", "worker", "utility", "renderer", "unknown"]>;
    readonly threadId: Schema.Finite;
    readonly processId: Schema.optionalKey<Schema.Finite>;
    readonly runtimeId: Schema.String;
    readonly delayMs: Schema.Number;
    readonly intervalMs: Schema.Number;
}>, Schema.TaggedStruct<"QueueSample", {
    readonly runtime: Schema.Literals<readonly ["main", "worker", "utility", "renderer", "unknown"]>;
    readonly threadId: Schema.Finite;
    readonly processId: Schema.optionalKey<Schema.Finite>;
    readonly runtimeId: Schema.String;
    readonly queueId: Schema.String;
    readonly ownerId: Schema.optionalKey<Schema.String>;
    readonly kind: Schema.Literals<readonly ["rpc-server", "rpc-client"]>;
    readonly size: Schema.Number;
    readonly capacity: Schema.Number;
    readonly activeRequests: Schema.optionalKey<Schema.Number>;
}>, Schema.TaggedStruct<"QueueClosed", {
    readonly runtime: Schema.Literals<readonly ["main", "worker", "utility", "renderer", "unknown"]>;
    readonly threadId: Schema.Finite;
    readonly processId: Schema.optionalKey<Schema.Finite>;
    readonly runtimeId: Schema.String;
    readonly queueId: Schema.String;
}>, Schema.TaggedStruct<"BlockingEvent", {
    readonly runtime: Schema.Literals<readonly ["main", "worker", "utility", "renderer", "unknown"]>;
    readonly threadId: Schema.Finite;
    readonly processId: Schema.optionalKey<Schema.Finite>;
    readonly runtimeId: Schema.String;
    readonly kind: Schema.Literals<readonly ["long-animation-frame", "long-task", "animation-frame-drop", "effect-turn", "event-loop"]>;
    readonly durationMs: Schema.Number;
    readonly blockingMs: Schema.optionalKey<Schema.Number>;
    readonly spanName: Schema.optionalKey<Schema.String>;
    readonly ownerId: Schema.optionalKey<Schema.String>;
    readonly binding: Schema.optionalKey<Schema.String>;
    readonly scriptUrl: Schema.optionalKey<Schema.String>;
    readonly invoker: Schema.optionalKey<Schema.String>;
}>, Schema.TaggedStruct<"MemorySample", {
    readonly runtime: Schema.Literals<readonly ["main", "worker", "utility", "renderer", "unknown"]>;
    readonly threadId: Schema.Finite;
    readonly processId: Schema.optionalKey<Schema.Finite>;
    readonly runtimeId: Schema.String;
    readonly heapUsedBytes: Schema.Number;
    readonly heapTotalBytes: Schema.optionalKey<Schema.Number>;
    readonly rssBytes: Schema.optionalKey<Schema.Number>;
    readonly externalBytes: Schema.optionalKey<Schema.Number>;
    readonly arrayBuffersBytes: Schema.optionalKey<Schema.Number>;
}>]>;
type Observation = typeof Observation.Type;
```

#### `Diagnostics.OwnerCrash`

Why an owner that had finished startup failed. Never carries the failure's message or stack.
A worker that runs out of memory reports `uncaught-error`. `signal` is a subprocess utility ended
by the operating system or another process, and `nonzero-exit` is any other unexplained failure.

```ts
const OwnerCrash: Schema.Literals<readonly ["uncaught-error", "fatal-error", "runtime-failure", "protocol-error", "signal", "nonzero-exit"]>;
type OwnerCrash = typeof OwnerCrash.Type;
```

#### `Diagnostics.Placement`

```ts
const Placement: Schema.Struct<{
    runtime: Schema.Literals<readonly ["main", "worker", "utility", "renderer", "unknown"]>;
    threadId: Schema.Finite;
    processId: Schema.optionalKey<Schema.Finite>;
    runtimeId: Schema.String;
}>;
type Placement = typeof Placement.Type;
```

#### `Diagnostics.QueueClosed`

```ts
const QueueClosed: Schema.TaggedStruct<"QueueClosed", {
    readonly runtime: Schema.Literals<readonly ["main", "worker", "utility", "renderer", "unknown"]>;
    readonly threadId: Schema.Finite;
    readonly processId: Schema.optionalKey<Schema.Finite>;
    readonly runtimeId: Schema.String;
    readonly queueId: Schema.String;
}>;
type QueueClosed = typeof QueueClosed.Type;
```

#### `Diagnostics.QueueSample`

```ts
const QueueSample: Schema.TaggedStruct<"QueueSample", {
    readonly runtime: Schema.Literals<readonly ["main", "worker", "utility", "renderer", "unknown"]>;
    readonly threadId: Schema.Finite;
    readonly processId: Schema.optionalKey<Schema.Finite>;
    readonly runtimeId: Schema.String;
    readonly queueId: Schema.String;
    readonly ownerId: Schema.optionalKey<Schema.String>;
    readonly kind: Schema.Literals<readonly ["rpc-server", "rpc-client"]>;
    readonly size: Schema.Number;
    readonly capacity: Schema.Number;
    readonly activeRequests: Schema.optionalKey<Schema.Number>;
}>;
type QueueSample = typeof QueueSample.Type;
```

#### `Diagnostics.Record`

```ts
interface Record {
  readonly sequence: number;
  readonly timestamp: number;
  readonly event: Event;
}
```

#### `Diagnostics.ResourceChanged`

```ts
const ResourceChanged: Schema.TaggedStruct<"ResourceChanged", {
    readonly runtime: Schema.Literals<readonly ["main", "worker", "utility", "renderer", "unknown"]>;
    readonly threadId: Schema.Finite;
    readonly processId: Schema.optionalKey<Schema.Finite>;
    readonly runtimeId: Schema.String;
    readonly resourceId: Schema.String;
    readonly ownerId: Schema.String;
    readonly clientId: Schema.Finite;
    readonly state: Schema.Literals<readonly ["acquiring", "ready", "releasing"]>;
}>;
type ResourceChanged = typeof ResourceChanged.Type;
```

#### `Diagnostics.ResourceClosed`

```ts
const ResourceClosed: Schema.TaggedStruct<"ResourceClosed", {
    readonly runtime: Schema.Literals<readonly ["main", "worker", "utility", "renderer", "unknown"]>;
    readonly threadId: Schema.Finite;
    readonly processId: Schema.optionalKey<Schema.Finite>;
    readonly runtimeId: Schema.String;
    readonly resourceId: Schema.String;
    readonly ownerId: Schema.String;
    readonly clientId: Schema.Finite;
    readonly outcome: Schema.Literals<readonly ["success", "failure", "interrupted", "disconnected"]>;
    readonly reason: Schema.String;
}>;
type ResourceClosed = typeof ResourceClosed.Type;
```

#### `Diagnostics.runtimeHealth`

Start a scoped event-loop lag, blocking, and memory sampler when diagnostics opted into tracing.

```ts
const health: (options?: HealthOptions) => Effect.Effect<void, never, Scope.Scope>;
export { health as runtimeHealth };
```

#### `Diagnostics.RuntimeSample`

```ts
const RuntimeSample: Schema.TaggedStruct<"RuntimeSample", {
    readonly runtime: Schema.Literals<readonly ["main", "worker", "utility", "renderer", "unknown"]>;
    readonly threadId: Schema.Finite;
    readonly processId: Schema.optionalKey<Schema.Finite>;
    readonly runtimeId: Schema.String;
    readonly delayMs: Schema.Number;
    readonly intervalMs: Schema.Number;
}>;
type RuntimeSample = typeof RuntimeSample.Type;
```

#### `Diagnostics.Snapshot`

```ts
interface Snapshot {
  readonly events: ReadonlyArray<Record>;
  readonly owners: ReadonlyArray<
    Extract<
      Event,
      {
        _tag: "OwnerStarted";
      }
    >
  >;
  readonly bindings: ReadonlyArray<
    Extract<
      Event,
      {
        _tag: "BindingOpened";
      }
    >
  >;
  readonly requests: ReadonlyArray<
    Extract<
      Event,
      {
        _tag: "RequestStarted";
      }
    >
  >;
  readonly resources: ReadonlyArray<ResourceChanged>;
  readonly transfers: ReadonlyArray<TransferProgress>;
  readonly dropped: number;
  /** Number of live resource records evicted from the bounded active map. */
  readonly resourceDropped: number;
  /** Number of live transfer records evicted from the bounded active map. */
  readonly transferDropped: number;
  readonly complete: boolean;
  readonly closed: boolean;
}
```

#### `Diagnostics.TraceEvent`

```ts
const TraceEvent: Schema.TaggedStruct<"TraceEvent", {
    readonly runtime: Schema.Literals<readonly ["main", "worker", "utility", "renderer", "unknown"]>;
    readonly threadId: Schema.Finite;
    readonly processId: Schema.optionalKey<Schema.Finite>;
    readonly runtimeId: Schema.String;
    readonly traceId: Schema.String;
    readonly spanId: Schema.String;
    readonly name: Schema.String;
    readonly time: Schema.String;
}>;
type TraceEvent = typeof TraceEvent.Type;
```

#### `Diagnostics.TraceSpan`

```ts
const TraceSpan: Schema.TaggedStruct<"TraceSpan", {
    readonly runtime: Schema.Literals<readonly ["main", "worker", "utility", "renderer", "unknown"]>;
    readonly threadId: Schema.Finite;
    readonly processId: Schema.optionalKey<Schema.Finite>;
    readonly runtimeId: Schema.String;
    readonly traceId: Schema.String;
    readonly spanId: Schema.String;
    readonly parentId: Schema.optionalKey<Schema.String>;
    readonly name: Schema.String;
    readonly startTime: Schema.String;
    readonly endTime: Schema.optionalKey<Schema.String>;
    readonly outcome: Schema.Literals<readonly ["running", "success", "failure"]>;
    readonly ownerId: Schema.optionalKey<Schema.String>;
    readonly binding: Schema.optionalKey<Schema.String>;
}>;
type TraceSpan = typeof TraceSpan.Type;
```

#### `Diagnostics.TransferProgress`

```ts
const TransferProgress: Schema.TaggedStruct<"TransferProgress", {
    readonly runtime: Schema.Literals<readonly ["main", "worker", "utility", "renderer", "unknown"]>;
    readonly threadId: Schema.Finite;
    readonly processId: Schema.optionalKey<Schema.Finite>;
    readonly runtimeId: Schema.String;
    readonly ownerId: Schema.String;
    readonly clientId: Schema.Finite;
    readonly requestId: Schema.String;
    readonly frames: Schema.Int;
    readonly wireBytes: Schema.Int;
    readonly terminal: Schema.Boolean;
}>;
type TransferProgress = typeof TransferProgress.Type;
```

### `Dialog`

#### `Dialog.FileFilter`

```ts
const FileFilter: Schema.Struct<{
    readonly name: Schema.String;
    readonly extensions: Schema.NonEmptyArray<Schema.String>;
}>;
type FileFilter = typeof FileFilter.Type;
```

#### `Dialog.MessageOptions`

```ts
const MessageOptions: Schema.Struct<{
    readonly message: Schema.String;
    readonly buttons: Schema.NonEmptyArray<Schema.String>;
    readonly type: Schema.optionalKey<Schema.Literals<readonly ["none", "info", "error", "question", "warning"]>>;
    readonly title: Schema.optionalKey<Schema.String>;
    readonly detail: Schema.optionalKey<Schema.String>;
    readonly defaultId: Schema.optionalKey<Schema.Finite>;
    readonly cancelId: Schema.optionalKey<Schema.Finite>;
    readonly checkbox: Schema.optionalKey<Schema.Struct<{
        readonly label: Schema.String;
        readonly checked: Schema.optionalKey<Schema.Boolean>;
    }>>;
    readonly noLink: Schema.optionalKey<Schema.Boolean>;
    readonly normalizeAccessKeys: Schema.optionalKey<Schema.Boolean>;
}>;
type MessageOptions = typeof MessageOptions.Type;
```

#### `Dialog.MessageResult`

```ts
const MessageResult: Schema.Struct<{
    readonly response: Schema.Finite;
    readonly checkboxChecked: Schema.Boolean;
}>;
type MessageResult = typeof MessageResult.Type;
```

#### `Dialog.OpenOptions`

```ts
const OpenOptions: Schema.Union<readonly [Schema.Struct<{
    readonly title: Schema.optionalKey<Schema.String>;
    readonly defaultPath: Schema.optionalKey<Schema.String>;
    readonly buttonLabel: Schema.optionalKey<Schema.String>;
    readonly multiple: Schema.optionalKey<Schema.Boolean>;
    readonly mode: Schema.Literal<"file">;
    readonly filters: Schema.optionalKey<Schema.NonEmptyArray<Schema.Struct<{
        readonly name: Schema.String;
        readonly extensions: Schema.NonEmptyArray<Schema.String>;
    }>>>;
    readonly properties: Schema.optionalKey<Schema.$Array<Schema.Literals<readonly ["showHiddenFiles", "createDirectory", "promptToCreate", "noResolveAliases", "treatPackageAsDirectory", "dontAddToRecent"]>>>;
}>, Schema.Struct<{
    readonly title: Schema.optionalKey<Schema.String>;
    readonly defaultPath: Schema.optionalKey<Schema.String>;
    readonly buttonLabel: Schema.optionalKey<Schema.String>;
    readonly multiple: Schema.optionalKey<Schema.Boolean>;
    readonly mode: Schema.Literal<"directory">;
    readonly properties: Schema.optionalKey<Schema.$Array<Schema.Literals<readonly ["showHiddenFiles", "createDirectory", "promptToCreate", "noResolveAliases", "treatPackageAsDirectory", "dontAddToRecent"]>>>;
}>]>;
type OpenOptions = typeof OpenOptions.Type;
```

#### `Dialog.OpenProperty`

Electron's own open dialog flags, minus `openFile`/`openDirectory`/`multiSelections` — `mode`
and `multiple` already model those, and a caller repeating them here could contradict the
selection mode `OpenOptions`'s own shape enforces.

```ts
const OpenProperty: Schema.Literals<readonly ["showHiddenFiles", "createDirectory", "promptToCreate", "noResolveAliases", "treatPackageAsDirectory", "dontAddToRecent"]>;
type OpenProperty = typeof OpenProperty.Type;
```

#### `Dialog.OpenResult`

```ts
const OpenResult: Schema.Union<readonly [Schema.Struct<{
    readonly kind: Schema.Literal<"canceled">;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"selected">;
    readonly paths: Schema.NonEmptyArray<Schema.String>;
}>]>;
type OpenResult = typeof OpenResult.Type;
```

#### `Dialog.SaveOptions`

`properties` forwards verbatim to Electron; absent, `save` requests overwrite confirmation by
default while keeping `SaveOptions.properties` equal to what the caller wrote (`undefined` included).

```ts
const SaveOptions: Schema.Struct<{
    readonly title: Schema.optionalKey<Schema.String>;
    readonly defaultPath: Schema.optionalKey<Schema.String>;
    readonly buttonLabel: Schema.optionalKey<Schema.String>;
    readonly filters: Schema.optionalKey<Schema.NonEmptyArray<Schema.Struct<{
        readonly name: Schema.String;
        readonly extensions: Schema.NonEmptyArray<Schema.String>;
    }>>>;
    readonly properties: Schema.optionalKey<Schema.$Array<Schema.Literals<readonly ["showHiddenFiles", "createDirectory", "treatPackageAsDirectory", "showOverwriteConfirmation", "dontAddToRecent"]>>>;
}>;
type SaveOptions = typeof SaveOptions.Type;
```

#### `Dialog.SaveProperty`

Electron's own save dialog flags, minus `showOverwriteConfirmation`'s implicit default (see
`SaveOptions.properties`) and every flag that names a mode or multiplicity `SaveOptions` already
models structurally.

```ts
const SaveProperty: Schema.Literals<readonly ["showHiddenFiles", "createDirectory", "treatPackageAsDirectory", "showOverwriteConfirmation", "dontAddToRecent"]>;
type SaveProperty = typeof SaveProperty.Type;
```

#### `Dialog.SaveResult`

```ts
const SaveResult: Schema.Union<readonly [Schema.Struct<{
    readonly kind: Schema.Literal<"canceled">;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"selected">;
    readonly path: Schema.String;
}>]>;
type SaveResult = typeof SaveResult.Type;
```

### `Download`

#### `Download.Decision`

What happens to an offered download: `deny` cancels it, `save` writes to a path without a
dialog, and `prompt` lets Electron show its save dialog, with these options when given.

```ts
const Decision: Schema.Union<readonly [Schema.Struct<{
    readonly kind: Schema.Literal<"deny">;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"save">;
    readonly path: Schema.String;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"prompt">;
    readonly dialog: Schema.optionalKey<Schema.Struct<{
        readonly title: Schema.optionalKey<Schema.String>;
        readonly defaultPath: Schema.optionalKey<Schema.String>;
        readonly buttonLabel: Schema.optionalKey<Schema.String>;
        readonly filters: Schema.optionalKey<Schema.NonEmptyArray<Schema.Struct<{
            readonly name: Schema.String;
            readonly extensions: Schema.NonEmptyArray<Schema.String>;
        }>>>;
        readonly properties: Schema.optionalKey<Schema.$Array<Schema.Literals<readonly ["showHiddenFiles", "createDirectory", "treatPackageAsDirectory", "showOverwriteConfirmation", "dontAddToRecent"]>>>;
    }>>;
}>]>;
type Decision = typeof Decision.Type;
```

#### `Download.Details`

What a download knows about its file and its response: where it is being saved, when it started
and ended (seconds since the epoch; `endTime` is zero until it ends), and the validators a
server needs to resume it. `savePath` is empty until a path is chosen.

```ts
const Details: Schema.Struct<{
    readonly savePath: Schema.String;
    readonly startTime: Schema.Finite;
    readonly endTime: Schema.Finite;
    readonly eTag: Schema.String;
    readonly lastModified: Schema.String;
    /** The origin of the document that started the download; empty when none did. */
    readonly initiatorOrigin: Schema.String;
}>;
type Details = typeof Details.Type;
```

#### `Download.Handle`

```ts
interface Handle {
  readonly snapshot: Effect.Effect<State, SewedError, MainContext>;
  /** The file and response facts of the download; see {@link Details}. */
  readonly details: Effect.Effect<Details, SewedError, MainContext>;
  readonly progress: Stream.Stream<State, SewedError, MainContext>;
  readonly awaitDone: Effect.Effect<Outcome, SewedError, MainContext>;
  readonly pause: Effect.Effect<void, SewedError, MainContext>;
  readonly resume: Effect.Effect<void, SewedError, MainContext>;
  readonly cancel: Effect.Effect<void, SewedError, MainContext>;
}
```

#### `Download.Offer`

A download a document started; `sourceId` names the Sewed window, view, or guest that started it.

```ts
const Offer: Schema.Struct<{
    readonly url: Schema.String;
    readonly filename: Schema.String;
    readonly mimeType: Schema.String;
    readonly totalBytes: Schema.Finite;
    readonly sourceId: Schema.String;
    /** Every URL the request passed through, the first being the one asked for and the last `url`. */
    readonly urlChain: Schema.$Array<Schema.String>;
    /** Whether a user gesture started the download, as opposed to the page on its own. */
    readonly userGesture: Schema.Boolean;
    /** The response's `Content-Disposition` header, empty when it sent none. */
    readonly contentDisposition: Schema.String;
}>;
type Offer = typeof Offer.Type;
```

#### `Download.Options`

```ts
const Options: Schema.Struct<{
    readonly url: Schema.String;
    readonly savePath: Schema.String;
    readonly headers: Schema.optionalKey<Schema.$Record<Schema.String, Schema.String>>;
}>;
type Options = typeof Options.Type;
```

#### `Download.Outcome`

```ts
const Outcome: Schema.Union<readonly [Schema.Struct<{
    readonly kind: Schema.Literal<"completed">;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"cancelled">;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"interrupted">;
}>]>;
type Outcome = typeof Outcome.Type;
```

#### `Download.Resume`

A download interrupted in an earlier run, described well enough to continue it: the partial
file at `path`, the URLs it came through, how many bytes are there (`offset`) and how many the
whole file has (`length`), and the validators the server sent.

```ts
const Resume: Schema.Struct<{
    readonly path: Schema.String;
    readonly urlChain: Schema.NonEmptyArray<Schema.String>;
    readonly mimeType: Schema.optionalKey<Schema.String>;
    readonly offset: Schema.Int;
    readonly length: Schema.Int;
    readonly lastModified: Schema.optionalKey<Schema.String>;
    readonly eTag: Schema.optionalKey<Schema.String>;
    readonly startTime: Schema.optionalKey<Schema.Finite>;
}>;
type Resume = typeof Resume.Type;
```

#### `Download.State`

```ts
const State: Schema.Union<readonly [Schema.Struct<{
    readonly receivedBytes: Schema.Finite;
    readonly totalBytes: Schema.Finite;
    readonly percent: Schema.Finite;
    readonly currentBytesPerSecond: Schema.Finite;
    readonly canResume: Schema.Boolean;
    readonly paused: Schema.Boolean;
    readonly status: Schema.Literal<"pending">;
}>, Schema.Struct<{
    readonly receivedBytes: Schema.Finite;
    readonly totalBytes: Schema.Finite;
    readonly percent: Schema.Finite;
    readonly currentBytesPerSecond: Schema.Finite;
    readonly canResume: Schema.Boolean;
    readonly paused: Schema.Boolean;
    readonly status: Schema.Literal<"active">;
    readonly phase: Schema.Literals<readonly ["progressing", "interrupted"]>;
}>, Schema.Struct<{
    readonly receivedBytes: Schema.Finite;
    readonly totalBytes: Schema.Finite;
    readonly percent: Schema.Finite;
    readonly currentBytesPerSecond: Schema.Finite;
    readonly canResume: Schema.Boolean;
    readonly paused: Schema.Boolean;
    readonly status: Schema.Literal<"terminal">;
    readonly outcome: Schema.Literals<readonly ["completed", "cancelled", "interrupted"]>;
}>]>;
type State = typeof State.Type;
```

### `ElectrobunContext`

```ts
class ElectrobunContext extends ElectrobunContext_base {}
```

### `ElectronContext`

```ts
class ElectronContext extends ElectronContext_base {}
```

### `Extension`

#### `Extension.Event`

An extension loaded into, ready in, or unloaded from a session.

```ts
const Event: Schema.Struct<{
    readonly kind: Schema.Literals<readonly ["loaded", "ready", "unloaded"]>;
    readonly extension: Schema.Struct<{
        readonly id: Schema.String;
        readonly name: Schema.String;
        readonly version: Schema.String;
        readonly url: Schema.String;
    }>;
}>;
type Event = typeof Event.Type;
```

#### `Extension.Info`

```ts
const Info: Schema.Struct<{
    readonly id: Schema.String;
    readonly name: Schema.String;
    readonly version: Schema.String;
    readonly url: Schema.String;
}>;
type Info = typeof Info.Type;
```

#### `Extension.Options`

```ts
const Options: Schema.Struct<{
    readonly allowFileAccess: Schema.optionalKey<Schema.Boolean>;
}>;
type Options = typeof Options.Type;
```

### `GlobalShortcut`

#### `GlobalShortcut.Accelerator`

```ts
const Accelerator: Schema.String;
type Accelerator = typeof Accelerator.Type;
```

### `GuestView`

#### `GuestView.capability`

A guest's hosted tab as one capability. Like a window's controls, it belongs to an owner:
`GuestView.native(guest, policy)` in `@sewed/core/main` carries the host policy for one acquired view,
and `Capability.client` reaches it from a document. The policy still decides `navigate` and
`capture`; everything else on the protocol is always served.

```ts
const capability: Capability.Capability<Rpc.Rpc<"back", Schema.Void, Schema.Union<readonly [Schema.Struct<{
    readonly status: Schema.Literal<"ready">;
    readonly url: Schema.String;
    readonly processId: Schema.Finite;
    readonly httpStatus: Schema.Finite;
}>, Schema.Struct<{
    readonly status: Schema.Literal<"failed">;
    readonly url: Schema.String;
    readonly code: Schema.Finite;
    readonly description: Schema.String;
}>]>, typeof SewedError, never, never> | Rpc.Rpc<"capture", Schema.Struct<{
    readonly rect: Schema.optionalKey<Schema.Struct<{
        readonly x: Schema.Finite;
        readonly y: Schema.Finite;
        readonly width: Schema.Finite;
        readonly height: Schema.Finite;
    }>>;
    readonly stayHidden: Schema.optionalKey<Schema.Boolean>;
    readonly stayAwake: Schema.optionalKey<Schema.Boolean>;
}>, Schema.Struct<{
    readonly bytes: Binary.Bytes;
    readonly width: Schema.Finite;
    readonly height: Schema.Finite;
    readonly scaleFactor: Schema.Finite;
}>, typeof SewedError, never, never> | Rpc.Rpc<"find", Schema.Struct<{
    text: Schema.String;
    options: Schema.optionalKey<Schema.Struct<{
        readonly forward: Schema.optionalKey<Schema.Boolean>;
        readonly matchCase: Schema.optionalKey<Schema.Boolean>;
    }>>;
}>, RpcSchema.Stream<Schema.Struct<{
    readonly activeMatchOrdinal: Schema.Int;
    readonly matches: Schema.Int;
    readonly selectionArea: Schema.Struct<{
        readonly x: Schema.Finite;
        readonly y: Schema.Finite;
        readonly width: Schema.Finite;
        readonly height: Schema.Finite;
    }>;
    readonly finalUpdate: Schema.Boolean;
}>, typeof SewedError>, Schema.Never, never, never> | Rpc.Rpc<"findNext", Schema.Struct<{
    forward: Schema.Boolean;
}>, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"focus", Schema.Void, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"forward", Schema.Void, Schema.Union<readonly [Schema.Struct<{
    readonly status: Schema.Literal<"ready">;
    readonly url: Schema.String;
    readonly processId: Schema.Finite;
    readonly httpStatus: Schema.Finite;
}>, Schema.Struct<{
    readonly status: Schema.Literal<"failed">;
    readonly url: Schema.String;
    readonly code: Schema.Finite;
    readonly description: Schema.String;
}>]>, typeof SewedError, never, never> | Rpc.Rpc<"history", Schema.Void, RpcSchema.Stream<Schema.Struct<{
    readonly index: Schema.Int;
    readonly entries: Schema.$Array<Schema.Struct<{
        readonly url: Schema.String;
        readonly title: Schema.String;
    }>>;
    readonly canGoBack: Schema.Boolean;
    readonly canGoForward: Schema.Boolean;
}>, typeof SewedError>, Schema.Never, never, never> | Rpc.Rpc<"navigate", Schema.Struct<{
    url: Schema.String;
}>, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"setZoom", Schema.Struct<{
    factor: Schema.Finite;
}>, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"state", Schema.Void, RpcSchema.Stream<Schema.Union<readonly [Schema.Struct<{
    readonly status: Schema.Literal<"idle">;
}>, Schema.Struct<{
    readonly status: Schema.Literal<"loading">;
    readonly url: Schema.String;
}>, Schema.Struct<{
    readonly status: Schema.Literal<"ready">;
    readonly url: Schema.String;
    readonly processId: Schema.Finite;
    readonly httpStatus: Schema.Finite;
}>, Schema.Struct<{
    readonly status: Schema.Literal<"failed">;
    readonly url: Schema.String;
    readonly code: Schema.Finite;
    readonly description: Schema.String;
}>, Schema.Struct<{
    readonly status: Schema.Literal<"gone">;
    readonly reason: Schema.String;
    readonly exitCode: Schema.Finite;
}>]>, typeof SewedError>, Schema.Never, never, never> | Rpc.Rpc<"stopFind", Schema.Struct<{
    action: Schema.Literals<readonly ["clearSelection", "keepSelection", "activateSelection"]>;
}>, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"zoom", Schema.Void, RpcSchema.Stream<Schema.Struct<{
    readonly factor: Schema.Finite;
}>, typeof SewedError>, Schema.Never, never, never>, "sewed/binding/guest-tab">;
```

#### `GuestView.Handle`

A view that hosts a page the application does not own: no preload, no bridge, no bindings.

```ts
interface Handle<
  A extends AutomationDeclaration = Record<never, never>,
  Core = unknown,
  Popup = unknown,
> extends Attachable {
  readonly id: string;
  readonly webContents: Core;
  readonly navigate: (url: string) => Effect.Effect<void, SewedError, MainContext>;
  readonly blocked: Stream.Stream<Blocked, SewedError, MainContext>;
  /** The downloads this guest's page started and a decider accepted; a denied one never appears here. */
  readonly downloads: Stream.Stream<DownloadHandle, SewedError, MainContext>;
  /**
   * The windows this guest's page opens with `window.open`, each as an owned handle. None opens
   * unless a `Decidables.WebContents.Popup` decider on `webContents` allows it.
   */
  readonly popups: Stream.Stream<Popup, SewedError, MainContext>;
  readonly automation: AutomationOf<A>;
  readonly close: Effect.Effect<void, SewedError, MainContext>;
  readonly awaitClosed: Effect.Effect<void, never, MainContext>;
}
```

#### `GuestView.HostPolicy`

What this capability serves beyond state, focus, zoom, find, and history.

```ts
const HostPolicy: Schema.Struct<{
    readonly navigate: Schema.Boolean;
    readonly capture: Schema.Boolean;
}>;
type HostPolicy = typeof HostPolicy.Type;
```

#### `GuestView.InputPolicy`

Whether keyboard and mouse input reaches the guest page.

```ts
const InputPolicy: Schema.Literals<readonly ["allow", "block"]>;
type InputPolicy = typeof InputPolicy.Type;
```

#### `GuestView.Options`

```ts
interface Options<A extends AutomationDeclaration> extends Omit<Settings, "automation"> {
  readonly session?: SessionHandle;
  readonly automation?: A;
}
```

#### `GuestView.protocol`

```ts
const protocol: RpcGroup.RpcGroup<Rpc.Rpc<"back", Schema.Void, Schema.Union<readonly [Schema.Struct<{
    readonly status: Schema.Literal<"ready">;
    readonly url: Schema.String;
    readonly processId: Schema.Finite;
    readonly httpStatus: Schema.Finite;
}>, Schema.Struct<{
    readonly status: Schema.Literal<"failed">;
    readonly url: Schema.String;
    readonly code: Schema.Finite;
    readonly description: Schema.String;
}>]>, typeof SewedError, never, never> | Rpc.Rpc<"capture", Schema.Struct<{
    readonly rect: Schema.optionalKey<Schema.Struct<{
        readonly x: Schema.Finite;
        readonly y: Schema.Finite;
        readonly width: Schema.Finite;
        readonly height: Schema.Finite;
    }>>;
    readonly stayHidden: Schema.optionalKey<Schema.Boolean>;
    readonly stayAwake: Schema.optionalKey<Schema.Boolean>;
}>, Schema.Struct<{
    readonly bytes: Binary.Bytes;
    readonly width: Schema.Finite;
    readonly height: Schema.Finite;
    readonly scaleFactor: Schema.Finite;
}>, typeof SewedError, never, never> | Rpc.Rpc<"find", Schema.Struct<{
    text: Schema.String;
    options: Schema.optionalKey<Schema.Struct<{
        readonly forward: Schema.optionalKey<Schema.Boolean>;
        readonly matchCase: Schema.optionalKey<Schema.Boolean>;
    }>>;
}>, RpcSchema.Stream<Schema.Struct<{
    readonly activeMatchOrdinal: Schema.Int;
    readonly matches: Schema.Int;
    readonly selectionArea: Schema.Struct<{
        readonly x: Schema.Finite;
        readonly y: Schema.Finite;
        readonly width: Schema.Finite;
        readonly height: Schema.Finite;
    }>;
    readonly finalUpdate: Schema.Boolean;
}>, typeof SewedError>, Schema.Never, never, never> | Rpc.Rpc<"findNext", Schema.Struct<{
    forward: Schema.Boolean;
}>, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"focus", Schema.Void, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"forward", Schema.Void, Schema.Union<readonly [Schema.Struct<{
    readonly status: Schema.Literal<"ready">;
    readonly url: Schema.String;
    readonly processId: Schema.Finite;
    readonly httpStatus: Schema.Finite;
}>, Schema.Struct<{
    readonly status: Schema.Literal<"failed">;
    readonly url: Schema.String;
    readonly code: Schema.Finite;
    readonly description: Schema.String;
}>]>, typeof SewedError, never, never> | Rpc.Rpc<"history", Schema.Void, RpcSchema.Stream<Schema.Struct<{
    readonly index: Schema.Int;
    readonly entries: Schema.$Array<Schema.Struct<{
        readonly url: Schema.String;
        readonly title: Schema.String;
    }>>;
    readonly canGoBack: Schema.Boolean;
    readonly canGoForward: Schema.Boolean;
}>, typeof SewedError>, Schema.Never, never, never> | Rpc.Rpc<"navigate", Schema.Struct<{
    url: Schema.String;
}>, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"setZoom", Schema.Struct<{
    factor: Schema.Finite;
}>, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"state", Schema.Void, RpcSchema.Stream<Schema.Union<readonly [Schema.Struct<{
    readonly status: Schema.Literal<"idle">;
}>, Schema.Struct<{
    readonly status: Schema.Literal<"loading">;
    readonly url: Schema.String;
}>, Schema.Struct<{
    readonly status: Schema.Literal<"ready">;
    readonly url: Schema.String;
    readonly processId: Schema.Finite;
    readonly httpStatus: Schema.Finite;
}>, Schema.Struct<{
    readonly status: Schema.Literal<"failed">;
    readonly url: Schema.String;
    readonly code: Schema.Finite;
    readonly description: Schema.String;
}>, Schema.Struct<{
    readonly status: Schema.Literal<"gone">;
    readonly reason: Schema.String;
    readonly exitCode: Schema.Finite;
}>]>, typeof SewedError>, Schema.Never, never, never> | Rpc.Rpc<"stopFind", Schema.Struct<{
    action: Schema.Literals<readonly ["clearSelection", "keepSelection", "activateSelection"]>;
}>, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"zoom", Schema.Void, RpcSchema.Stream<Schema.Struct<{
    readonly factor: Schema.Finite;
}>, typeof SewedError>, Schema.Never, never, never>>;
```

#### `GuestView.Settings`

```ts
const Settings: Schema.Struct<{
    readonly navigation: Schema.$Array<Schema.Union<readonly [Schema.Union<readonly [Schema.Struct<{
        readonly kind: Schema.Literal<"origin">;
        readonly origin: Schema.String;
    }>, Schema.Struct<{
        readonly kind: Schema.Literal<"document">;
        readonly url: Schema.String;
    }>]>, Schema.String]>>;
    readonly webRtc: Schema.optionalKey<Schema.Literals<readonly ["default", "publicInterfaceOnly", "disableNonProxiedUdp"]>>;
    readonly input: Schema.optionalKey<Schema.Literals<readonly ["allow", "block"]>>;
    readonly backgroundThrottling: Schema.optionalKey<Schema.Boolean>;
    readonly automation: Schema.optionalKey<Schema.Struct<{
        readonly evaluate: Schema.optionalKey<Schema.Literal<true>>;
        readonly devtools: Schema.optionalKey<Schema.NonEmptyArray<Schema.String>>;
        readonly input: Schema.optionalKey<Schema.Literal<true>>;
    }>>;
}>;
type Settings = typeof Settings.Type;
```

#### `GuestView.WebRtcPolicy`

```ts
const WebRtcPolicy: Schema.Literals<readonly ["default", "publicInterfaceOnly", "disableNonProxiedUdp"]>;
type WebRtcPolicy = typeof WebRtcPolicy.Type;
```

### `Image`

#### `Image.aspectRatio`

A bitmap's width over its height.

```ts
const aspectRatio: (bitmap: Bitmap) => number;
```

#### `Image.Bitmap`

A decoded bitmap: BGRA, 4 bytes per pixel, row-major, premultiplied by alpha, exactly as
Electron's `nativeImage.toBitmap` lays them out — a color channel above a pixel's own alpha
comes back clamped down to it (a hand-built `[200, 100, 50, 128]` BGRA pixel round-trips
through `toBitmap`/`createFromBitmap` as `[128, 100, 50, 128]`). `compose` only ever copies
bytes, never blends them, so this bites a consumer who hand-builds a translucent bitmap and
later decodes it back through `nativeImage`, not `compose` itself. `bytes.byteLength` must
equal `width * height * 4`; nothing else about the pixel format is checked here, and nothing
here touches Electron — a `Bitmap` is inert data a test can build by hand.

```ts
const Bitmap: Schema.Struct<{
    readonly width: Schema.Int;
    readonly height: Schema.Int;
    readonly bytes: Bytes;
}>;
type Bitmap = typeof Bitmap.Type;
```

#### `Image.compose`

Copies each layer's pixels onto a copy of `base` at its pixel offset, clipping whatever falls
outside the base's own edges; layers apply in order, so a later one overwrites an earlier one
where they overlap. Pure arithmetic over BGRA bytes: no Electron, no blend modes, no rotation,
no crop — the consumer's need is a composite screenshot, one capture laid over another.

`base` and every layer's `bitmap` are validated against `Bitmap` first, so a wrong byte length
fails `Protocol` naming it rather than reading past the end of a buffer. An empty layer list
still returns a copy of `base`, never the same object.

```ts
const compose: (base: Bitmap, layers: ReadonlyArray<Layer>) => Bitmap;
```

#### `Image.crop`

The part of `bitmap` inside `area`, as a new bitmap. An area that reaches past an edge fails
`Protocol`: a crop that silently came back smaller than asked would misplace everything laid
out against it.

```ts
const crop: (bitmap: Bitmap, area: {
    readonly x: number;
    readonly y: number;
    readonly width: number;
    readonly height: number;
}) => Bitmap;
```

#### `Image.Layer`

One bitmap placed at a pixel offset onto a base; `compose` clips it at the base's own edges.

```ts
const Layer: Schema.Struct<{
    readonly bitmap: Schema.Struct<{
        readonly width: Schema.Int;
        readonly height: Schema.Int;
        readonly bytes: Bytes;
    }>;
    readonly x: Schema.Int;
    readonly y: Schema.Int;
}>;
type Layer = typeof Layer.Type;
```

#### `Image.Scaled`

One image given as several encodings of itself, one per display scale factor, so a display at
2x gets the sharp one. `bytes` is an encoded image (PNG or JPEG). A path needs none of this:
Electron already reads `icon@2x.png` beside `icon.png`.

```ts
const Scaled: Schema.Struct<{
    readonly representations: Schema.NonEmptyArray<Schema.Struct<{
        readonly scaleFactor: Schema.Finite;
        readonly bytes: Bytes;
    }>>;
}>;
type Scaled = typeof Scaled.Type;
```

#### `Image.Source`

```ts
const Source: Schema.Union<readonly [Schema.String, Bytes, Schema.Struct<{
    readonly representations: Schema.NonEmptyArray<Schema.Struct<{
        readonly scaleFactor: Schema.Finite;
        readonly bytes: Bytes;
    }>>;
}>]>;
type Source = typeof Source.Type;
```

### `InAppPurchase`

#### `InAppPurchase.Product`

```ts
const Product: Schema.Struct<{
    readonly productIdentifier: Schema.String;
    readonly localizedTitle: Schema.String;
    readonly localizedDescription: Schema.String;
    readonly price: Schema.Finite;
    readonly formattedPrice: Schema.String;
    readonly currencyCode: Schema.String;
    readonly isDownloadable: Schema.Boolean;
}>;
type Product = typeof Product.Type;
```

#### `InAppPurchase.Quantity`

```ts
const Quantity: Schema.Int;
```

#### `InAppPurchase.Transaction`

```ts
const Transaction: Schema.Struct<{
    readonly transactionIdentifier: Schema.String;
    readonly originalTransactionIdentifier: Schema.String;
    readonly transactionDate: Schema.String;
    readonly transactionState: Schema.Literals<readonly ["purchasing", "purchased", "failed", "restored", "deferred"]>;
    readonly errorCode: Schema.Finite;
    readonly errorMessage: Schema.String;
    readonly productIdentifier: Schema.String;
    readonly quantity: Schema.Finite;
}>;
type Transaction = typeof Transaction.Type;
```

#### `InAppPurchase.TransactionState`

```ts
const TransactionState: Schema.Literals<readonly ["purchasing", "purchased", "failed", "restored", "deferred"]>;
type TransactionState = typeof TransactionState.Type;
```

### `Launch`

#### `Launch.Request`

How this process was launched: its own arguments, or a file or URL the platform handed it.

```ts
const Request: Schema.Union<readonly [Schema.Struct<{
    readonly kind: Schema.Literal<"initial">;
    readonly arguments: Schema.$Array<Schema.String>;
    readonly workingDirectory: Schema.String;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"file">;
    readonly path: Schema.String;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"url">;
    readonly url: Schema.String;
}>]>;
type Request = typeof Request.Type;
```

#### `Launch.SecondInstance`

A later launch of the application while this process holds the single-instance lock: the other
process's arguments and working directory, and the JSON `data` it claimed with (`null` when it
claimed with none). Delivered on `App.Instance`'s `launches`, never on `App.launches`.

```ts
const SecondInstance: Schema.Struct<{
    readonly arguments: Schema.$Array<Schema.String>;
    readonly workingDirectory: Schema.String;
    readonly additionalData: Schema.Codec<Schema.Json, Schema.Json, never, never>;
}>;
type SecondInstance = typeof SecondInstance.Type;
```

### `MainContext`

```ts
class MainContext extends MainContext_base {}
```

### `Menu`

#### `Menu.ApplicationItem`

```ts
const ApplicationItem: Schema.Union<readonly [Schema.Struct<{
    readonly id: Schema.String;
    readonly label: Schema.String;
    readonly enabled: Schema.optionalKey<Schema.Boolean>;
    readonly sublabel: Schema.optionalKey<Schema.String>;
    readonly toolTip: Schema.optionalKey<Schema.String>;
    readonly registerAccelerator: Schema.optionalKey<Schema.Boolean>;
    readonly badge: Schema.optionalKey<Schema.Union<readonly [Schema.Struct<{
        readonly type: Schema.Literals<readonly ["alerts", "updates", "new-items"]>;
        readonly count: Schema.Int;
    }>, Schema.Struct<{
        readonly type: Schema.Literal<"none">;
        readonly content: Schema.String;
    }>]>>;
    readonly kind: Schema.Literal<"command">;
    readonly accelerator: Schema.optionalKey<Schema.String>;
}>, Schema.Struct<{
    readonly id: Schema.String;
    readonly label: Schema.String;
    readonly enabled: Schema.optionalKey<Schema.Boolean>;
    readonly sublabel: Schema.optionalKey<Schema.String>;
    readonly toolTip: Schema.optionalKey<Schema.String>;
    readonly registerAccelerator: Schema.optionalKey<Schema.Boolean>;
    readonly badge: Schema.optionalKey<Schema.Union<readonly [Schema.Struct<{
        readonly type: Schema.Literals<readonly ["alerts", "updates", "new-items"]>;
        readonly count: Schema.Int;
    }>, Schema.Struct<{
        readonly type: Schema.Literal<"none">;
        readonly content: Schema.String;
    }>]>>;
    readonly kind: Schema.Literal<"checkbox">;
    readonly checked: Schema.Boolean;
    readonly accelerator: Schema.optionalKey<Schema.String>;
}>, Schema.Struct<{
    readonly id: Schema.String;
    readonly label: Schema.String;
    readonly enabled: Schema.optionalKey<Schema.Boolean>;
    readonly sublabel: Schema.optionalKey<Schema.String>;
    readonly toolTip: Schema.optionalKey<Schema.String>;
    readonly registerAccelerator: Schema.optionalKey<Schema.Boolean>;
    readonly badge: Schema.optionalKey<Schema.Union<readonly [Schema.Struct<{
        readonly type: Schema.Literals<readonly ["alerts", "updates", "new-items"]>;
        readonly count: Schema.Int;
    }>, Schema.Struct<{
        readonly type: Schema.Literal<"none">;
        readonly content: Schema.String;
    }>]>>;
    readonly kind: Schema.Literal<"radio">;
    readonly checked: Schema.Boolean;
    readonly accelerator: Schema.optionalKey<Schema.String>;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"separator">;
}>, Schema.Codec<ApplicationSubmenu, ApplicationSubmenu, never, never>, Schema.Struct<{
    readonly kind: Schema.Literal<"role">;
    readonly role: Schema.Literals<readonly ["appMenu", "fileMenu", "editMenu", "viewMenu", "windowMenu", "undo", "redo", "cut", "copy", "paste", "pasteAndMatchStyle", "delete", "selectAll", "reload", "forceReload", "toggleDevTools", "resetZoom", "zoomIn", "zoomOut", "togglefullscreen", "minimize", "close", "about", "quit", "services", "hide", "hideOthers", "unhide", "front", "zoom", "help", "window", "recentDocuments", "clearRecentDocuments", "toggleTabBar", "selectNextTab", "selectPreviousTab", "showAllTabs", "mergeAllWindows", "moveTabToNewWindow", "toggleSpellChecker", "showSubstitutions", "toggleSmartQuotes", "toggleSmartDashes", "toggleTextReplacement", "startSpeaking", "stopSpeaking"]>;
}>]>;
type ApplicationItem = typeof ApplicationItem.Type;
```

#### `Menu.ApplicationOptions`

```ts
const ApplicationOptions: Schema.Struct<{
    readonly items: Schema.NonEmptyArray<Schema.Union<readonly [Schema.Codec<ApplicationSubmenu, ApplicationSubmenu, never, never>, Schema.Struct<{
        readonly kind: Schema.Literal<"role">;
        readonly role: Schema.Literals<readonly ["appMenu", "fileMenu", "editMenu", "viewMenu", "windowMenu"]>;
    }>]>>;
}>;
type ApplicationOptions = typeof ApplicationOptions.Type;
```

#### `Menu.DockOptions`

The macOS dock menu: commands, checkboxes, radios, separators and submenus, with unique ids.

```ts
const DockOptions: Schema.Struct<{
    readonly items: Schema.NonEmptyArray<Schema.suspend<Schema.Codec<Submenu | {
        readonly kind: "separator";
    } | {
        readonly id: string;
        readonly label: string;
        readonly enabled?: boolean;
        readonly sublabel?: string;
        readonly toolTip?: string;
        readonly registerAccelerator?: boolean;
        readonly badge?: {
            readonly type: "alerts" | "new-items" | "updates";
            readonly count: number;
        } | {
            readonly type: "none";
            readonly content: string;
        };
        readonly kind: "command";
    } | {
        readonly id: string;
        readonly label: string;
        readonly enabled?: boolean;
        readonly sublabel?: string;
        readonly toolTip?: string;
        readonly registerAccelerator?: boolean;
        readonly badge?: {
            readonly type: "alerts" | "new-items" | "updates";
            readonly count: number;
        } | {
            readonly type: "none";
            readonly content: string;
        };
        readonly kind: "checkbox";
        readonly checked: boolean;
    } | {
        readonly id: string;
        readonly label: string;
        readonly enabled?: boolean;
        readonly sublabel?: string;
        readonly toolTip?: string;
        readonly registerAccelerator?: boolean;
        readonly badge?: {
            readonly type: "alerts" | "new-items" | "updates";
            readonly count: number;
        } | {
            readonly type: "none";
            readonly content: string;
        };
        readonly kind: "radio";
        readonly checked: boolean;
    }, Submenu | {
        readonly kind: "separator";
    } | {
        readonly id: string;
        readonly label: string;
        readonly enabled?: boolean;
        readonly sublabel?: string;
        readonly toolTip?: string;
        readonly registerAccelerator?: boolean;
        readonly badge?: {
            readonly type: "alerts" | "new-items" | "updates";
            readonly count: number;
        } | {
            readonly type: "none";
            readonly content: string;
        };
        readonly kind: "command";
    } | {
        readonly id: string;
        readonly label: string;
        readonly enabled?: boolean;
        readonly sublabel?: string;
        readonly toolTip?: string;
        readonly registerAccelerator?: boolean;
        readonly badge?: {
            readonly type: "alerts" | "new-items" | "updates";
            readonly count: number;
        } | {
            readonly type: "none";
            readonly content: string;
        };
        readonly kind: "checkbox";
        readonly checked: boolean;
    } | {
        readonly id: string;
        readonly label: string;
        readonly enabled?: boolean;
        readonly sublabel?: string;
        readonly toolTip?: string;
        readonly registerAccelerator?: boolean;
        readonly badge?: {
            readonly type: "alerts" | "new-items" | "updates";
            readonly count: number;
        } | {
            readonly type: "none";
            readonly content: string;
        };
        readonly kind: "radio";
        readonly checked: boolean;
    }, never, never>>>;
}>;
type DockOptions = typeof DockOptions.Type;
```

#### `Menu.Item`

```ts
const Item: Schema.Union<readonly [Schema.Struct<{
    readonly id: Schema.String;
    readonly label: Schema.String;
    readonly enabled: Schema.optionalKey<Schema.Boolean>;
    readonly sublabel: Schema.optionalKey<Schema.String>;
    readonly toolTip: Schema.optionalKey<Schema.String>;
    readonly registerAccelerator: Schema.optionalKey<Schema.Boolean>;
    readonly badge: Schema.optionalKey<Schema.Union<readonly [Schema.Struct<{
        readonly type: Schema.Literals<readonly ["alerts", "updates", "new-items"]>;
        readonly count: Schema.Int;
    }>, Schema.Struct<{
        readonly type: Schema.Literal<"none">;
        readonly content: Schema.String;
    }>]>>;
    readonly kind: Schema.Literal<"command">;
}>, Schema.Struct<{
    readonly id: Schema.String;
    readonly label: Schema.String;
    readonly enabled: Schema.optionalKey<Schema.Boolean>;
    readonly sublabel: Schema.optionalKey<Schema.String>;
    readonly toolTip: Schema.optionalKey<Schema.String>;
    readonly registerAccelerator: Schema.optionalKey<Schema.Boolean>;
    readonly badge: Schema.optionalKey<Schema.Union<readonly [Schema.Struct<{
        readonly type: Schema.Literals<readonly ["alerts", "updates", "new-items"]>;
        readonly count: Schema.Int;
    }>, Schema.Struct<{
        readonly type: Schema.Literal<"none">;
        readonly content: Schema.String;
    }>]>>;
    readonly kind: Schema.Literal<"checkbox">;
    readonly checked: Schema.Boolean;
}>, Schema.Struct<{
    readonly id: Schema.String;
    readonly label: Schema.String;
    readonly enabled: Schema.optionalKey<Schema.Boolean>;
    readonly sublabel: Schema.optionalKey<Schema.String>;
    readonly toolTip: Schema.optionalKey<Schema.String>;
    readonly registerAccelerator: Schema.optionalKey<Schema.Boolean>;
    readonly badge: Schema.optionalKey<Schema.Union<readonly [Schema.Struct<{
        readonly type: Schema.Literals<readonly ["alerts", "updates", "new-items"]>;
        readonly count: Schema.Int;
    }>, Schema.Struct<{
        readonly type: Schema.Literal<"none">;
        readonly content: Schema.String;
    }>]>>;
    readonly kind: Schema.Literal<"radio">;
    readonly checked: Schema.Boolean;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"separator">;
}>, Schema.Codec<Submenu, Submenu, never, never>]>;
type Item = typeof Item.Type;
```

#### `Menu.ItemState`

An installed menu item as it is now.

```ts
const ItemState: Schema.Struct<{
    readonly id: Schema.String;
    readonly label: Schema.String;
    readonly enabled: Schema.Boolean;
    readonly visible: Schema.Boolean;
    readonly checked: Schema.Boolean;
    /** The number Electron gave the item; it changes whenever the menu is rebuilt. */
    readonly commandId: Schema.Finite;
    /** The shortcut the user assigned the item in System Settings on macOS; `null` elsewhere. */
    readonly userAccelerator: Schema.NullOr<Schema.String>;
}>;
type ItemState = typeof ItemState.Type;
```

#### `Menu.ItemUpdate`

What can change on an installed menu item without replacing the menu.

```ts
const ItemUpdate: Schema.Struct<{
    readonly label: Schema.optionalKey<Schema.String>;
    readonly enabled: Schema.optionalKey<Schema.Boolean>;
    readonly visible: Schema.optionalKey<Schema.Boolean>;
    readonly checked: Schema.optionalKey<Schema.Boolean>;
    readonly sublabel: Schema.optionalKey<Schema.String>;
}>;
type ItemUpdate = typeof ItemUpdate.Type;
```

#### `Menu.PopupOptions`

```ts
const PopupOptions: Schema.Struct<{
    readonly items: Schema.NonEmptyArray<Schema.suspend<Schema.Codec<Submenu | {
        readonly kind: "separator";
    } | {
        readonly id: string;
        readonly label: string;
        readonly enabled?: boolean;
        readonly sublabel?: string;
        readonly toolTip?: string;
        readonly registerAccelerator?: boolean;
        readonly badge?: {
            readonly type: "alerts" | "new-items" | "updates";
            readonly count: number;
        } | {
            readonly type: "none";
            readonly content: string;
        };
        readonly kind: "command";
    } | {
        readonly id: string;
        readonly label: string;
        readonly enabled?: boolean;
        readonly sublabel?: string;
        readonly toolTip?: string;
        readonly registerAccelerator?: boolean;
        readonly badge?: {
            readonly type: "alerts" | "new-items" | "updates";
            readonly count: number;
        } | {
            readonly type: "none";
            readonly content: string;
        };
        readonly kind: "checkbox";
        readonly checked: boolean;
    } | {
        readonly id: string;
        readonly label: string;
        readonly enabled?: boolean;
        readonly sublabel?: string;
        readonly toolTip?: string;
        readonly registerAccelerator?: boolean;
        readonly badge?: {
            readonly type: "alerts" | "new-items" | "updates";
            readonly count: number;
        } | {
            readonly type: "none";
            readonly content: string;
        };
        readonly kind: "radio";
        readonly checked: boolean;
    }, Submenu | {
        readonly kind: "separator";
    } | {
        readonly id: string;
        readonly label: string;
        readonly enabled?: boolean;
        readonly sublabel?: string;
        readonly toolTip?: string;
        readonly registerAccelerator?: boolean;
        readonly badge?: {
            readonly type: "alerts" | "new-items" | "updates";
            readonly count: number;
        } | {
            readonly type: "none";
            readonly content: string;
        };
        readonly kind: "command";
    } | {
        readonly id: string;
        readonly label: string;
        readonly enabled?: boolean;
        readonly sublabel?: string;
        readonly toolTip?: string;
        readonly registerAccelerator?: boolean;
        readonly badge?: {
            readonly type: "alerts" | "new-items" | "updates";
            readonly count: number;
        } | {
            readonly type: "none";
            readonly content: string;
        };
        readonly kind: "checkbox";
        readonly checked: boolean;
    } | {
        readonly id: string;
        readonly label: string;
        readonly enabled?: boolean;
        readonly sublabel?: string;
        readonly toolTip?: string;
        readonly registerAccelerator?: boolean;
        readonly badge?: {
            readonly type: "alerts" | "new-items" | "updates";
            readonly count: number;
        } | {
            readonly type: "none";
            readonly content: string;
        };
        readonly kind: "radio";
        readonly checked: boolean;
    }, never, never>>>;
    readonly position: Schema.optionalKey<Schema.Struct<{
        readonly x: Schema.Finite;
        readonly y: Schema.Finite;
    }>>;
}>;
type PopupOptions = typeof PopupOptions.Type;
```

#### `Menu.PopupResult`

```ts
const PopupResult: Schema.Union<readonly [Schema.Struct<{
    readonly kind: Schema.Literal<"dismissed">;
}>, Schema.Union<readonly [Schema.Struct<{
    readonly kind: Schema.Literal<"command">;
    readonly id: Schema.String;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"checkbox">;
    readonly id: Schema.String;
    readonly checked: Schema.Boolean;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"radio">;
    readonly id: Schema.String;
}>]>]>;
type PopupResult = typeof PopupResult.Type;
```

#### `Menu.Role`

```ts
const Role: Schema.Struct<{
    readonly kind: Schema.Literal<"role">;
    readonly role: Schema.Literals<readonly ["appMenu", "fileMenu", "editMenu", "viewMenu", "windowMenu", "undo", "redo", "cut", "copy", "paste", "pasteAndMatchStyle", "delete", "selectAll", "reload", "forceReload", "toggleDevTools", "resetZoom", "zoomIn", "zoomOut", "togglefullscreen", "minimize", "close", "about", "quit", "services", "hide", "hideOthers", "unhide", "front", "zoom", "help", "window", "recentDocuments", "clearRecentDocuments", "toggleTabBar", "selectNextTab", "selectPreviousTab", "showAllTabs", "mergeAllWindows", "moveTabToNewWindow", "toggleSpellChecker", "showSubstitutions", "toggleSmartQuotes", "toggleSmartDashes", "toggleTextReplacement", "startSpeaking", "stopSpeaking"]>;
}>;
type Role = typeof Role.Type;
```

#### `Menu.RoleName`

```ts
const RoleName: Schema.Literals<readonly ["appMenu", "fileMenu", "editMenu", "viewMenu", "windowMenu", "undo", "redo", "cut", "copy", "paste", "pasteAndMatchStyle", "delete", "selectAll", "reload", "forceReload", "toggleDevTools", "resetZoom", "zoomIn", "zoomOut", "togglefullscreen", "minimize", "close", "about", "quit", "services", "hide", "hideOthers", "unhide", "front", "zoom", "help", "window", "recentDocuments", "clearRecentDocuments", "toggleTabBar", "selectNextTab", "selectPreviousTab", "showAllTabs", "mergeAllWindows", "moveTabToNewWindow", "toggleSpellChecker", "showSubstitutions", "toggleSmartQuotes", "toggleSmartDashes", "toggleTextReplacement", "startSpeaking", "stopSpeaking"]>;
type RoleName = typeof RoleName.Type;
```

#### `Menu.Selection`

```ts
const Selection: Schema.Union<readonly [Schema.Struct<{
    readonly kind: Schema.Literal<"command">;
    readonly id: Schema.String;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"checkbox">;
    readonly id: Schema.String;
    readonly checked: Schema.Boolean;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"radio">;
    readonly id: Schema.String;
}>]>;
type Selection = typeof Selection.Type;
```

#### `Menu.SharingItem`

Content for the macOS share sheet; at least one list must carry an entry.

```ts
const SharingItem: Schema.Struct<{
    readonly urls: Schema.optionalKey<Schema.$Array<Schema.String>>;
    readonly filePaths: Schema.optionalKey<Schema.$Array<Schema.String>>;
    readonly texts: Schema.optionalKey<Schema.$Array<Schema.String>>;
}>;
type SharingItem = typeof SharingItem.Type;
```

### `NativeTheme`

#### `NativeTheme.capability`

The whole theme surface as one capability: `NativeTheme.native` in `@sewed/core/main` carries the
options, `Capability.client` reaches it from a document, and `Testing.NativeTheme.memory`
stands in for tests.

```ts
const capability: Capability.Capability<Rpc.Rpc<"setSource", Schema.Struct<{
    source: Schema.Literals<readonly ["system", "light", "dark"]>;
}>, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"state", Schema.Void, RpcSchema.Stream<Schema.Struct<{
    readonly source: Schema.Literals<readonly ["system", "light", "dark"]>;
    readonly shouldUseDarkColors: Schema.Boolean;
    readonly shouldUseHighContrastColors: Schema.Boolean;
    readonly shouldUseInvertedColorScheme: Schema.Boolean;
    readonly inForcedColorsMode: Schema.Boolean;
    readonly prefersReducedTransparency: Schema.Boolean;
    /** Present on macOS: the user asked for shapes or text beside color differences. */
    readonly shouldDifferentiateWithoutColor: Schema.optionalKey<Schema.Boolean>;
    /** Present on macOS and Windows: whether the taskbar, menu bar and tray are dark. */
    readonly shouldUseDarkColorsForSystemIntegratedUI: Schema.optionalKey<Schema.Boolean>;
}>, typeof SewedError>, Schema.Never, never, never>, "sewed/binding/native-theme">;
```

#### `NativeTheme.Options`

What a theme capability may do. Every Layer that carries these options checks before the
platform runs, so a served renderer call meets the same rules a main-side call does.

```ts
interface Options {
  /** Whether callers may change the theme source; observing is always allowed. */
  readonly allowSetSource?: boolean;
}
```

#### `NativeTheme.protocol`

```ts
const protocol: RpcGroup.RpcGroup<Rpc.Rpc<"setSource", Schema.Struct<{
    source: Schema.Literals<readonly ["system", "light", "dark"]>;
}>, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"state", Schema.Void, RpcSchema.Stream<Schema.Struct<{
    readonly source: Schema.Literals<readonly ["system", "light", "dark"]>;
    readonly shouldUseDarkColors: Schema.Boolean;
    readonly shouldUseHighContrastColors: Schema.Boolean;
    readonly shouldUseInvertedColorScheme: Schema.Boolean;
    readonly inForcedColorsMode: Schema.Boolean;
    readonly prefersReducedTransparency: Schema.Boolean;
    /** Present on macOS: the user asked for shapes or text beside color differences. */
    readonly shouldDifferentiateWithoutColor: Schema.optionalKey<Schema.Boolean>;
    /** Present on macOS and Windows: whether the taskbar, menu bar and tray are dark. */
    readonly shouldUseDarkColorsForSystemIntegratedUI: Schema.optionalKey<Schema.Boolean>;
}>, typeof SewedError>, Schema.Never, never, never>>;
```

#### `NativeTheme.Source`

```ts
const Source: Schema.Literals<readonly ["system", "light", "dark"]>;
type Source = typeof Source.Type;
```

#### `NativeTheme.State`

```ts
const State: Schema.Struct<{
    readonly source: Schema.Literals<readonly ["system", "light", "dark"]>;
    readonly shouldUseDarkColors: Schema.Boolean;
    readonly shouldUseHighContrastColors: Schema.Boolean;
    readonly shouldUseInvertedColorScheme: Schema.Boolean;
    readonly inForcedColorsMode: Schema.Boolean;
    readonly prefersReducedTransparency: Schema.Boolean;
    /** Present on macOS: the user asked for shapes or text beside color differences. */
    readonly shouldDifferentiateWithoutColor: Schema.optionalKey<Schema.Boolean>;
    /** Present on macOS and Windows: whether the taskbar, menu bar and tray are dark. */
    readonly shouldUseDarkColorsForSystemIntegratedUI: Schema.optionalKey<Schema.Boolean>;
}>;
type State = typeof State.Type;
```

### `Navigation`

#### `Navigation.compile`

Compiles validated rule data into URL predicates, in order. Each rule already validated itself at
decode time (`UrlRule.Rule`'s discriminated shapes, `WebRequest.Pattern`'s own filter), so this
never throws on a value that decoded successfully.

```ts
const compile: (rules: Rules) => ReadonlyArray<(url: URL) => boolean>;
```

#### `Navigation.Policy`

A navigation policy: it names the least it needs from an event — a `url` — so it installs on both
`WebContents.Navigation` (whose event also carries `kind`) and `WebContents.Popup`. An unparseable
URL is a miss, answered {@link Decision.Pass} like every other miss, per the policy rule in
`Decision.Policy`'s own doc.

```ts
const Policy: Decision.Policy<readonly (string | {
    readonly kind: "origin";
    readonly origin: string;
} | {
    readonly kind: "document";
    readonly url: string;
})[], {
    readonly url: string;
}, "allow">;
```

#### `Navigation.Rules`

A navigation rule: an origin/document rule (`UrlRule.Rule`) or a Chromium match pattern
(`WebRequest.Pattern`, such as `https://*.example.com/*`). One shape replaces the two separate
navigation schemas `WebContents.NavigationPolicy` and `GuestView.NavigationPolicy` used to be,
so a policy compiled from it works identically wherever a navigation decidable is gated by one.

```ts
const Rules: Schema.$Array<Schema.Union<readonly [Schema.Union<readonly [Schema.Struct<{
    readonly kind: Schema.Literal<"origin">;
    readonly origin: Schema.String;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"document">;
    readonly url: Schema.String;
}>]>, Schema.String]>>;
type Rules = typeof Rules.Type;
```

### `Net`

#### `Net.CipherSuite`

A 16-bit TLS cipher suite identifier, as in `0xC002`.

```ts
const CipherSuite: Schema.Int;
```

#### `Net.Emulation`

Network conditions a session emulates. `offline` cuts the session off; `latency` is the round
trip in milliseconds and the throughputs are in bytes per second, where zero leaves that
dimension unthrottled.

```ts
const Emulation: Schema.Struct<{
    readonly offline: Schema.optionalKey<Schema.Boolean>;
    readonly latency: Schema.optionalKey<Schema.Finite>;
    readonly downloadThroughput: Schema.optionalKey<Schema.Finite>;
    readonly uploadThroughput: Schema.optionalKey<Schema.Finite>;
}>;
type Emulation = typeof Emulation.Type;
```

#### `Net.Endpoint`

```ts
const Endpoint: Schema.Struct<{
    readonly address: Schema.String;
    readonly family: Schema.Literals<readonly ["ipv4", "ipv6", "unspec"]>;
}>;
type Endpoint = typeof Endpoint.Type;
```

#### `Net.ResolvedHost`

```ts
const ResolvedHost: Schema.Struct<{
    readonly endpoints: Schema.$Array<Schema.Struct<{
        readonly address: Schema.String;
        readonly family: Schema.Literals<readonly ["ipv4", "ipv6", "unspec"]>;
    }>>;
}>;
type ResolvedHost = typeof ResolvedHost.Type;
```

#### `Net.ResolveHostOptions`

Options for resolving a host through a session's resolver.

```ts
const ResolveHostOptions: Schema.Struct<{
    readonly queryType: Schema.optionalKey<Schema.Literals<readonly ["A", "AAAA"]>>;
    readonly source: Schema.optionalKey<Schema.Literals<readonly ["any", "system", "dns", "mdns", "localOnly"]>>;
    readonly cacheUsage: Schema.optionalKey<Schema.Literals<readonly ["allowed", "staleAllowed", "disallowed"]>>;
    readonly secureDnsPolicy: Schema.optionalKey<Schema.Literals<readonly ["allow", "disable"]>>;
}>;
type ResolveHostOptions = typeof ResolveHostOptions.Type;
```

#### `Net.SSLConfig`

The TLS versions and cipher suites a session accepts for new connections. Each bound is
`tls1.2` or `tls1.3`. TLS 1.3 suites cannot be disabled this way.

```ts
const SSLConfig: Schema.Struct<{
    readonly minVersion: Schema.optionalKey<Schema.Literals<readonly ["tls1.2", "tls1.3"]>>;
    readonly maxVersion: Schema.optionalKey<Schema.Literals<readonly ["tls1.2", "tls1.3"]>>;
    readonly disabledCipherSuites: Schema.optionalKey<Schema.$Array<Schema.Int>>;
}>;
type SSLConfig = typeof SSLConfig.Type;
```

#### `Net.WebSocketClose`

Why a WebSocket closed.

```ts
const WebSocketClose: Schema.Struct<{
    readonly code: Schema.Finite;
    readonly reason: Schema.String;
    readonly wasClean: Schema.Boolean;
}>;
type WebSocketClose = typeof WebSocketClose.Type;
```

#### `Net.WebSocketOptions`

How a main-process WebSocket connects: sub-protocols, extra handshake headers, and an origin.

```ts
const WebSocketOptions: Schema.Struct<{
    readonly protocols: Schema.optionalKey<Schema.$Array<Schema.String>>;
    readonly headers: Schema.optionalKey<Schema.$Record<Schema.String, Schema.String>>;
    readonly origin: Schema.optionalKey<Schema.String>;
}>;
type WebSocketOptions = typeof WebSocketOptions.Type;
```

### `NetLog`

#### `NetLog.CaptureMode`

```ts
const CaptureMode: Schema.Literals<readonly ["default", "includeSensitive", "everything"]>;
type CaptureMode = typeof CaptureMode.Type;
```

#### `NetLog.Options`

```ts
const Options: Schema.Struct<{
    readonly captureMode: Schema.optionalKey<Schema.Literals<readonly ["default", "includeSensitive", "everything"]>>;
    readonly maxFileSize: Schema.optionalKey<Schema.Int>;
}>;
type Options = typeof Options.Type;
```

### `Notification`

#### `Notification.Action`

```ts
const Action: Schema.Struct<{
    readonly id: Schema.String;
    readonly text: Schema.String;
}>;
type Action = typeof Action.Type;
```

#### `Notification.Activation`

A Windows toast the user acted on, including one that launched the application: the toast's own
`arguments` string, the action's index when a button was pressed, and what the user typed.

```ts
const Activation: Schema.Struct<{
    readonly type: Schema.String;
    readonly arguments: Schema.String;
    readonly actionIndex: Schema.optionalKey<Schema.Finite>;
    readonly reply: Schema.optionalKey<Schema.String>;
    readonly userInputs: Schema.optionalKey<Schema.$Record<Schema.String, Schema.String>>;
}>;
type Activation = typeof Activation.Type;
```

#### `Notification.capability`

The whole notification surface as one capability: `Notification.native` in `@sewed/core/main` provides
it, `Capability.client` reaches it from a document, and `Testing.Notification.memory` stands in
for tests. The surface carries no policy; the options are checked on every call.

```ts
const capability: Capability.Capability<Rpc.Rpc<"show", Schema.Struct<{
    readonly title: Schema.String;
    readonly body: Schema.optionalKey<Schema.String>;
    readonly subtitle: Schema.optionalKey<Schema.String>;
    readonly silent: Schema.optionalKey<Schema.Boolean>;
    readonly urgency: Schema.optionalKey<Schema.Literals<readonly ["normal", "critical", "low"]>>;
    readonly timeout: Schema.optionalKey<Schema.Literals<readonly ["default", "never"]>>;
    readonly icon: Schema.optionalKey<Schema.String>;
    readonly actions: Schema.optionalKey<Schema.NonEmptyArray<Schema.Struct<{
        readonly id: Schema.String;
        readonly text: Schema.String;
    }>>>;
    readonly reply: Schema.optionalKey<Schema.Struct<{
        readonly placeholder: Schema.String;
    }>>;
    readonly closeButtonText: Schema.optionalKey<Schema.String>;
    /** An identifier that survives the notification object, on macOS and Windows. */
    readonly id: Schema.optionalKey<Schema.String>;
    /** Groups notifications in Notification Center and the Action Center. */
    readonly groupId: Schema.optionalKey<Schema.String>;
    /** The header a Windows group is shown under. */
    readonly groupTitle: Schema.optionalKey<Schema.String>;
    /** The name of a sound to play, on macOS. */
    readonly sound: Schema.optionalKey<Schema.String>;
    /** A whole Windows toast as XML, replacing the fields above. */
    readonly toastXml: Schema.optionalKey<Schema.String>;
}>, RpcSchema.Stream<Schema.Union<readonly [Schema.Struct<{
    readonly kind: Schema.Literal<"shown">;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"clicked">;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"action">;
    readonly id: Schema.String;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"replied">;
    readonly text: Schema.String;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"closed">;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"failed">;
    readonly message: Schema.String;
}>]>, typeof SewedError>, Schema.Never, never, never>, "sewed/binding/notification">;
```

#### `Notification.Delivered`

A notification still delivered in the macOS Notification Center.

```ts
const Delivered: Schema.Struct<{
    readonly id: Schema.String;
    readonly groupId: Schema.String;
    readonly title: Schema.String;
    readonly subtitle: Schema.String;
    readonly body: Schema.String;
}>;
type Delivered = typeof Delivered.Type;
```

#### `Notification.Event`

```ts
const Event: Schema.Union<readonly [Schema.Struct<{
    readonly kind: Schema.Literal<"shown">;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"clicked">;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"action">;
    readonly id: Schema.String;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"replied">;
    readonly text: Schema.String;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"closed">;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"failed">;
    readonly message: Schema.String;
}>]>;
type Event = typeof Event.Type;
```

#### `Notification.Options`

```ts
const Options: Schema.Struct<{
    readonly title: Schema.String;
    readonly body: Schema.optionalKey<Schema.String>;
    readonly subtitle: Schema.optionalKey<Schema.String>;
    readonly silent: Schema.optionalKey<Schema.Boolean>;
    readonly urgency: Schema.optionalKey<Schema.Literals<readonly ["normal", "critical", "low"]>>;
    readonly timeout: Schema.optionalKey<Schema.Literals<readonly ["default", "never"]>>;
    readonly icon: Schema.optionalKey<Schema.String>;
    readonly actions: Schema.optionalKey<Schema.NonEmptyArray<Schema.Struct<{
        readonly id: Schema.String;
        readonly text: Schema.String;
    }>>>;
    readonly reply: Schema.optionalKey<Schema.Struct<{
        readonly placeholder: Schema.String;
    }>>;
    readonly closeButtonText: Schema.optionalKey<Schema.String>;
    /** An identifier that survives the notification object, on macOS and Windows. */
    readonly id: Schema.optionalKey<Schema.String>;
    /** Groups notifications in Notification Center and the Action Center. */
    readonly groupId: Schema.optionalKey<Schema.String>;
    /** The header a Windows group is shown under. */
    readonly groupTitle: Schema.optionalKey<Schema.String>;
    /** The name of a sound to play, on macOS. */
    readonly sound: Schema.optionalKey<Schema.String>;
    /** A whole Windows toast as XML, replacing the fields above. */
    readonly toastXml: Schema.optionalKey<Schema.String>;
}>;
type Options = typeof Options.Type;
```

#### `Notification.protocol`

One request is one notification: its stream ends when the notification closes, and interrupting the request closes it.

```ts
const protocol: RpcGroup.RpcGroup<Rpc.Rpc<"show", Schema.Struct<{
    readonly title: Schema.String;
    readonly body: Schema.optionalKey<Schema.String>;
    readonly subtitle: Schema.optionalKey<Schema.String>;
    readonly silent: Schema.optionalKey<Schema.Boolean>;
    readonly urgency: Schema.optionalKey<Schema.Literals<readonly ["normal", "critical", "low"]>>;
    readonly timeout: Schema.optionalKey<Schema.Literals<readonly ["default", "never"]>>;
    readonly icon: Schema.optionalKey<Schema.String>;
    readonly actions: Schema.optionalKey<Schema.NonEmptyArray<Schema.Struct<{
        readonly id: Schema.String;
        readonly text: Schema.String;
    }>>>;
    readonly reply: Schema.optionalKey<Schema.Struct<{
        readonly placeholder: Schema.String;
    }>>;
    readonly closeButtonText: Schema.optionalKey<Schema.String>;
    /** An identifier that survives the notification object, on macOS and Windows. */
    readonly id: Schema.optionalKey<Schema.String>;
    /** Groups notifications in Notification Center and the Action Center. */
    readonly groupId: Schema.optionalKey<Schema.String>;
    /** The header a Windows group is shown under. */
    readonly groupTitle: Schema.optionalKey<Schema.String>;
    /** The name of a sound to play, on macOS. */
    readonly sound: Schema.optionalKey<Schema.String>;
    /** A whole Windows toast as XML, replacing the fields above. */
    readonly toastXml: Schema.optionalKey<Schema.String>;
}>, RpcSchema.Stream<Schema.Union<readonly [Schema.Struct<{
    readonly kind: Schema.Literal<"shown">;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"clicked">;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"action">;
    readonly id: Schema.String;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"replied">;
    readonly text: Schema.String;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"closed">;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"failed">;
    readonly message: Schema.String;
}>]>, typeof SewedError>, Schema.Never, never, never>>;
```

#### `Notification.Timeout`

```ts
const Timeout: Schema.Literals<readonly ["default", "never"]>;
type Timeout = typeof Timeout.Type;
```

#### `Notification.Urgency`

```ts
const Urgency: Schema.Literals<readonly ["normal", "critical", "low"]>;
type Urgency = typeof Urgency.Type;
```

### `Permission`

#### `Permission.MediaType`

```ts
const MediaType: Schema.Literals<readonly ["audio", "video"]>;
type MediaType = typeof MediaType.Type;
```

#### `Permission.Name`

```ts
const Name: Schema.Literals<readonly ["notifications", "geolocation", "fullscreen", "pointerLock", "media", "clipboard-read", "clipboard-sanitized-write", "persistent-storage", "screen-wake-lock", "hid", "serial", "usb"]>;
type Name = typeof Name.Type;
```

#### `Permission.Policy`

A permission policy: it names the least it needs from an event —
`{ name, origin, document, mediaTypes }`, the flat shape `Decidables.Session.Permission` shares
between a permission check and a device check. An **origin** rule is answered from `origin`
alone, and misses when it is `null` (an opaque origin — `file:`, `data:` — names nothing); a
**document** rule is answered only from `document`, so a device check (`document: null`) is
never granted by a document rule, even one whose document happens to key the same origin. This
is deliberately tighter than base, where a root-document rule granted a device check because its
origin URL happened to share that document key.

A rule whose own `mediaTypes` is set grants a request only when every type the event asks for is
among them — `event.mediaTypes.every(...)`, vacuously true for a non-media event's empty list, so
it never blocks a permission the rule already names outside `media`. A rule with no `mediaTypes`
grants any media request, exactly as it did before this field existed.

```ts
const Policy: Decision.Policy<readonly ({
    readonly kind: "origin";
    readonly origin: string;
    readonly permissions: readonly ["clipboard-read" | "clipboard-sanitized-write" | "fullscreen" | "geolocation" | "hid" | "media" | "notifications" | "persistent-storage" | "pointerLock" | "screen-wake-lock" | "serial" | "usb", ...("clipboard-read" | "clipboard-sanitized-write" | "fullscreen" | "geolocation" | "hid" | "media" | "notifications" | "persistent-storage" | "pointerLock" | "screen-wake-lock" | "serial" | "usb")[]];
    readonly mediaTypes?: readonly ["audio" | "video", ...("audio" | "video")[]];
} | {
    readonly kind: "document";
    readonly url: string;
    readonly permissions: readonly ["clipboard-read" | "clipboard-sanitized-write" | "fullscreen" | "geolocation" | "hid" | "media" | "notifications" | "persistent-storage" | "pointerLock" | "screen-wake-lock" | "serial" | "usb", ...("clipboard-read" | "clipboard-sanitized-write" | "fullscreen" | "geolocation" | "hid" | "media" | "notifications" | "persistent-storage" | "pointerLock" | "screen-wake-lock" | "serial" | "usb")[]];
    readonly mediaTypes?: readonly ["audio" | "video", ...("audio" | "video")[]];
})[], {
    readonly name: string;
    readonly origin: string | null;
    readonly document: string | null;
    readonly mediaTypes: ReadonlyArray<MediaType>;
}, "allow">;
```

#### `Permission.Rule`

```ts
const Rule: Schema.Union<readonly [Schema.Struct<{
    readonly kind: Schema.Literal<"origin">;
    readonly origin: Schema.String;
    readonly permissions: Schema.NonEmptyArray<Schema.Literals<readonly ["notifications", "geolocation", "fullscreen", "pointerLock", "media", "clipboard-read", "clipboard-sanitized-write", "persistent-storage", "screen-wake-lock", "hid", "serial", "usb"]>>;
    readonly mediaTypes: Schema.optionalKey<Schema.NonEmptyArray<Schema.Literals<readonly ["audio", "video"]>>>;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"document">;
    readonly url: Schema.String;
    readonly permissions: Schema.NonEmptyArray<Schema.Literals<readonly ["notifications", "geolocation", "fullscreen", "pointerLock", "media", "clipboard-read", "clipboard-sanitized-write", "persistent-storage", "screen-wake-lock", "hid", "serial", "usb"]>>;
    readonly mediaTypes: Schema.optionalKey<Schema.NonEmptyArray<Schema.Literals<readonly ["audio", "video"]>>>;
}>]>;
```

#### `Permission.Rules`

```ts
const Rules: Schema.$Array<Schema.Union<readonly [Schema.Struct<{
    readonly kind: Schema.Literal<"origin">;
    readonly origin: Schema.String;
    readonly permissions: Schema.NonEmptyArray<Schema.Literals<readonly ["notifications", "geolocation", "fullscreen", "pointerLock", "media", "clipboard-read", "clipboard-sanitized-write", "persistent-storage", "screen-wake-lock", "hid", "serial", "usb"]>>;
    readonly mediaTypes: Schema.optionalKey<Schema.NonEmptyArray<Schema.Literals<readonly ["audio", "video"]>>>;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"document">;
    readonly url: Schema.String;
    readonly permissions: Schema.NonEmptyArray<Schema.Literals<readonly ["notifications", "geolocation", "fullscreen", "pointerLock", "media", "clipboard-read", "clipboard-sanitized-write", "persistent-storage", "screen-wake-lock", "hid", "serial", "usb"]>>;
    readonly mediaTypes: Schema.optionalKey<Schema.NonEmptyArray<Schema.Literals<readonly ["audio", "video"]>>>;
}>]>>;
type Rules = typeof Rules.Type;
```

### `PowerMonitor`

#### `PowerMonitor.capability`

The whole power surface as one capability: `PowerMonitor.native` in `@sewed/core/main` provides it,
`Capability.client` reaches it from a document, and `Testing.PowerMonitor.memory` stands in for
tests. The surface carries no policy; the idle threshold is checked on every call.

```ts
const capability: Capability.Capability<Rpc.Rpc<"events", Schema.Void, RpcSchema.Stream<Schema.Union<readonly [Schema.Struct<{
    readonly kind: Schema.Literal<"suspend">;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"resume">;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"power-source">;
    readonly onBattery: Schema.Boolean;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"screen">;
    readonly locked: Schema.Boolean;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"user">;
    readonly active: Schema.Boolean;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"shutdown">;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"thermal">;
    readonly state: Schema.Literals<readonly ["unknown", "nominal", "fair", "serious", "critical"]>;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"speed-limit">;
    readonly limit: Schema.Finite;
}>]>, typeof SewedError>, Schema.Never, never, never> | Rpc.Rpc<"state", Schema.Struct<{
    idleThresholdSeconds: Schema.Int;
}>, Schema.Struct<{
    readonly onBattery: Schema.Boolean;
    readonly idleSeconds: Schema.Finite;
    readonly idleState: Schema.Literals<readonly ["active", "idle", "locked", "unknown"]>;
    readonly thermal: Schema.Literals<readonly ["unknown", "nominal", "fair", "serious", "critical"]>;
}>, typeof SewedError, never, never>, "sewed/binding/power-monitor">;
```

#### `PowerMonitor.Event`

```ts
const Event: Schema.Union<readonly [Schema.Struct<{
    readonly kind: Schema.Literal<"suspend">;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"resume">;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"power-source">;
    readonly onBattery: Schema.Boolean;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"screen">;
    readonly locked: Schema.Boolean;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"user">;
    readonly active: Schema.Boolean;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"shutdown">;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"thermal">;
    readonly state: Schema.Literals<readonly ["unknown", "nominal", "fair", "serious", "critical"]>;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"speed-limit">;
    readonly limit: Schema.Finite;
}>]>;
type Event = typeof Event.Type;
```

#### `PowerMonitor.IdleState`

```ts
const IdleState: Schema.Literals<readonly ["active", "idle", "locked", "unknown"]>;
type IdleState = typeof IdleState.Type;
```

#### `PowerMonitor.IdleThreshold`

```ts
const IdleThreshold: Schema.Int;
```

#### `PowerMonitor.protocol`

```ts
const protocol: RpcGroup.RpcGroup<Rpc.Rpc<"events", Schema.Void, RpcSchema.Stream<Schema.Union<readonly [Schema.Struct<{
    readonly kind: Schema.Literal<"suspend">;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"resume">;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"power-source">;
    readonly onBattery: Schema.Boolean;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"screen">;
    readonly locked: Schema.Boolean;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"user">;
    readonly active: Schema.Boolean;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"shutdown">;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"thermal">;
    readonly state: Schema.Literals<readonly ["unknown", "nominal", "fair", "serious", "critical"]>;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"speed-limit">;
    readonly limit: Schema.Finite;
}>]>, typeof SewedError>, Schema.Never, never, never> | Rpc.Rpc<"state", Schema.Struct<{
    idleThresholdSeconds: Schema.Int;
}>, Schema.Struct<{
    readonly onBattery: Schema.Boolean;
    readonly idleSeconds: Schema.Finite;
    readonly idleState: Schema.Literals<readonly ["active", "idle", "locked", "unknown"]>;
    readonly thermal: Schema.Literals<readonly ["unknown", "nominal", "fair", "serious", "critical"]>;
}>, typeof SewedError, never, never>>;
```

#### `PowerMonitor.State`

```ts
const State: Schema.Struct<{
    readonly onBattery: Schema.Boolean;
    readonly idleSeconds: Schema.Finite;
    readonly idleState: Schema.Literals<readonly ["active", "idle", "locked", "unknown"]>;
    readonly thermal: Schema.Literals<readonly ["unknown", "nominal", "fair", "serious", "critical"]>;
}>;
type State = typeof State.Type;
```

#### `PowerMonitor.ThermalState`

```ts
const ThermalState: Schema.Literals<readonly ["unknown", "nominal", "fair", "serious", "critical"]>;
type ThermalState = typeof ThermalState.Type;
```

### `PowerSaveBlocker`

#### `PowerSaveBlocker.Kind`

```ts
const Kind: Schema.Literals<readonly ["prevent-app-suspension", "prevent-display-sleep"]>;
type Kind = typeof Kind.Type;
```

### `Protocol`

#### `Protocol.Handler`

```ts
type Handler<E = never, R = never> = (
  request: HttpServerRequest.HttpServerRequest,
) => Effect.Effect<HttpServerResponse.HttpServerResponse, E, R | Scope.Scope>;
```

#### `Protocol.Privileges`

```ts
const Privileges: Schema.Struct<{
    readonly standard: Schema.optionalKey<Schema.Boolean>;
    readonly secure: Schema.optionalKey<Schema.Boolean>;
    readonly supportFetchAPI: Schema.optionalKey<Schema.Boolean>;
    readonly corsEnabled: Schema.optionalKey<Schema.Boolean>;
    readonly stream: Schema.optionalKey<Schema.Boolean>;
    readonly serviceWorkers: Schema.optionalKey<Schema.Boolean>;
    readonly codeCache: Schema.optionalKey<Schema.Boolean>;
}>;
type Privileges = typeof Privileges.Type;
```

#### `Protocol.Request`

```ts
type Request = HttpServerRequest.HttpServerRequest;
```

#### `Protocol.Response`

```ts
type Response = HttpServerResponse.HttpServerResponse;
```

#### `Protocol.Route`

One route of a file-served scheme: URLs matching `host` and the `path` prefix are served from
the directory `root`, with `index` for a path ending in a slash and `headers` on every response.

```ts
const Route: Schema.Struct<{
    readonly host: Schema.optionalKey<Schema.String>;
    readonly path: Schema.optionalKey<Schema.String>;
    readonly root: Schema.String;
    readonly index: Schema.optionalKey<Schema.String>;
    readonly headers: Schema.optionalKey<Schema.$Record<Schema.String, Schema.String>>;
}>;
type Route = typeof Route.Type;
```

#### `Protocol.scheme`

Creates an inert protocol definition. Native registration happens in `App.run`.

```ts
const scheme: (name: string, privileges?: Privileges) => Scheme;
```

#### `Protocol.Scheme`

```ts
interface Scheme {
  readonly [schemeIdentity]: true;
}
```

#### `Protocol.SchemeDefinition`

```ts
interface SchemeDefinition {
  readonly name: string;
  readonly privileges: Privileges;
}
```

#### `Protocol.WebHandler`

The web's own request/response shape `handleWeb` takes: no `HttpServerRequest`/
`HttpServerResponse` wrapping, `signal` aborts the same way a registration's teardown or the
native request's own cancellation would tell any other cancellable call, and a thrown or
rejected answer fails the request the way a `Handler`'s own failure does.

```ts
type WebHandler = (
  request: globalThis.Request,
) => globalThis.Response | Promise<globalThis.Response>;
```

### `Proxy`

#### `Proxy.Config`

A session's proxy configuration, one mode at a time.

```ts
const Config: Schema.Union<readonly [Schema.Struct<{
    readonly mode: Schema.Literal<"direct">;
}>, Schema.Struct<{
    readonly mode: Schema.Literal<"system">;
}>, Schema.Struct<{
    readonly mode: Schema.Literal<"auto_detect">;
}>, Schema.Struct<{
    readonly mode: Schema.Literal<"pac_script">;
    readonly pacScript: Schema.String;
}>, Schema.Struct<{
    readonly mode: Schema.Literal<"fixed_servers">;
    readonly proxyRules: Schema.String;
    readonly proxyBypassRules: Schema.optionalKey<Schema.String>;
}>]>;
type Config = typeof Config.Type;
```

### `Remote`

#### `Remote.acquire`

```ts
const acquire: <Payload extends Schema.Top, Rpcs extends Rpc.Any, Failure extends Schema.Top, Wire extends Rpc.Any>(definition: Definition<Payload, Rpcs, Failure, Wire>, slot: Slot<NoInfer<Wire>>, payload: Payload["~type.make.in"]) => Effect.Effect<Handle<Rpcs, Failure>, RemoteError<Failure>, ClientContext | Scope.Scope | Rpc.MiddlewareClient<Wire> | Payload["EncodingServices"] | Failure["DecodingServices"]>;
```

#### `Remote.Definition`

```ts
interface Definition<
  Payload extends Schema.Top,
  Rpcs extends Rpc.Any,
  Failure extends Schema.Top,
  Wire extends Rpc.Any = WireRpcs<Rpcs, Payload, Failure>,
> {
  readonly payload: Payload;
  readonly protocol: RpcGroup.RpcGroup<Wire>;
  readonly methods: RpcGroup.RpcGroup<Rpcs>;
  readonly error: Failure;
  readonly [definitionType]: {
    readonly payload: Payload;
    readonly rpcs: Rpcs;
    readonly failure: Failure;
    readonly wire: Wire;
  };
}
```

#### `Remote.Handle`

```ts
interface Handle<Rpcs extends Rpc.Any, Failure extends Schema.Top> {
  readonly client: BindingClient<Rpcs>;
  readonly release: Effect.Effect<
    void,
    RemoteError<Failure>,
    ClientContext | Rpc.MiddlewareClient<Rpcs>
  >;
}
```

#### `Remote.layer`

```ts
const layer: <Payload extends Schema.Top, Rpcs extends Rpc.Any, Failure extends Schema.Top, Wire extends Rpc.Any, R>(definition: Definition<Payload, Rpcs, Failure, Wire>, build: (payload: Payload["Type"]) => Layer.Layer<NoInfer<Rpc.ToHandler<Rpcs> | Rpc.Middleware<Rpcs>>, Failure["Type"] | SewedError, R>) => Layer.Layer<HandlerServices<Wire>, Failure["Type"] | SewedError, R | Rpc.ServicesServer<Wire>>;
```

#### `Remote.make`

```ts
function make<
  Payload extends Schema.Top,
  Rpcs extends Rpc.Any,
  Failure extends Schema.Top = Schema.Never,
>(options: {
  readonly payload: Payload;
  readonly protocol: RpcGroup.RpcGroup<Rpcs>;
  readonly error?: Failure | undefined;
}): Definition<Payload, Rpcs, Failure, WireRpcs<Rpcs, Payload, Failure>>;
```

### `Renderer`

Declare what a document can call before you load it. Main supplies the instances for those slots. In the renderer, `Renderer.run` ties the UI to the lifetime of the document.

#### `Renderer.entry`

```ts
const entry: <Keys extends string = never>(url: URL, options?: {
    readonly bindings: ReadonlyArray<Declaration<Keys>>;
}) => Entry<Keys>;
```

#### `Renderer.Entry`

The slot keys this document declares; main's `load` must bind exactly these.

```ts
interface Entry<Keys extends string = string> {
  readonly url: URL;
  readonly bindings: ReadonlyArray<Declaration<Keys>>;
}
```

#### `Renderer.inline`

A document main writes itself, with nothing behind it: a `data:text/html;base64,…` entry with
no bindings, since a `data:` page has an opaque origin and cannot load the renderer runtime.
Use it for a message with no capability behind it, such as a crash-loop breaker's parked page
or a fatal notice; a page that offers an action needs a `local` document bound to a capability
instead. Refuses an empty string with `Protocol`.

```ts
const inline: (html: string) => Entry<never>;
```

#### `Renderer.local`

A document shipped with the application: `path` resolves against `importMetaUrl` to a `file:`
URL, exactly as `entry(new URL(path, importMetaUrl), options)` would. `window.webContents.load`
checks that the resolved file exists before it configures the bridge or navigates, failing
`Protocol` and naming the path when it does not — this constructor stays inert and does no
filesystem work itself. Refuses, all with `Protocol` naming the path rather than an
undocumented `URIError` or a document outside the application: a `path` the URL constructor
cannot resolve (a bare `%` not part of a percent-escape, for instance); a `path` whose
resolved URL is not `file:` (an absolute `http:`/`https:` path, or `importMetaUrl` itself not
a `file:` URL); and a `path` that resolves above `importMetaUrl`'s own directory (a `..`
escape).

```ts
const local: <Keys extends string = never>(path: string, importMetaUrl: string, options?: {
    readonly bindings: ReadonlyArray<Declaration<Keys>>;
}) => Entry<Keys>;
```

#### `Renderer.pathOf`

The native path of a file the user dropped or chose in this document. Files that did not
come from the desktop have no path and fail with `Protocol`; the preload bridge answers
synchronously, so no main policy is involved: the user disclosed the file.

```ts
const pathOf: (file: File) => Effect.Effect<string, SewedError, RendererContext>;
```

#### `Renderer.run`

```ts
const run: <E>(entry: Entry, setup: Effect.Effect<unknown, E, RendererContext | ClientContext | Scope.Scope>) => Fiber.Fiber<void, E | SewedError>;
```

#### `Renderer.view`

A packaged view entry addressed by the `views:` scheme (used by Electrobun bundles, e.g.
`Renderer.view("mainview/index.html", { bindings })`). Stays inert and validates that the path
resolves cleanly under `views://` without parent-directory traversal.

```ts
const view: <Keys extends string = never>(path: string, options?: {
    readonly bindings: ReadonlyArray<Declaration<Keys>>;
}) => Entry<Keys>;
```

### `RendererContext`

```ts
class RendererContext extends RendererContext_base {}
```

### `SafeStorage`

#### `SafeStorage.Availability`

```ts
const Availability: Schema.Struct<{
    readonly available: Schema.Boolean;
    readonly backend: Schema.String;
}>;
type Availability = typeof Availability.Type;
```

#### `SafeStorage.Sealed`

Ciphertext with the backend that produced it, so stored secrets stay attributable across OS changes.

```ts
const Sealed: Schema.Struct<{
    readonly version: Schema.Literal<1>;
    readonly backend: Schema.String;
    readonly bytes: Bytes;
}>;
type Sealed = typeof Sealed.Type;
```

### `Screen`

#### `Screen.Bounds`

```ts
const Bounds: Schema.Struct<{
    readonly x: Schema.Finite;
    readonly y: Schema.Finite;
    readonly width: Schema.Finite;
    readonly height: Schema.Finite;
}>;
type Bounds = typeof Bounds.Type;
```

#### `Screen.Change`

```ts
const Change: Schema.Union<readonly [Schema.Struct<{
    readonly kind: Schema.Literal<"added">;
    readonly display: Schema.Struct<{
        readonly id: Schema.Finite;
        readonly label: Schema.String;
        readonly bounds: Schema.Struct<{
            readonly x: Schema.Finite;
            readonly y: Schema.Finite;
            readonly width: Schema.Finite;
            readonly height: Schema.Finite;
        }>;
        readonly workArea: Schema.Struct<{
            readonly x: Schema.Finite;
            readonly y: Schema.Finite;
            readonly width: Schema.Finite;
            readonly height: Schema.Finite;
        }>;
        readonly scaleFactor: Schema.Finite;
        readonly rotation: Schema.Finite;
        readonly internal: Schema.Boolean;
    }>;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"removed">;
    readonly display: Schema.Struct<{
        readonly id: Schema.Finite;
        readonly label: Schema.String;
        readonly bounds: Schema.Struct<{
            readonly x: Schema.Finite;
            readonly y: Schema.Finite;
            readonly width: Schema.Finite;
            readonly height: Schema.Finite;
        }>;
        readonly workArea: Schema.Struct<{
            readonly x: Schema.Finite;
            readonly y: Schema.Finite;
            readonly width: Schema.Finite;
            readonly height: Schema.Finite;
        }>;
        readonly scaleFactor: Schema.Finite;
        readonly rotation: Schema.Finite;
        readonly internal: Schema.Boolean;
    }>;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"metrics">;
    readonly display: Schema.Struct<{
        readonly id: Schema.Finite;
        readonly label: Schema.String;
        readonly bounds: Schema.Struct<{
            readonly x: Schema.Finite;
            readonly y: Schema.Finite;
            readonly width: Schema.Finite;
            readonly height: Schema.Finite;
        }>;
        readonly workArea: Schema.Struct<{
            readonly x: Schema.Finite;
            readonly y: Schema.Finite;
            readonly width: Schema.Finite;
            readonly height: Schema.Finite;
        }>;
        readonly scaleFactor: Schema.Finite;
        readonly rotation: Schema.Finite;
        readonly internal: Schema.Boolean;
    }>;
    readonly metrics: Schema.$Array<Schema.String>;
}>]>;
type Change = typeof Change.Type;
```

#### `Screen.Display`

```ts
const Display: Schema.Struct<{
    readonly id: Schema.Finite;
    readonly label: Schema.String;
    readonly bounds: Schema.Struct<{
        readonly x: Schema.Finite;
        readonly y: Schema.Finite;
        readonly width: Schema.Finite;
        readonly height: Schema.Finite;
    }>;
    readonly workArea: Schema.Struct<{
        readonly x: Schema.Finite;
        readonly y: Schema.Finite;
        readonly width: Schema.Finite;
        readonly height: Schema.Finite;
    }>;
    readonly scaleFactor: Schema.Finite;
    readonly rotation: Schema.Finite;
    readonly internal: Schema.Boolean;
}>;
type Display = typeof Display.Type;
```

#### `Screen.Point`

```ts
const Point: Schema.Struct<{
    readonly x: Schema.Finite;
    readonly y: Schema.Finite;
}>;
type Point = typeof Point.Type;
```

### `ServiceWorker`

#### `ServiceWorker.Event`

```ts
const Event: Schema.Union<readonly [Schema.Struct<{
    readonly kind: Schema.Literal<"registered">;
    readonly scope: Schema.String;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"status">;
    readonly versionId: Schema.Finite;
    readonly status: Schema.Literals<readonly ["starting", "running", "stopping", "stopped"]>;
}>]>;
type Event = typeof Event.Type;
```

#### `ServiceWorker.Info`

```ts
const Info: Schema.Struct<{
    readonly versionId: Schema.Finite;
    readonly scriptUrl: Schema.String;
    readonly scope: Schema.String;
    readonly renderProcessId: Schema.Finite;
}>;
type Info = typeof Info.Type;
```

#### `ServiceWorker.Started`

A worker that was started, or found running, for a scope.

```ts
const Started: Schema.Struct<{
    readonly versionId: Schema.Finite;
    readonly scope: Schema.String;
    readonly scriptUrl: Schema.String;
}>;
type Started = typeof Started.Type;
```

#### `ServiceWorker.Status`

```ts
const Status: Schema.Literals<readonly ["starting", "running", "stopping", "stopped"]>;
type Status = typeof Status.Type;
```

### `SessionStorage`

#### `SessionStorage.ClearData`

What `Session.clearData` clears. Every data type and every origin unless narrowed; `origins`
and `excludeOrigins` are alternatives. `originMatchingMode` says whether an origin's data is
cleared only where it is the top-level site or wherever it appears.

```ts
const ClearData: Schema.Struct<{
    readonly dataTypes: Schema.optionalKey<Schema.NonEmptyArray<Schema.Literals<readonly ["backgroundFetch", "cache", "cookies", "downloads", "fileSystems", "indexedDB", "localStorage", "serviceWorkers", "webSQL"]>>>;
    readonly origins: Schema.optionalKey<Schema.NonEmptyArray<Schema.String>>;
    readonly excludeOrigins: Schema.optionalKey<Schema.NonEmptyArray<Schema.String>>;
    readonly avoidClosingConnections: Schema.optionalKey<Schema.Boolean>;
    readonly originMatchingMode: Schema.optionalKey<Schema.Literals<readonly ["third-parties-included", "origin-in-all-contexts"]>>;
}>;
type ClearData = typeof ClearData.Type;
```

#### `SessionStorage.ClearOptions`

```ts
const ClearOptions: Schema.Union<readonly [Schema.Struct<{
    readonly kind: Schema.Literal<"session">;
    readonly storages: Schema.NonEmptyArray<Schema.Literals<readonly ["cookies", "filesystem", "indexdb", "localstorage", "shadercache", "serviceworkers", "cachestorage"]>>;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"origin">;
    readonly origin: Schema.String;
    readonly storages: Schema.NonEmptyArray<Schema.Literals<readonly ["localstorage", "indexdb", "serviceworkers", "cachestorage"]>>;
}>]>;
type ClearOptions = typeof ClearOptions.Type;
```

#### `SessionStorage.DataType`

```ts
const DataType: Schema.Literals<readonly ["backgroundFetch", "cache", "cookies", "downloads", "fileSystems", "indexedDB", "localStorage", "serviceWorkers", "webSQL"]>;
type DataType = typeof DataType.Type;
```

#### `SessionStorage.DictionaryEvent`

A spell checker dictionary file being fetched or becoming usable, by language code.

```ts
const DictionaryEvent: Schema.Struct<{
    readonly kind: Schema.Literals<readonly ["initialized", "download-begin", "download-success", "download-failure"]>;
    readonly language: Schema.String;
}>;
type DictionaryEvent = typeof DictionaryEvent.Type;
```

#### `SessionStorage.FileSystemAccess`

A page asking for a file or directory Chromium treats as sensitive.

```ts
const FileSystemAccess: Schema.Struct<{
    readonly origin: Schema.NullOr<Schema.String>;
    readonly document: Schema.NullOr<Schema.String>;
    readonly path: Schema.String;
    readonly isDirectory: Schema.Boolean;
}>;
type FileSystemAccess = typeof FileSystemAccess.Type;
```

#### `SessionStorage.OriginStorage`

```ts
const OriginStorage: Schema.Literals<readonly ["localstorage", "indexdb", "serviceworkers", "cachestorage"]>;
```

#### `SessionStorage.Preconnect`

An origin to open connections to ahead of use, and how many sockets (one when omitted).

```ts
const Preconnect: Schema.Struct<{
    readonly url: Schema.String;
    readonly numSockets: Schema.optionalKey<Schema.Int>;
}>;
type Preconnect = typeof Preconnect.Type;
```

#### `SessionStorage.PreloadScript`

A script the session runs before a frame's or a service worker's own scripts, in every web
contents that uses the session. `filePath` must be absolute.

```ts
const PreloadScript: Schema.Struct<{
    readonly type: Schema.Literals<readonly ["frame", "service-worker"]>;
    readonly filePath: Schema.String;
    readonly id: Schema.optionalKey<Schema.String>;
}>;
type PreloadScript = typeof PreloadScript.Type;
```

#### `SessionStorage.RegisteredPreloadScript`

```ts
const RegisteredPreloadScript: Schema.Struct<{
    readonly type: Schema.Literals<readonly ["frame", "service-worker"]>;
    readonly filePath: Schema.String;
    readonly id: Schema.String;
}>;
type RegisteredPreloadScript = typeof RegisteredPreloadScript.Type;
```

#### `SessionStorage.SharedDictionary`

One stored compression dictionary; times are milliseconds since the epoch.

```ts
const SharedDictionary: Schema.Struct<{
    readonly id: Schema.String;
    readonly dictionaryUrl: Schema.String;
    readonly match: Schema.String;
    readonly matchDestinations: Schema.$Array<Schema.String>;
    readonly hash: Schema.String;
    readonly size: Schema.Finite;
    readonly expirationDuration: Schema.Finite;
    readonly responseTime: Schema.Finite;
    readonly lastFetchTime: Schema.Finite;
    readonly lastUsedTime: Schema.Finite;
}>;
type SharedDictionary = typeof SharedDictionary.Type;
```

#### `SessionStorage.SharedDictionaryKey`

The isolation key a shared dictionary is stored under.

```ts
const SharedDictionaryKey: Schema.Struct<{
    readonly frameOrigin: Schema.String;
    readonly topFrameSite: Schema.String;
}>;
type SharedDictionaryKey = typeof SharedDictionaryKey.Type;
```

#### `SessionStorage.SharedDictionaryUsage`

```ts
const SharedDictionaryUsage: Schema.Struct<{
    readonly frameOrigin: Schema.String;
    readonly topFrameSite: Schema.String;
    readonly totalSizeBytes: Schema.Finite;
}>;
type SharedDictionaryUsage = typeof SharedDictionaryUsage.Type;
```

#### `SessionStorage.Storage`

```ts
const Storage: Schema.Literals<readonly ["cookies", "filesystem", "indexdb", "localstorage", "shadercache", "serviceworkers", "cachestorage"]>;
```

### `SewedError`

Handle failures by code. If the code is `Unknown`, the caller has no usable answer and the operation may have run. Check the result before repeating a write.

```ts
class SewedError extends SewedError_base {
  static readonly Code: Schema.Literals<
    readonly ["Closed", "Protocol", "Limit", "Startup", "Native", "Unknown"]
  >;
  static readonly Reason: Schema.Literals<
    readonly [
      "history/no-entry",
      "policy/denied",
      "transport/answer-over-limit",
      "transport/answer-refused",
      "transport/closed-before-send",
      "transport/lost-after-send",
      "transport/pending-bytes-limit",
      "transport/undecodable-answer",
      "transport/undecodable-request",
    ]
  >;
  static readonly isCode: <C extends SewedErrorCode>(
    code: C,
  ) => (error: unknown) => error is SewedError & {
    readonly code: C;
  };
  static readonly isReason: <R extends SewedErrorReason>(
    reason: R,
  ) => (error: unknown) => error is SewedError & {
    readonly reason: R;
  };
}
```

### `SewedErrorCode`

```ts
const SewedErrorCode: Schema.Literals<readonly ["Closed", "Protocol", "Limit", "Startup", "Native", "Unknown"]>;
type SewedErrorCode = typeof SewedErrorCode.Type;
```

### `SewedErrorReason`

Documented stable reasons attached to a `SewedError` when callers need to branch on a specific
cause beyond `code`.

```ts
const SewedErrorReason: Schema.Literals<readonly ["history/no-entry", "policy/denied", "transport/answer-over-limit", "transport/answer-refused", "transport/closed-before-send", "transport/lost-after-send", "transport/pending-bytes-limit", "transport/undecodable-answer", "transport/undecodable-request"]>;
type SewedErrorReason = typeof SewedErrorReason.Type;
```

### `Shell`

#### `Shell.capability`

The whole shell surface as one capability: `Shell.native` in `@sewed/core/main` carries the policy,
`Capability.client` reaches it from a document, and `Testing.Shell.memory` stands in for tests.

```ts
const capability: Capability.Capability<Rpc.Rpc<"beep", Schema.Struct<{}>, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"openExternal", Schema.Struct<{
    url: Schema.String;
}>, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"openPath", Schema.Struct<{
    path: Schema.String;
}>, Schema.Struct<{
    readonly opened: Schema.Boolean;
    readonly message: Schema.String;
}>, typeof SewedError, never, never> | Rpc.Rpc<"showItemInFolder", Schema.Struct<{
    path: Schema.String;
}>, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"trashItem", Schema.Struct<{
    path: Schema.String;
}>, Schema.Void, typeof SewedError, never, never>, "sewed/binding/shell">;
```

#### `Shell.Grants`

The path a scope has admitted, on top of whatever roots `Shell.native` was configured with.
`allow` grants one absolute path — a file, or a directory and everything under it — under the
same containment rule a configured root already uses, for as long as the caller's scope stays
open; closing the scope withdraws it, unless another open scope granted the same path too.

This is a plain, inert service declaration: it carries no Electron and no `node:` import, so it
is fine to declare here alongside {@link capability}, in a module every runtime can import. What
is privileged is a Layer that can ever produce a live instance of it — only `Shell.native` (in
`@sewed/core/main`) and `Testing.Shell.memory` build one, each from the very `operations` call that
checks every shell operation, so a grant is never a second, drifting copy of the containment
rule. `Grants` is a separate service from {@link capability}: `Capability.serve` only ever serves
a capability's own protocol, so a document bound to the shell has no route to widen its own
policy — only main code holding this service can.

```ts
class Grants extends Grants_base {}
```

#### `Shell.Mailto`

One exact recipient `openExternal` may address; other recipients never match.

```ts
const Mailto: Schema.Struct<{
    readonly kind: Schema.Literal<"mailto">;
    readonly address: Schema.String;
}>;
type Mailto = typeof Mailto.Type;
```

#### `Shell.OpenResult`

```ts
const OpenResult: Schema.Struct<{
    readonly opened: Schema.Boolean;
    readonly message: Schema.String;
}>;
type OpenResult = typeof OpenResult.Type;
```

#### `Shell.Options`

What a shell capability may reach. Every Layer that carries these options checks both before
the platform runs, so a served renderer call meets the same rules a main-side call does.

```ts
interface Options {
  /** Origins, documents, mail recipients, and match patterns `openExternal` may open. */
  readonly policy: Policy;
  /** Absolute directories whose contents `openPath`, `showItemInFolder`, and `trashItem` may touch. */
  readonly paths?: ReadonlyArray<string>;
}
```

#### `Shell.Policy`

Origins, documents, exact mail recipients, and match patterns that `openExternal` may reach;
nothing else opens. A pattern is the same `WebRequest.Pattern` navigation rules use: a wildcard
scheme, host, and path — `*`, `*`, `/*` — matches every http or https URL. Because
`openExternal` hands the URL straight to the operating system, a pattern's scheme is checked
again on top of its own syntax: the shell refuses `<all_urls>` and any scheme other than `*`,
`http`, `https`, or one `App.run` registers as standard. `file` is not a pattern scheme: a
pattern's path is matched against the URL as written, so a percent-encoded separator reaches it
undecoded and could grant a traversal a real path check would refuse. A local file goes through
`openPath` or `showItemInFolder` with a configured root instead, or an exact `document` rule
that compares one whole URL rather than matching a wildcard against it.

```ts
const Policy: Schema.$Array<Schema.Union<readonly [Schema.Struct<{
    readonly kind: Schema.Literal<"origin">;
    readonly origin: Schema.String;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"document">;
    readonly url: Schema.String;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"mailto">;
    readonly address: Schema.String;
}>, Schema.String]>>;
type Policy = typeof Policy.Type;
```

#### `Shell.protocol`

```ts
const protocol: RpcGroup.RpcGroup<Rpc.Rpc<"beep", Schema.Struct<{}>, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"openExternal", Schema.Struct<{
    url: Schema.String;
}>, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"openPath", Schema.Struct<{
    path: Schema.String;
}>, Schema.Struct<{
    readonly opened: Schema.Boolean;
    readonly message: Schema.String;
}>, typeof SewedError, never, never> | Rpc.Rpc<"showItemInFolder", Schema.Struct<{
    path: Schema.String;
}>, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"trashItem", Schema.Struct<{
    path: Schema.String;
}>, Schema.Void, typeof SewedError, never, never>>;
```

#### `Shell.Shortcut`

A Windows `.lnk` shortcut.

```ts
const Shortcut: Schema.Struct<{
    readonly target: Schema.String;
    readonly cwd: Schema.optionalKey<Schema.String>;
    readonly args: Schema.optionalKey<Schema.String>;
    readonly description: Schema.optionalKey<Schema.String>;
    readonly icon: Schema.optionalKey<Schema.String>;
    readonly iconIndex: Schema.optionalKey<Schema.Int>;
    readonly appUserModelId: Schema.optionalKey<Schema.String>;
    readonly toastActivatorClsid: Schema.optionalKey<Schema.String>;
}>;
type Shortcut = typeof Shortcut.Type;
```

### `SystemPreferences`

#### `SystemPreferences.Animation`

```ts
const Animation: Schema.Struct<{
    readonly shouldRenderRichAnimation: Schema.Boolean;
    readonly scrollAnimationsEnabledBySystem: Schema.Boolean;
    readonly prefersReducedMotion: Schema.Boolean;
}>;
type Animation = typeof Animation.Type;
```

#### `SystemPreferences.Appearance`

```ts
const Appearance: Schema.Literals<readonly ["dark", "light", "unknown"]>;
type Appearance = typeof Appearance.Type;
```

#### `SystemPreferences.CenterNotification`

A macOS notification center message; `userInfo` is `null` when it is not JSON.

```ts
const CenterNotification: Schema.Struct<{
    readonly event: Schema.String;
    readonly userInfo: Schema.Codec<Schema.Json, Schema.Json, never, never>;
    readonly object: Schema.String;
}>;
type CenterNotification = typeof CenterNotification.Type;
```

#### `SystemPreferences.Change`

```ts
const Change: Schema.Union<readonly [Schema.Struct<{
    readonly kind: Schema.Literal<"accent-color">;
    readonly color: Schema.String;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"color">;
}>]>;
type Change = typeof Change.Type;
```

#### `SystemPreferences.ColorName`

A Windows or macOS system color name; Electron validates the name itself.

```ts
const ColorName: Schema.String;
```

#### `SystemPreferences.Defaults`

Values registered as defaults in the macOS user defaults.

```ts
const Defaults: Schema.$Record<Schema.String, Schema.Union<readonly [Schema.String, Schema.Boolean, Schema.Finite]>>;
type Defaults = typeof Defaults.Type;
```

#### `SystemPreferences.MediaAccess`

```ts
const MediaAccess: Schema.Literals<readonly ["not-determined", "granted", "denied", "restricted", "unknown"]>;
type MediaAccess = typeof MediaAccess.Type;
```

#### `SystemPreferences.MediaKind`

```ts
const MediaKind: Schema.Literals<readonly ["microphone", "camera", "screen"]>;
type MediaKind = typeof MediaKind.Type;
```

#### `SystemPreferences.NotificationCenter`

Which macOS notification center: between applications, inside this one, or the workspace's.

```ts
const NotificationCenter: Schema.Literals<readonly ["distributed", "local", "workspace"]>;
type NotificationCenter = typeof NotificationCenter.Type;
```

#### `SystemPreferences.SystemColor`

```ts
const SystemColor: Schema.Literals<readonly ["blue", "brown", "gray", "green", "orange", "pink", "purple", "red", "yellow"]>;
type SystemColor = typeof SystemColor.Type;
```

#### `SystemPreferences.UserDefault`

One macOS user default, with the type it is stored as.

```ts
const UserDefault: Schema.Union<readonly [Schema.Struct<{
    readonly type: Schema.Literals<readonly ["string", "url"]>;
    readonly value: Schema.String;
}>, Schema.Struct<{
    readonly type: Schema.Literal<"boolean">;
    readonly value: Schema.Boolean;
}>, Schema.Struct<{
    readonly type: Schema.Literal<"integer">;
    readonly value: Schema.Int;
}>, Schema.Struct<{
    readonly type: Schema.Literals<readonly ["float", "double"]>;
    readonly value: Schema.Finite;
}>, Schema.Struct<{
    readonly type: Schema.Literal<"array">;
    readonly value: Schema.$Array<Schema.Unknown>;
}>, Schema.Struct<{
    readonly type: Schema.Literal<"dictionary">;
    readonly value: Schema.$Record<Schema.String, Schema.Unknown>;
}>]>;
type UserDefault = typeof UserDefault.Type;
```

#### `SystemPreferences.UserDefaultType`

How a macOS user default is stored; the same value reads differently under another type.

```ts
const UserDefaultType: Schema.Literals<readonly ["string", "boolean", "integer", "float", "double", "url", "array", "dictionary"]>;
type UserDefaultType = typeof UserDefaultType.Type;
```

### `TouchBar`

#### `TouchBar.Button`

```ts
interface Button {
  readonly kind: "button";
  readonly id: string;
  readonly label?: string;
  readonly accessibilityLabel?: string;
  readonly backgroundColor?: string;
  readonly icon?: string;
  readonly iconPosition?: typeof IconPosition.Type;
  readonly enabled?: boolean;
}
```

#### `TouchBar.ColorPicker`

```ts
interface ColorPicker {
  readonly kind: "color-picker";
  readonly id: string;
  readonly availableColors?: ReadonlyArray<string>;
  readonly selectedColor?: string;
}
```

#### `TouchBar.Group`

```ts
interface Group {
  readonly kind: "group";
  readonly items: ReadonlyArray<Item>;
}
```

#### `TouchBar.IconPosition`

```ts
const IconPosition: Schema.Literals<readonly ["left", "right", "overlay"]>;
```

#### `TouchBar.Interaction`

```ts
const Interaction: Schema.Union<readonly [Schema.Struct<{
    readonly kind: Schema.Literal<"click">;
    readonly id: Schema.String;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"slider">;
    readonly id: Schema.String;
    readonly value: Schema.Finite;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"segment">;
    readonly id: Schema.String;
    readonly index: Schema.Int;
    readonly selected: Schema.Boolean;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"color">;
    readonly id: Schema.String;
    readonly color: Schema.String;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"scrubber">;
    readonly id: Schema.String;
    readonly index: Schema.Int;
    readonly change: Schema.Literals<readonly ["select", "highlight"]>;
}>]>;
type Interaction = typeof Interaction.Type;
```

#### `TouchBar.Item`

```ts
type Item = Button | Label | Spacer | Slider | SegmentedControl | ColorPicker | Popover | Group | Scrubber | OtherItemsProxy;
const ItemSchema: Schema.Codec<Item>;
export { ItemSchema as Item };
```

#### `TouchBar.Label`

```ts
interface Label {
  readonly kind: "label";
  readonly label: string;
  readonly textColor?: string;
}
```

#### `TouchBar.Options`

A whole touch bar: item ids are unique across nested popovers and groups.

```ts
const Options: Schema.Struct<{
    readonly items: Schema.$Array<Schema.Codec<Item, Item, never, never>>;
    readonly escapeItem: Schema.optionalKey<Schema.Codec<Item, Item, never, never>>;
}>;
type Options = typeof Options.Type;
```

#### `TouchBar.OtherItemsProxy`

Where the system's own items go, such as the Control Strip; at most one per bar.

```ts
interface OtherItemsProxy {
  readonly kind: "other-items-proxy";
}
```

#### `TouchBar.Popover`

```ts
interface Popover {
  readonly kind: "popover";
  readonly id: string;
  readonly label?: string;
  readonly showCloseButton?: boolean;
  readonly items: ReadonlyArray<Item>;
}
```

#### `TouchBar.Scrubber`

A scrollable strip of items; selecting or passing over one reports its index.

```ts
interface Scrubber {
  readonly kind: "scrubber";
  readonly id: string;
  readonly items: ReadonlyArray<{
    readonly label?: string;
  }>;
  readonly selectedStyle?: "background" | "outline" | "none";
  readonly overlayStyle?: "background" | "outline" | "none";
  readonly showArrowButtons?: boolean;
  readonly mode?: "fixed" | "free";
  readonly continuous?: boolean;
}
```

#### `TouchBar.Segment`

```ts
interface Segment {
  readonly label?: string;
  readonly enabled?: boolean;
}
```

#### `TouchBar.SegmentedControl`

```ts
interface SegmentedControl {
  readonly kind: "segmented";
  readonly id: string;
  readonly segments: readonly [Segment, ...Array<Segment>];
  readonly selectedIndex?: number;
  readonly mode?: typeof SegmentedMode.Type;
  readonly segmentStyle?: typeof SegmentStyle.Type;
}
```

#### `TouchBar.SegmentedMode`

```ts
const SegmentedMode: Schema.Literals<readonly ["single", "multiple", "buttons"]>;
```

#### `TouchBar.SegmentStyle`

```ts
const SegmentStyle: Schema.Literals<readonly ["automatic", "rounded", "textured-rounded", "round-rect", "textured-square", "capsule", "small-square", "separated"]>;
```

#### `TouchBar.Slider`

```ts
interface Slider {
  readonly kind: "slider";
  readonly id: string;
  readonly label?: string;
  readonly value?: number;
  readonly minValue?: number;
  readonly maxValue?: number;
}
```

#### `TouchBar.Spacer`

```ts
interface Spacer {
  readonly kind: "spacer";
  readonly size?: typeof SpacerSize.Type;
}
```

#### `TouchBar.SpacerSize`

```ts
const SpacerSize: Schema.Literals<readonly ["small", "large", "flexible"]>;
```

### `Tray`

#### `Tray.Balloon`

A Windows notification balloon attached to the tray icon.

```ts
const Balloon: Schema.Struct<{
    readonly title: Schema.String;
    readonly content: Schema.String;
    readonly icon: Schema.optionalKey<Schema.Union<readonly [Schema.String, Binary.Bytes, Schema.Struct<{
        readonly representations: Schema.NonEmptyArray<Schema.Struct<{
            readonly scaleFactor: Schema.Finite;
            readonly bytes: Binary.Bytes;
        }>>;
    }>]>>;
    readonly iconType: Schema.optionalKey<Schema.Literals<readonly ["none", "info", "warning", "error", "custom"]>>;
    readonly largeIcon: Schema.optionalKey<Schema.Boolean>;
    readonly noSound: Schema.optionalKey<Schema.Boolean>;
    readonly respectQuietTime: Schema.optionalKey<Schema.Boolean>;
}>;
type Balloon = typeof Balloon.Type;
```

#### `Tray.Event`

```ts
const Event: Schema.Union<readonly [Schema.Struct<{
    readonly kind: Schema.Literal<"click">;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"right-click">;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"double-click">;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"menu-selection">;
    readonly selection: Schema.Union<readonly [Schema.Struct<{
        readonly kind: Schema.Literal<"command">;
        readonly id: Schema.String;
    }>, Schema.Struct<{
        readonly kind: Schema.Literal<"checkbox">;
        readonly id: Schema.String;
        readonly checked: Schema.Boolean;
    }>, Schema.Struct<{
        readonly kind: Schema.Literal<"radio">;
        readonly id: Schema.String;
    }>]>;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"middle-click">;
}>, Schema.Struct<{
    readonly kind: Schema.Literals<readonly ["mouse-enter", "mouse-leave", "mouse-move", "mouse-down", "mouse-up"]>;
    readonly x: Schema.Finite;
    readonly y: Schema.Finite;
}>, Schema.Struct<{
    readonly kind: Schema.Literals<readonly ["balloon-show", "balloon-click", "balloon-closed"]>;
}>, Schema.Struct<{
    readonly kind: Schema.Literals<readonly ["drag-enter", "drag-leave", "drag-end", "drop"]>;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"drop-files">;
    readonly files: Schema.$Array<Schema.String>;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"drop-text">;
    readonly text: Schema.String;
}>]>;
type Event = typeof Event.Type;
```

#### `Tray.MenuOptions`

```ts
const MenuOptions: Schema.Codec<MenuOptionsValue>;
type MenuOptions = MenuOptionsValue;
```

#### `Tray.Options`

```ts
const Options: Schema.Struct<{
    /** A path, encoded bytes, or multi-resolution `Image.Source`. */
    readonly icon: Schema.Union<readonly [Schema.String, Binary.Bytes, Schema.Struct<{
        readonly representations: Schema.NonEmptyArray<Schema.Struct<{
            readonly scaleFactor: Schema.Finite;
            readonly bytes: Binary.Bytes;
        }>>;
    }>]>;
    /**
     * Calls the native image's own `setTemplateImage(true)` — macOS semantics (a monochrome image
     * the system tints for light and dark menu bars) and a probed no-op elsewhere: `isTemplateImage`
     * stays `false` on Linux.
     */
    readonly template: Schema.optionalKey<Schema.Boolean>;
    readonly tooltip: Schema.optionalKey<Schema.String>;
    readonly menu: Schema.optionalKey<Schema.Codec<MenuOptionsValue, MenuOptionsValue, never, never>>;
}>;
type Options = typeof Options.Type;
```

### `Updater`

#### `Updater.capability`

Portable desktop auto-updater capability: `Updater.make` acquires an updater handle on either
Electron or Electrobun, `Updater.native(handle)` serves it as a Sewed capability, and
`Testing.desktop()` supplies a deterministic in-memory updater for tests.

```ts
const capability: Capability.Capability<Rpc.Rpc<"check", Schema.Void, Schema.Struct<{
    readonly status: Schema.Literals<readonly ["unsupported", "idle", "checking", "available", "downloading", "downloaded", "up-to-date", "installing", "error"]>;
    readonly currentVersion: Schema.String;
    readonly availableVersion: Schema.optionalKey<Schema.String>;
    readonly releaseNotes: Schema.optionalKey<Schema.String>;
    readonly percent: Schema.optionalKey<Schema.Finite>;
    readonly checkedAt: Schema.optionalKey<Schema.Finite>;
    readonly error: Schema.optionalKey<Schema.String>;
    readonly reason: Schema.optionalKey<Schema.String>;
}>, typeof SewedError, never, never> | Rpc.Rpc<"current", Schema.Void, Schema.Struct<{
    readonly status: Schema.Literals<readonly ["unsupported", "idle", "checking", "available", "downloading", "downloaded", "up-to-date", "installing", "error"]>;
    readonly currentVersion: Schema.String;
    readonly availableVersion: Schema.optionalKey<Schema.String>;
    readonly releaseNotes: Schema.optionalKey<Schema.String>;
    readonly percent: Schema.optionalKey<Schema.Finite>;
    readonly checkedAt: Schema.optionalKey<Schema.Finite>;
    readonly error: Schema.optionalKey<Schema.String>;
    readonly reason: Schema.optionalKey<Schema.String>;
}>, typeof SewedError, never, never> | Rpc.Rpc<"download", Schema.Void, Schema.Struct<{
    readonly status: Schema.Literals<readonly ["unsupported", "idle", "checking", "available", "downloading", "downloaded", "up-to-date", "installing", "error"]>;
    readonly currentVersion: Schema.String;
    readonly availableVersion: Schema.optionalKey<Schema.String>;
    readonly releaseNotes: Schema.optionalKey<Schema.String>;
    readonly percent: Schema.optionalKey<Schema.Finite>;
    readonly checkedAt: Schema.optionalKey<Schema.Finite>;
    readonly error: Schema.optionalKey<Schema.String>;
    readonly reason: Schema.optionalKey<Schema.String>;
}>, typeof SewedError, never, never> | Rpc.Rpc<"install", Schema.Void, Schema.Boolean, typeof SewedError, never, never> | Rpc.Rpc<"state", Schema.Void, RpcSchema.Stream<Schema.Struct<{
    readonly status: Schema.Literals<readonly ["unsupported", "idle", "checking", "available", "downloading", "downloaded", "up-to-date", "installing", "error"]>;
    readonly currentVersion: Schema.String;
    readonly availableVersion: Schema.optionalKey<Schema.String>;
    readonly releaseNotes: Schema.optionalKey<Schema.String>;
    readonly percent: Schema.optionalKey<Schema.Finite>;
    readonly checkedAt: Schema.optionalKey<Schema.Finite>;
    readonly error: Schema.optionalKey<Schema.String>;
    readonly reason: Schema.optionalKey<Schema.String>;
}>, typeof SewedError>, Schema.Never, never, never>, "sewed/binding/updater">;
```

#### `Updater.electronUpdateFeedUrl`

Electron Squirrel / `update.electronjs.org` feed URL for a GitHub repository.

```ts
const electronUpdateFeedUrl: (feed: GithubFeed, platform: string, arch: string, version: string) => string;
```

#### `Updater.Feed`

```ts
const Feed: Schema.Union<readonly [Schema.Struct<{
    readonly provider: Schema.Literal<"github">;
    readonly owner: Schema.String;
    readonly repo: Schema.String;
    readonly host: Schema.optionalKey<Schema.String>;
    readonly channel: Schema.optionalKey<Schema.String>;
    readonly prerelease: Schema.optionalKey<Schema.Boolean>;
}>, Schema.Struct<{
    readonly provider: Schema.Literal<"generic">;
    readonly url: Schema.String;
    readonly headers: Schema.optionalKey<Schema.$Record<Schema.String, Schema.String>>;
    readonly channel: Schema.optionalKey<Schema.String>;
}>, Schema.Struct<{
    readonly provider: Schema.Literal<"host">;
    readonly channel: Schema.optionalKey<Schema.String>;
}>]>;
type Feed = typeof Feed.Type;
```

#### `Updater.GenericFeed`

Generic HTTPS release bucket serving `latest*.yml` (Electron) and/or `update.json` (Electrobun).

```ts
const GenericFeed: Schema.Struct<{
    readonly provider: Schema.Literal<"generic">;
    readonly url: Schema.String;
    readonly headers: Schema.optionalKey<Schema.$Record<Schema.String, Schema.String>>;
    readonly channel: Schema.optionalKey<Schema.String>;
}>;
type GenericFeed = typeof GenericFeed.Type;
```

#### `Updater.GithubFeed`

GitHub Releases feed shared by Electron (`electron-updater` / Squirrel) and Electrobun (`bsdiff`).

```ts
const GithubFeed: Schema.Struct<{
    readonly provider: Schema.Literal<"github">;
    readonly owner: Schema.String;
    readonly repo: Schema.String;
    readonly host: Schema.optionalKey<Schema.String>;
    readonly channel: Schema.optionalKey<Schema.String>;
    readonly prerelease: Schema.optionalKey<Schema.Boolean>;
}>;
type GithubFeed = typeof GithubFeed.Type;
```

#### `Updater.githubReleaseBaseUrl`

Base download URL on GitHub Releases shared by Electrobun's `release.baseUrl` and generic feeds.

```ts
const githubReleaseBaseUrl: (feed: GithubFeed) => string;
```

#### `Updater.HostFeed`

Uses the host's packaged update metadata (`app-update.yml` on Electron, `version.json` on Electrobun).

```ts
const HostFeed: Schema.Struct<{
    readonly provider: Schema.Literal<"host">;
    readonly channel: Schema.optionalKey<Schema.String>;
}>;
type HostFeed = typeof HostFeed.Type;
```

#### `Updater.Options`

```ts
interface Options {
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
```

#### `Updater.protocol`

```ts
const protocol: RpcGroup.RpcGroup<Rpc.Rpc<"check", Schema.Void, Schema.Struct<{
    readonly status: Schema.Literals<readonly ["unsupported", "idle", "checking", "available", "downloading", "downloaded", "up-to-date", "installing", "error"]>;
    readonly currentVersion: Schema.String;
    readonly availableVersion: Schema.optionalKey<Schema.String>;
    readonly releaseNotes: Schema.optionalKey<Schema.String>;
    readonly percent: Schema.optionalKey<Schema.Finite>;
    readonly checkedAt: Schema.optionalKey<Schema.Finite>;
    readonly error: Schema.optionalKey<Schema.String>;
    readonly reason: Schema.optionalKey<Schema.String>;
}>, typeof SewedError, never, never> | Rpc.Rpc<"current", Schema.Void, Schema.Struct<{
    readonly status: Schema.Literals<readonly ["unsupported", "idle", "checking", "available", "downloading", "downloaded", "up-to-date", "installing", "error"]>;
    readonly currentVersion: Schema.String;
    readonly availableVersion: Schema.optionalKey<Schema.String>;
    readonly releaseNotes: Schema.optionalKey<Schema.String>;
    readonly percent: Schema.optionalKey<Schema.Finite>;
    readonly checkedAt: Schema.optionalKey<Schema.Finite>;
    readonly error: Schema.optionalKey<Schema.String>;
    readonly reason: Schema.optionalKey<Schema.String>;
}>, typeof SewedError, never, never> | Rpc.Rpc<"download", Schema.Void, Schema.Struct<{
    readonly status: Schema.Literals<readonly ["unsupported", "idle", "checking", "available", "downloading", "downloaded", "up-to-date", "installing", "error"]>;
    readonly currentVersion: Schema.String;
    readonly availableVersion: Schema.optionalKey<Schema.String>;
    readonly releaseNotes: Schema.optionalKey<Schema.String>;
    readonly percent: Schema.optionalKey<Schema.Finite>;
    readonly checkedAt: Schema.optionalKey<Schema.Finite>;
    readonly error: Schema.optionalKey<Schema.String>;
    readonly reason: Schema.optionalKey<Schema.String>;
}>, typeof SewedError, never, never> | Rpc.Rpc<"install", Schema.Void, Schema.Boolean, typeof SewedError, never, never> | Rpc.Rpc<"state", Schema.Void, RpcSchema.Stream<Schema.Struct<{
    readonly status: Schema.Literals<readonly ["unsupported", "idle", "checking", "available", "downloading", "downloaded", "up-to-date", "installing", "error"]>;
    readonly currentVersion: Schema.String;
    readonly availableVersion: Schema.optionalKey<Schema.String>;
    readonly releaseNotes: Schema.optionalKey<Schema.String>;
    readonly percent: Schema.optionalKey<Schema.Finite>;
    readonly checkedAt: Schema.optionalKey<Schema.Finite>;
    readonly error: Schema.optionalKey<Schema.String>;
    readonly reason: Schema.optionalKey<Schema.String>;
}>, typeof SewedError>, Schema.Never, never, never>>;
```

#### `Updater.State`

```ts
const State: Schema.Struct<{
    readonly status: Schema.Literals<readonly ["unsupported", "idle", "checking", "available", "downloading", "downloaded", "up-to-date", "installing", "error"]>;
    readonly currentVersion: Schema.String;
    readonly availableVersion: Schema.optionalKey<Schema.String>;
    readonly releaseNotes: Schema.optionalKey<Schema.String>;
    readonly percent: Schema.optionalKey<Schema.Finite>;
    readonly checkedAt: Schema.optionalKey<Schema.Finite>;
    readonly error: Schema.optionalKey<Schema.String>;
    readonly reason: Schema.optionalKey<Schema.String>;
}>;
type State = typeof State.Type;
```

#### `Updater.Status`

```ts
const Status: Schema.Literals<readonly ["unsupported", "idle", "checking", "available", "downloading", "downloaded", "up-to-date", "installing", "error"]>;
type Status = typeof Status.Type;
```

### `UtilityContext`

```ts
class UtilityContext extends UtilityContext_base {}
```

### `WebContents`

#### `WebContents.Activity`

What the page is doing right now, read once.

```ts
const Activity: Schema.Struct<{
    readonly loading: Schema.Boolean;
    readonly waitingForResponse: Schema.Boolean;
    readonly crashed: Schema.Boolean;
    readonly beingCaptured: Schema.Boolean;
    readonly backgroundThrottling: Schema.Boolean;
}>;
type Activity = typeof Activity.Type;
```

#### `WebContents.Audio`

```ts
const Audio: Schema.Struct<{
    readonly muted: Schema.Boolean;
    readonly audible: Schema.Boolean;
}>;
type Audio = typeof Audio.Type;
```

#### `WebContents.Blocked`

A window, webview, navigation, redirect, or download a policy denied.

```ts
const Blocked: Schema.Struct<{
    readonly kind: Schema.Literals<readonly ["navigation", "redirect", "popup", "webview", "download"]>;
    readonly url: Schema.String;
}>;
type Blocked = typeof Blocked.Type;
```

#### `WebContents.Capture`

What a capture answers instead of bare bytes: the PNG, its pixel size as the native image
itself reports it, and the display's scale factor for the area it captured. `width` and
`height` are always pixels, never DIPs — a consumer who wants bytes alone reads one field.

```ts
const Capture: Schema.Struct<{
    readonly bytes: Bytes;
    readonly width: Schema.Finite;
    readonly height: Schema.Finite;
    readonly scaleFactor: Schema.Finite;
}>;
type Capture = typeof Capture.Type;
```

#### `WebContents.CaptureOptions`

```ts
const CaptureOptions: Schema.Struct<{
    readonly rect: Schema.optionalKey<Schema.Struct<{
        readonly x: Schema.Finite;
        readonly y: Schema.Finite;
        readonly width: Schema.Finite;
        readonly height: Schema.Finite;
    }>>;
    readonly stayHidden: Schema.optionalKey<Schema.Boolean>;
    readonly stayAwake: Schema.optionalKey<Schema.Boolean>;
}>;
type CaptureOptions = typeof CaptureOptions.Type;
```

#### `WebContents.ConsoleMessage`

A console message a page logged; the stream is main-only and never served to renderers.

```ts
const ConsoleMessage: Schema.Struct<{
    readonly level: Schema.Literals<readonly ["debug", "info", "warning", "error"]>;
    readonly message: Schema.String;
    readonly lineNumber: Schema.Finite;
    readonly sourceId: Schema.String;
}>;
type ConsoleMessage = typeof ConsoleMessage.Type;
```

#### `WebContents.ContextMenu`

A request for a context menu, with what was under the pointer. Coordinates are in the page.

```ts
const ContextMenu: Schema.Struct<{
    readonly kind: Schema.Literal<"context-menu">;
    readonly x: Schema.Finite;
    readonly y: Schema.Finite;
    readonly pageUrl: Schema.String;
    readonly frameUrl: Schema.String;
    readonly linkUrl: Schema.String;
    readonly linkText: Schema.String;
    readonly sourceUrl: Schema.String;
    readonly mediaType: Schema.String;
    readonly hasImageContents: Schema.Boolean;
    readonly isEditable: Schema.Boolean;
    readonly selectionText: Schema.String;
    readonly misspelledWord: Schema.String;
    readonly dictionarySuggestions: Schema.$Array<Schema.String>;
    readonly source: Schema.String;
    readonly editFlags: Schema.Struct<{
        readonly canUndo: Schema.Boolean;
        readonly canRedo: Schema.Boolean;
        readonly canCut: Schema.Boolean;
        readonly canCopy: Schema.Boolean;
        readonly canPaste: Schema.Boolean;
        readonly canDelete: Schema.Boolean;
        readonly canSelectAll: Schema.Boolean;
    }>;
}>;
type ContextMenu = typeof ContextMenu.Type;
```

#### `WebContents.DeviceEmulation`

Emulates a device's screen for the page, as DevTools' device toolbar does.

```ts
const DeviceEmulation: Schema.Struct<{
    readonly screenPosition: Schema.Literals<readonly ["desktop", "mobile"]>;
    readonly screenSize: Schema.Struct<{
        readonly width: Schema.Int;
        readonly height: Schema.Int;
    }>;
    readonly viewPosition: Schema.Struct<{
        readonly x: Schema.Int;
        readonly y: Schema.Int;
    }>;
    /** `0` keeps the display's own scale factor. */
    readonly deviceScaleFactor: Schema.Finite;
    readonly viewSize: Schema.Struct<{
        readonly width: Schema.Int;
        readonly height: Schema.Int;
    }>;
    readonly scale: Schema.Finite;
}>;
type DeviceEmulation = typeof DeviceEmulation.Type;
```

#### `WebContents.DevToolsHostOptions`

What `openDevToolsIn` takes: the hosting view decides where DevTools are, so no `mode`.

```ts
const DevToolsHostOptions: Schema.Struct<{
    readonly activate: Schema.optionalKey<Schema.Boolean>;
}>;
type DevToolsHostOptions = typeof DevToolsHostOptions.Type;
```

#### `WebContents.DevToolsOptions`

```ts
const DevToolsOptions: Schema.Struct<{
    readonly mode: Schema.optionalKey<Schema.Literals<readonly ["left", "right", "bottom", "undocked", "detach"]>>;
    readonly activate: Schema.optionalKey<Schema.Boolean>;
}>;
type DevToolsOptions = typeof DevToolsOptions.Type;
```

#### `WebContents.DevToolsState`

```ts
const DevToolsState: Schema.Struct<{
    readonly opened: Schema.Boolean;
    readonly focused: Schema.Boolean;
    readonly title: Schema.String;
}>;
type DevToolsState = typeof DevToolsState.Type;
```

#### `WebContents.Drag`

Files dragged out of a page, by absolute path, and the image shown under the pointer.

```ts
const Drag: Schema.Struct<{
    readonly files: Schema.NonEmptyArray<Schema.String>;
    readonly icon: Schema.Union<readonly [Schema.String, Bytes, Schema.Struct<{
        readonly representations: Schema.NonEmptyArray<Schema.Struct<{
            readonly scaleFactor: Schema.Finite;
            readonly bytes: Bytes;
        }>>;
    }>]>;
}>;
type Drag = typeof Drag.Type;
```

#### `WebContents.EditCommand`

An editing command the focused frame runs, as a menu item or a key press would.

```ts
const EditCommand: Schema.Literals<readonly ["undo", "redo", "cut", "copy", "paste", "pasteAndMatchStyle", "delete", "selectAll", "unselect", "centerSelection", "scrollToTop", "scrollToBottom"]>;
type EditCommand = typeof EditCommand.Type;
```

#### `WebContents.EditFlags`

What the page says can be done with the selection or field a context menu was opened on.

```ts
const EditFlags: Schema.Struct<{
    readonly canUndo: Schema.Boolean;
    readonly canRedo: Schema.Boolean;
    readonly canCut: Schema.Boolean;
    readonly canCopy: Schema.Boolean;
    readonly canPaste: Schema.Boolean;
    readonly canDelete: Schema.Boolean;
    readonly canSelectAll: Schema.Boolean;
}>;
type EditFlags = typeof EditFlags.Type;
```

#### `WebContents.FindOptions`

```ts
const FindOptions: Schema.Struct<{
    readonly forward: Schema.optionalKey<Schema.Boolean>;
    readonly matchCase: Schema.optionalKey<Schema.Boolean>;
}>;
type FindOptions = typeof FindOptions.Type;
```

#### `WebContents.FindResult`

```ts
const FindResult: Schema.Struct<{
    readonly activeMatchOrdinal: Schema.Int;
    readonly matches: Schema.Int;
    readonly selectionArea: Schema.Struct<{
        readonly x: Schema.Finite;
        readonly y: Schema.Finite;
        readonly width: Schema.Finite;
        readonly height: Schema.Finite;
    }>;
    readonly finalUpdate: Schema.Boolean;
}>;
type FindResult = typeof FindResult.Type;
```

#### `WebContents.FindStop`

```ts
const FindStop: Schema.Literals<readonly ["clearSelection", "keepSelection", "activateSelection"]>;
type FindStop = typeof FindStop.Type;
```

#### `WebContents.FindText`

```ts
const FindText: Schema.String;
```

#### `WebContents.Frame`

One rendered frame: the whole frame as a BGRA bitmap, and the rectangle that changed since the
frame before, in device-independent pixels.

```ts
const Frame: Schema.Struct<{
    readonly bitmap: Schema.Struct<{
        readonly width: Schema.Int;
        readonly height: Schema.Int;
        readonly bytes: Bytes;
    }>;
    readonly dirty: Schema.Struct<{
        readonly x: Schema.Finite;
        readonly y: Schema.Finite;
        readonly width: Schema.Finite;
        readonly height: Schema.Finite;
    }>;
}>;
type Frame = typeof Frame.Type;
```

#### `WebContents.FrameAddress`

What names one frame: the process it runs in and its routing id there. A `FrameInfo` is one.

```ts
const FrameAddress: Schema.Struct<{
    readonly processId: Schema.Finite;
    readonly routingId: Schema.Finite;
}>;
type FrameAddress = typeof FrameAddress.Type;
```

#### `WebContents.FrameIdentity`

One frame of the page, named by the process it runs in and its routing id inside it.

```ts
const FrameIdentity: Schema.Struct<{
    readonly processId: Schema.Finite;
    readonly routingId: Schema.Finite;
    readonly isMainFrame: Schema.Boolean;
}>;
type FrameIdentity = typeof FrameIdentity.Type;
```

#### `WebContents.FrameInfo`

One frame of the page as it is now. `parent` is the routing id of the frame that embeds it.

```ts
const FrameInfo: Schema.Struct<{
    readonly processId: Schema.Finite;
    readonly routingId: Schema.Finite;
    readonly frameTreeNodeId: Schema.Finite;
    readonly token: Schema.String;
    readonly osProcessId: Schema.Finite;
    readonly isMainFrame: Schema.Boolean;
    readonly parent: Schema.NullOr<Schema.Finite>;
    /** The routing id of the frame at the top of this frame's tree, or `null` once it is gone. */
    readonly top: Schema.NullOr<Schema.Finite>;
    /** Whether the frame has been removed from its page and is only still running its unload. */
    readonly detached: Schema.Boolean;
    readonly url: Schema.String;
    readonly origin: Schema.String;
    readonly name: Schema.String;
    readonly visibilityState: Schema.String;
}>;
type FrameInfo = typeof FrameInfo.Type;
```

#### `WebContents.FrameOptions`

```ts
const FrameOptions: Schema.Struct<{
    /**
     * For a page that is not rendered offscreen: deliver only the rectangle that changed, as its
     * own bitmap, instead of the whole frame.
     */
    readonly onlyDirty: Schema.optionalKey<Schema.Boolean>;
}>;
type FrameOptions = typeof FrameOptions.Type;
```

#### `WebContents.FrameRate`

Frames per second for an offscreen page.

```ts
const FrameRate: Schema.Int;
type FrameRate = typeof FrameRate.Type;
```

#### `WebContents.History`

```ts
const History: Schema.Struct<{
    readonly index: Schema.Int;
    readonly entries: Schema.$Array<Schema.Struct<{
        readonly url: Schema.String;
        readonly title: Schema.String;
    }>>;
    readonly canGoBack: Schema.Boolean;
    readonly canGoForward: Schema.Boolean;
}>;
type History = typeof History.Type;
```

#### `WebContents.HistoryEntry`

```ts
const HistoryEntry: Schema.Struct<{
    readonly url: Schema.String;
    readonly title: Schema.String;
}>;
type HistoryEntry = typeof HistoryEntry.Type;
```

#### `WebContents.ImageAnimationPolicy`

```ts
const ImageAnimationPolicy: Schema.Literals<readonly ["animate", "animateOnce", "noAnimation"]>;
type ImageAnimationPolicy = typeof ImageAnimationPolicy.Type;
```

#### `WebContents.PageEvent`

Something the page did that main may want to react to. Each observer owns its own native
listeners, so a web contents nobody observes pays nothing for these.

```ts
const PageEvent: Schema.Union<readonly [Schema.Struct<{
    readonly kind: Schema.Literal<"context-menu">;
    readonly x: Schema.Finite;
    readonly y: Schema.Finite;
    readonly pageUrl: Schema.String;
    readonly frameUrl: Schema.String;
    readonly linkUrl: Schema.String;
    readonly linkText: Schema.String;
    readonly sourceUrl: Schema.String;
    readonly mediaType: Schema.String;
    readonly hasImageContents: Schema.Boolean;
    readonly isEditable: Schema.Boolean;
    readonly selectionText: Schema.String;
    readonly misspelledWord: Schema.String;
    readonly dictionarySuggestions: Schema.$Array<Schema.String>;
    readonly source: Schema.String;
    readonly editFlags: Schema.Struct<{
        readonly canUndo: Schema.Boolean;
        readonly canRedo: Schema.Boolean;
        readonly canCut: Schema.Boolean;
        readonly canCopy: Schema.Boolean;
        readonly canPaste: Schema.Boolean;
        readonly canDelete: Schema.Boolean;
        readonly canSelectAll: Schema.Boolean;
    }>;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"cursor">;
    readonly type: Schema.String;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"target-url">;
    readonly url: Schema.String;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"theme-color">;
    readonly color: Schema.NullOr<Schema.String>;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"html-full-screen">;
    readonly active: Schema.Boolean;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"dom-ready">;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"preload-error">;
    readonly path: Schema.String;
    readonly message: Schema.String;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"frame">;
    readonly change: Schema.Literals<readonly ["created", "navigated", "loaded"]>;
    readonly frame: Schema.Struct<{
        readonly processId: Schema.Finite;
        readonly routingId: Schema.Finite;
        readonly isMainFrame: Schema.Boolean;
    }>;
    /** The frame's URL, where Electron reports one: on `created` and `navigated`. */
    readonly url: Schema.optionalKey<Schema.String>;
    /** The response status of a `navigated` frame; `-1` for a navigation that is not HTTP. */
    readonly httpStatus: Schema.optionalKey<Schema.Finite>;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"devtools">;
    readonly change: Schema.Literals<readonly ["opened", "closed", "focused"]>;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"devtools-open-url">;
    readonly url: Schema.String;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"devtools-reload-page">;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"devtools-search-query">;
    readonly query: Schema.String;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"content-bounds-updated">;
    readonly bounds: Schema.Struct<{
        readonly x: Schema.Finite;
        readonly y: Schema.Finite;
        readonly width: Schema.Finite;
        readonly height: Schema.Finite;
    }>;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"preferred-size">;
    readonly width: Schema.Finite;
    readonly height: Schema.Finite;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"input">;
    readonly type: Schema.String;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"webview-attached">;
    readonly nativeId: Schema.Finite;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"frame-will-navigate">;
    readonly url: Schema.String;
    readonly isMainFrame: Schema.Boolean;
    readonly isSameDocument: Schema.Boolean;
}>]>;
type PageEvent = typeof PageEvent.Type;
```

#### `WebContents.PagePoint`

```ts
const PagePoint: Schema.Struct<{
    readonly x: Schema.Int;
    readonly y: Schema.Int;
}>;
type PagePoint = typeof PagePoint.Type;
```

#### `WebContents.Painting`

How an offscreen page is rendering.

```ts
const Painting: Schema.Struct<{
    readonly offscreen: Schema.Boolean;
    readonly painting: Schema.Boolean;
    readonly frameRate: Schema.Finite;
}>;
type Painting = typeof Painting.Type;
```

#### `WebContents.PdfOptions`

```ts
const PdfOptions: Schema.Struct<{
    readonly landscape: Schema.optionalKey<Schema.Boolean>;
    readonly displayHeaderFooter: Schema.optionalKey<Schema.Boolean>;
    readonly printBackground: Schema.optionalKey<Schema.Boolean>;
    readonly scale: Schema.optionalKey<Schema.Finite>;
    readonly pageSize: Schema.optionalKey<Schema.Union<readonly [Schema.Literals<readonly ["A0", "A1", "A2", "A3", "A4", "A5", "A6", "Legal", "Letter", "Tabloid", "Ledger"]>, Schema.Struct<{
        readonly width: Schema.Finite;
        readonly height: Schema.Finite;
    }>]>>;
    readonly margins: Schema.optionalKey<Schema.Struct<{
        readonly top: Schema.optionalKey<Schema.Finite>;
        readonly bottom: Schema.optionalKey<Schema.Finite>;
        readonly left: Schema.optionalKey<Schema.Finite>;
        readonly right: Schema.optionalKey<Schema.Finite>;
    }>>;
    readonly pageRanges: Schema.optionalKey<Schema.String>;
    readonly headerTemplate: Schema.optionalKey<Schema.String>;
    readonly footerTemplate: Schema.optionalKey<Schema.String>;
    readonly preferCSSPageSize: Schema.optionalKey<Schema.Boolean>;
    readonly generateTaggedPDF: Schema.optionalKey<Schema.Boolean>;
    readonly generateDocumentOutline: Schema.optionalKey<Schema.Boolean>;
}>;
type PdfOptions = typeof PdfOptions.Type;
```

#### `WebContents.PdfPageSize`

A named page size, including Ledger, or custom dimensions in inches.

```ts
const PdfPageSize: Schema.Union<readonly [Schema.Literals<readonly ["A0", "A1", "A2", "A3", "A4", "A5", "A6", "Legal", "Letter", "Tabloid", "Ledger"]>, Schema.Struct<{
    readonly width: Schema.Finite;
    readonly height: Schema.Finite;
}>]>;
type PdfPageSize = typeof PdfPageSize.Type;
```

#### `WebContents.Printer`

A printer the system offers.

```ts
const Printer: Schema.Struct<{
    readonly name: Schema.String;
    readonly displayName: Schema.String;
    readonly description: Schema.String;
}>;
type Printer = typeof Printer.Type;
```

#### `WebContents.PrintOptions`

```ts
const PrintOptions: Schema.Struct<{
    readonly silent: Schema.optionalKey<Schema.Boolean>;
    readonly printBackground: Schema.optionalKey<Schema.Boolean>;
    readonly deviceName: Schema.optionalKey<Schema.String>;
    readonly color: Schema.optionalKey<Schema.Boolean>;
    readonly landscape: Schema.optionalKey<Schema.Boolean>;
    readonly scaleFactor: Schema.optionalKey<Schema.Finite>;
    readonly pagesPerSheet: Schema.optionalKey<Schema.Int>;
    readonly collate: Schema.optionalKey<Schema.Boolean>;
    readonly copies: Schema.optionalKey<Schema.Int>;
    readonly pageRanges: Schema.optionalKey<Schema.$Array<Schema.Struct<{
        readonly from: Schema.Int;
        readonly to: Schema.Int;
    }>>>;
    readonly duplexMode: Schema.optionalKey<Schema.Literals<readonly ["simplex", "shortEdge", "longEdge"]>>;
    readonly header: Schema.optionalKey<Schema.String>;
    readonly footer: Schema.optionalKey<Schema.String>;
    readonly pageSize: Schema.optionalKey<Schema.Union<readonly [Schema.Literals<readonly ["A0", "A1", "A2", "A3", "A4", "A5", "A6", "Legal", "Letter", "Tabloid"]>, Schema.Struct<{
        readonly width: Schema.Finite;
        readonly height: Schema.Finite;
    }>]>>;
    readonly margins: Schema.optionalKey<Schema.Struct<{
        readonly marginType: Schema.optionalKey<Schema.Literals<readonly ["default", "none", "printableArea", "custom"]>>;
        readonly top: Schema.optionalKey<Schema.Int>;
        readonly bottom: Schema.optionalKey<Schema.Int>;
        readonly left: Schema.optionalKey<Schema.Int>;
        readonly right: Schema.optionalKey<Schema.Int>;
    }>>;
}>;
type PrintOptions = typeof PrintOptions.Type;
```

#### `WebContents.PrintPageSize`

A named page size or custom dimensions in microns.

```ts
const PrintPageSize: Schema.Union<readonly [Schema.Literals<readonly ["A0", "A1", "A2", "A3", "A4", "A5", "A6", "Legal", "Letter", "Tabloid"]>, Schema.Struct<{
    readonly width: Schema.Finite;
    readonly height: Schema.Finite;
}>]>;
type PrintPageSize = typeof PrintPageSize.Type;
```

#### `WebContents.Responsiveness`

```ts
const Responsiveness: Schema.Union<readonly [Schema.Struct<{
    readonly status: Schema.Literal<"unknown">;
}>, Schema.Struct<{
    readonly status: Schema.Literals<readonly ["responsive", "unresponsive"]>;
    readonly processId: Schema.Int;
}>]>;
type Responsiveness = typeof Responsiveness.Type;
```

#### `WebContents.SaveType`

```ts
const SaveType: Schema.Literals<readonly ["HTMLOnly", "HTMLComplete", "MHTML"]>;
type SaveType = typeof SaveType.Type;
```

#### `WebContents.Search`

One search over a document: its results end when it stops or a new search replaces it.

```ts
interface Search {
  readonly results: Stream.Stream<FindResult, SewedError, MainContext>;
  readonly next: (forward?: boolean) => Effect.Effect<void, SewedError, MainContext>;
  readonly stop: (action?: FindStop) => Effect.Effect<void, SewedError, MainContext>;
}
```

#### `WebContents.SelectionAdjustment`

How far to move the selection's ends, in characters; a negative number moves backwards.

```ts
const SelectionAdjustment: Schema.Struct<{
    readonly start: Schema.optionalKey<Schema.Int>;
    readonly end: Schema.optionalKey<Schema.Int>;
}>;
type SelectionAdjustment = typeof SelectionAdjustment.Type;
```

#### `WebContents.Settled`

What `back`, `forward`, and `go` answer once the navigation they started has settled — the
state stream's `Ready` or `Failed` branch, never `idle`, `loading`, or `gone`. A history move
cannot itself crash the renderer or leave the page unstarted.

```ts
const Settled: Schema.Union<readonly [Schema.Struct<{
    readonly status: Schema.Literal<"ready">;
    readonly url: Schema.String;
    readonly processId: Schema.Finite;
    readonly httpStatus: Schema.Finite;
}>, Schema.Struct<{
    readonly status: Schema.Literal<"failed">;
    readonly url: Schema.String;
    readonly code: Schema.Finite;
    readonly description: Schema.String;
}>]>;
type Settled = typeof Settled.Type;
```

#### `WebContents.SharedWorker`

A shared worker the page started.

```ts
const SharedWorker: Schema.Struct<{
    readonly id: Schema.String;
    readonly url: Schema.String;
}>;
type SharedWorker = typeof SharedWorker.Type;
```

#### `WebContents.Snapshot`

`webContents.current`'s own answer: the same six values its streams (`state`, `history`,
`title`, `favicons`, `zoom`, `audio`) last published, read fresh rather than waited for.

```ts
const Snapshot: Schema.Struct<{
    readonly state: Schema.Union<readonly [Schema.Struct<{
        readonly status: Schema.Literal<"idle">;
    }>, Schema.Struct<{
        readonly status: Schema.Literal<"loading">;
        readonly url: Schema.String;
    }>, Schema.Struct<{
        readonly status: Schema.Literal<"ready">;
        readonly url: Schema.String;
        readonly processId: Schema.Finite;
        readonly httpStatus: Schema.Finite;
    }>, Schema.Struct<{
        readonly status: Schema.Literal<"failed">;
        readonly url: Schema.String;
        readonly code: Schema.Finite;
        readonly description: Schema.String;
    }>, Schema.Struct<{
        readonly status: Schema.Literal<"gone">;
        readonly reason: Schema.String;
        readonly exitCode: Schema.Finite;
    }>]>;
    readonly history: Schema.Struct<{
        readonly index: Schema.Int;
        readonly entries: Schema.$Array<Schema.Struct<{
            readonly url: Schema.String;
            readonly title: Schema.String;
        }>>;
        readonly canGoBack: Schema.Boolean;
        readonly canGoForward: Schema.Boolean;
    }>;
    readonly title: Schema.String;
    readonly favicons: Schema.$Array<Schema.String>;
    readonly zoom: Schema.Struct<{
        readonly factor: Schema.Finite;
    }>;
    readonly audio: Schema.Struct<{
        readonly muted: Schema.Boolean;
        readonly audible: Schema.Boolean;
    }>;
}>;
type Snapshot = typeof Snapshot.Type;
```

#### `WebContents.State`

```ts
const State: Schema.Union<readonly [Schema.Struct<{
    readonly status: Schema.Literal<"idle">;
}>, Schema.Struct<{
    readonly status: Schema.Literal<"loading">;
    readonly url: Schema.String;
}>, Schema.Struct<{
    readonly status: Schema.Literal<"ready">;
    readonly url: Schema.String;
    readonly processId: Schema.Finite;
    readonly httpStatus: Schema.Finite;
}>, Schema.Struct<{
    readonly status: Schema.Literal<"failed">;
    readonly url: Schema.String;
    readonly code: Schema.Finite;
    readonly description: Schema.String;
}>, Schema.Struct<{
    readonly status: Schema.Literal<"gone">;
    readonly reason: Schema.String;
    readonly exitCode: Schema.Finite;
}>]>;
type State = typeof State.Type;
```

#### `WebContents.StyleOptions`

```ts
const StyleOptions: Schema.Struct<{
    readonly origin: Schema.optionalKey<Schema.Literals<readonly ["author", "user"]>>;
}>;
type StyleOptions = typeof StyleOptions.Type;
```

#### `WebContents.UdpPortRange`

The UDP ports WebRTC may use; both zero lifts the restriction.

```ts
const UdpPortRange: Schema.Struct<{
    readonly min: Schema.Int;
    readonly max: Schema.Int;
}>;
type UdpPortRange = typeof UdpPortRange.Type;
```

#### `WebContents.VisualZoomLimits`

Pinch-zoom limits, as scale factors: `1` to `1` disables pinch zoom.

```ts
const VisualZoomLimits: Schema.Struct<{
    readonly minimum: Schema.Finite;
    readonly maximum: Schema.Finite;
}>;
type VisualZoomLimits = typeof VisualZoomLimits.Type;
```

#### `WebContents.WebRtc`

```ts
const WebRtc: Schema.Struct<{
    readonly ipHandlingPolicy: Schema.String;
    readonly udpPortRange: Schema.Struct<{
        readonly min: Schema.Int;
        readonly max: Schema.Int;
    }>;
}>;
type WebRtc = typeof WebRtc.Type;
```

#### `WebContents.WebRtcIpHandlingPolicy`

```ts
const WebRtcIpHandlingPolicy: Schema.Literals<readonly ["default", "default_public_interface_only", "default_public_and_private_interfaces", "disable_non_proxied_udp"]>;
type WebRtcIpHandlingPolicy = typeof WebRtcIpHandlingPolicy.Type;
```

#### `WebContents.Zoom`

```ts
const Zoom: Schema.Struct<{
    readonly factor: Schema.Finite;
}>;
type Zoom = typeof Zoom.Type;
```

#### `WebContents.ZoomFactor`

```ts
const ZoomFactor: Schema.Finite;
```

#### `WebContents.ZoomLevel`

Chromium's zoom level: `0` is 100%, and each step up or down scales by 20%.

```ts
const ZoomLevel: Schema.Finite;
type ZoomLevel = typeof ZoomLevel.Type;
```

#### `WebContents.ZoomMode`

How a page's zoom is scoped: per origin (`default`), per page, set by the application, or off.

```ts
const ZoomMode: Schema.Literals<readonly ["default", "isolated", "manual", "disabled"]>;
type ZoomMode = typeof ZoomMode.Type;
```

### `WebRequest`

#### `WebRequest.Body`

The upload data a request carried, kept within the filter's byte cap.

```ts
const Body: Schema.Struct<{
    readonly parts: Schema.$Array<Schema.Union<readonly [Schema.Struct<{
        readonly kind: Schema.Literal<"bytes">;
        readonly bytes: Bytes;
    }>, Schema.Struct<{
        readonly kind: Schema.Literal<"file">;
        readonly path: Schema.String;
        readonly offset: Schema.optionalKey<Schema.Finite>;
        readonly length: Schema.optionalKey<Schema.Finite>;
        readonly modificationTime: Schema.optionalKey<Schema.Finite>;
    }>, Schema.Struct<{
        readonly kind: Schema.Literal<"blob">;
        readonly id: Schema.String;
        readonly bytes: Schema.optionalKey<Bytes>;
    }>]>>;
    readonly bytes: Schema.Finite;
    readonly truncated: Schema.Boolean;
}>;
type Body = typeof Body.Type;
```

#### `WebRequest.BodyFilter`

Asks the request stage for upload data, capped in bytes; blobs are read or referenced.

```ts
const BodyFilter: Schema.Struct<{
    readonly maxBytes: Schema.Int;
    readonly blobs: Schema.Literals<readonly ["resolve", "reference"]>;
}>;
type BodyFilter = typeof BodyFilter.Type;
```

#### `WebRequest.compilePattern`

Compiles a Chromium match pattern such as `https://*.example.com/api/*` or `<all_urls>` into
a URL predicate. A wildcard scheme matches http and https; a `*.` host prefix matches the host
and its subdomains; a `*` in the path matches any characters. Numeric ports must be within
0-65535; explicit default ports match URLs whose parser has omitted that port.

```ts
const compilePattern: (pattern: string) => ((url: URL) => boolean);
```

#### `WebRequest.Event`

Observation-only stages of a request's life; deciders never see these.

```ts
const Event: Schema.Union<readonly [Schema.Struct<{
    readonly id: Schema.Finite;
    readonly url: Schema.String;
    readonly method: Schema.String;
    readonly resourceType: Schema.Literals<readonly ["mainFrame", "subFrame", "stylesheet", "script", "image", "font", "object", "xhr", "ping", "cspReport", "media", "webSocket", "other"]>;
    readonly referrer: Schema.String;
    readonly timestamp: Schema.Finite;
    readonly webContentsId: Schema.optionalKey<Schema.Finite>;
    readonly sourceId: Schema.optionalKey<Schema.String>;
    readonly stage: Schema.Literal<"sent">;
    readonly headers: Schema.$Record<Schema.String, Schema.String>;
}>, Schema.Struct<{
    readonly id: Schema.Finite;
    readonly url: Schema.String;
    readonly method: Schema.String;
    readonly resourceType: Schema.Literals<readonly ["mainFrame", "subFrame", "stylesheet", "script", "image", "font", "object", "xhr", "ping", "cspReport", "media", "webSocket", "other"]>;
    readonly referrer: Schema.String;
    readonly timestamp: Schema.Finite;
    readonly webContentsId: Schema.optionalKey<Schema.Finite>;
    readonly sourceId: Schema.optionalKey<Schema.String>;
    readonly fromCache: Schema.Boolean;
    readonly stage: Schema.Literal<"response">;
    readonly statusCode: Schema.Finite;
    readonly statusLine: Schema.String;
    readonly headers: Schema.$Record<Schema.String, Schema.$Array<Schema.String>>;
}>, Schema.Struct<{
    readonly id: Schema.Finite;
    readonly url: Schema.String;
    readonly method: Schema.String;
    readonly resourceType: Schema.Literals<readonly ["mainFrame", "subFrame", "stylesheet", "script", "image", "font", "object", "xhr", "ping", "cspReport", "media", "webSocket", "other"]>;
    readonly referrer: Schema.String;
    readonly timestamp: Schema.Finite;
    readonly webContentsId: Schema.optionalKey<Schema.Finite>;
    readonly sourceId: Schema.optionalKey<Schema.String>;
    readonly fromCache: Schema.Boolean;
    readonly stage: Schema.Literal<"redirect">;
    readonly statusCode: Schema.Finite;
    readonly redirectUrl: Schema.String;
}>, Schema.Struct<{
    readonly id: Schema.Finite;
    readonly url: Schema.String;
    readonly method: Schema.String;
    readonly resourceType: Schema.Literals<readonly ["mainFrame", "subFrame", "stylesheet", "script", "image", "font", "object", "xhr", "ping", "cspReport", "media", "webSocket", "other"]>;
    readonly referrer: Schema.String;
    readonly timestamp: Schema.Finite;
    readonly webContentsId: Schema.optionalKey<Schema.Finite>;
    readonly sourceId: Schema.optionalKey<Schema.String>;
    readonly fromCache: Schema.Boolean;
    readonly stage: Schema.Literal<"completed">;
    readonly statusCode: Schema.Finite;
    readonly statusLine: Schema.String;
}>, Schema.Struct<{
    readonly id: Schema.Finite;
    readonly url: Schema.String;
    readonly method: Schema.String;
    readonly resourceType: Schema.Literals<readonly ["mainFrame", "subFrame", "stylesheet", "script", "image", "font", "object", "xhr", "ping", "cspReport", "media", "webSocket", "other"]>;
    readonly referrer: Schema.String;
    readonly timestamp: Schema.Finite;
    readonly webContentsId: Schema.optionalKey<Schema.Finite>;
    readonly sourceId: Schema.optionalKey<Schema.String>;
    readonly fromCache: Schema.Boolean;
    readonly stage: Schema.Literal<"error">;
    readonly error: Schema.String;
}>]>;
type Event = typeof Event.Type;
```

#### `WebRequest.Filter`

Which requests a set of deciders sees; patterns follow Chromium's match pattern syntax.

```ts
const Filter: Schema.Struct<{
    readonly urls: Schema.NonEmptyArray<Schema.String>;
    readonly types: Schema.optionalKey<Schema.NonEmptyArray<Schema.Literals<readonly ["mainFrame", "subFrame", "stylesheet", "script", "image", "font", "object", "xhr", "ping", "cspReport", "media", "webSocket", "other"]>>>;
    readonly body: Schema.optionalKey<Schema.Struct<{
        readonly maxBytes: Schema.Int;
        readonly blobs: Schema.Literals<readonly ["resolve", "reference"]>;
    }>>;
}>;
type Filter = typeof Filter.Type;
```

#### `WebRequest.Pattern`

```ts
const Pattern: Schema.String;
```

#### `WebRequest.ReadBody`

Reads the body a request carried, assembled lazily so one install over `<all_urls>` pays for it
only on the request whose decider actually calls this. Fails `Limit` when the assembled body
would exceed its own `maxBytes` — unlike the install-time `body` option, which truncates rather
than fails, because a decider that explicitly asked should not silently receive less than it
asked for and mistake it for the whole body.

```ts
interface ReadBody {
  (options?: ReadBodyOptions): Effect.Effect<Body, SewedError>;
}
```

#### `WebRequest.ReadBodyOptions`

What `request.readBody(options?)` assembles under, all optional: a field left out takes the
install's own `body` filter option when it named one, else `{ maxBytes: 3_000_000, blobs:
"reference" }`, chosen per install since two installs on the same request may ask differently.

```ts
const ReadBodyOptions: Schema.Struct<{
    readonly maxBytes: Schema.optionalKey<Schema.Int>;
    readonly blobs: Schema.optionalKey<Schema.Literals<readonly ["resolve", "reference"]>>;
}>;
type ReadBodyOptions = typeof ReadBodyOptions.Type;
```

#### `WebRequest.Request`

```ts
const Request: Schema.Struct<{
    readonly id: Schema.Finite;
    readonly url: Schema.String;
    readonly method: Schema.String;
    readonly resourceType: Schema.Literals<readonly ["mainFrame", "subFrame", "stylesheet", "script", "image", "font", "object", "xhr", "ping", "cspReport", "media", "webSocket", "other"]>;
    readonly referrer: Schema.String;
    readonly timestamp: Schema.Finite;
    readonly webContentsId: Schema.optionalKey<Schema.Finite>;
    readonly sourceId: Schema.optionalKey<Schema.String>;
    readonly body: Schema.optionalKey<Schema.Struct<{
        readonly parts: Schema.$Array<Schema.Union<readonly [Schema.Struct<{
            readonly kind: Schema.Literal<"bytes">;
            readonly bytes: Bytes;
        }>, Schema.Struct<{
            readonly kind: Schema.Literal<"file">;
            readonly path: Schema.String;
            readonly offset: Schema.optionalKey<Schema.Finite>;
            readonly length: Schema.optionalKey<Schema.Finite>;
            readonly modificationTime: Schema.optionalKey<Schema.Finite>;
        }>, Schema.Struct<{
            readonly kind: Schema.Literal<"blob">;
            readonly id: Schema.String;
            readonly bytes: Schema.optionalKey<Bytes>;
        }>]>>;
        readonly bytes: Schema.Finite;
        readonly truncated: Schema.Boolean;
    }>>;
}>;
type Request = typeof Request.Type;
```

#### `WebRequest.RequestDecision`

```ts
const RequestDecision: Schema.Union<readonly [Schema.Struct<{
    readonly kind: Schema.Literal<"allow">;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"block">;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"redirect">;
    readonly url: Schema.String;
}>]>;
type RequestDecision = typeof RequestDecision.Type;
```

#### `WebRequest.RequestEvent`

The request stage's own event: everything {@link Request} carries, plus the lazy `readBody`.
Only this stage carries upload data — the two header stages refuse a filter that asks for a
`body` at all — so only this event schema, `Decidables.Session.Request`'s own, gains the field.

```ts
const RequestEvent: Schema.Struct<{
    readonly id: Schema.Finite;
    readonly url: Schema.String;
    readonly method: Schema.String;
    readonly resourceType: Schema.Literals<readonly ["mainFrame", "subFrame", "stylesheet", "script", "image", "font", "object", "xhr", "ping", "cspReport", "media", "webSocket", "other"]>;
    readonly referrer: Schema.String;
    readonly timestamp: Schema.Finite;
    readonly webContentsId: Schema.optionalKey<Schema.Finite>;
    readonly sourceId: Schema.optionalKey<Schema.String>;
    readonly body: Schema.optionalKey<Schema.Struct<{
        readonly parts: Schema.$Array<Schema.Union<readonly [Schema.Struct<{
            readonly kind: Schema.Literal<"bytes">;
            readonly bytes: Bytes;
        }>, Schema.Struct<{
            readonly kind: Schema.Literal<"file">;
            readonly path: Schema.String;
            readonly offset: Schema.optionalKey<Schema.Finite>;
            readonly length: Schema.optionalKey<Schema.Finite>;
            readonly modificationTime: Schema.optionalKey<Schema.Finite>;
        }>, Schema.Struct<{
            readonly kind: Schema.Literal<"blob">;
            readonly id: Schema.String;
            readonly bytes: Schema.optionalKey<Bytes>;
        }>]>>;
        readonly bytes: Schema.Finite;
        readonly truncated: Schema.Boolean;
    }>>;
    readonly readBody: Schema.declare<ReadBody, ReadBody>;
}>;
type RequestEvent = typeof RequestEvent.Type;
```

#### `WebRequest.RequestHeaders`

```ts
const RequestHeaders: Schema.Struct<{
    readonly id: Schema.Finite;
    readonly url: Schema.String;
    readonly method: Schema.String;
    readonly resourceType: Schema.Literals<readonly ["mainFrame", "subFrame", "stylesheet", "script", "image", "font", "object", "xhr", "ping", "cspReport", "media", "webSocket", "other"]>;
    readonly referrer: Schema.String;
    readonly timestamp: Schema.Finite;
    readonly webContentsId: Schema.optionalKey<Schema.Finite>;
    readonly sourceId: Schema.optionalKey<Schema.String>;
    readonly headers: Schema.$Record<Schema.String, Schema.String>;
}>;
type RequestHeaders = typeof RequestHeaders.Type;
```

#### `WebRequest.RequestHeadersDecision`

```ts
const RequestHeadersDecision: Schema.Union<readonly [Schema.Struct<{
    readonly kind: Schema.Literal<"allow">;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"block">;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"headers">;
    readonly headers: Schema.$Record<Schema.String, Schema.String>;
}>]>;
type RequestHeadersDecision = typeof RequestHeadersDecision.Type;
```

#### `WebRequest.ResourceType`

```ts
const ResourceType: Schema.Literals<readonly ["mainFrame", "subFrame", "stylesheet", "script", "image", "font", "object", "xhr", "ping", "cspReport", "media", "webSocket", "other"]>;
type ResourceType = typeof ResourceType.Type;
```

#### `WebRequest.Response`

```ts
const Response: Schema.Struct<{
    readonly id: Schema.Finite;
    readonly url: Schema.String;
    readonly method: Schema.String;
    readonly resourceType: Schema.Literals<readonly ["mainFrame", "subFrame", "stylesheet", "script", "image", "font", "object", "xhr", "ping", "cspReport", "media", "webSocket", "other"]>;
    readonly referrer: Schema.String;
    readonly timestamp: Schema.Finite;
    readonly webContentsId: Schema.optionalKey<Schema.Finite>;
    readonly sourceId: Schema.optionalKey<Schema.String>;
    readonly statusLine: Schema.String;
    readonly statusCode: Schema.Finite;
    readonly headers: Schema.$Record<Schema.String, Schema.$Array<Schema.String>>;
}>;
type Response = typeof Response.Type;
```

#### `WebRequest.ResponseDecision`

```ts
const ResponseDecision: Schema.Union<readonly [Schema.Struct<{
    readonly kind: Schema.Literal<"allow">;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"block">;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"headers">;
    readonly headers: Schema.$Record<Schema.String, Schema.$Array<Schema.String>>;
    readonly statusLine: Schema.optionalKey<Schema.String>;
}>]>;
type ResponseDecision = typeof ResponseDecision.Type;
```

#### `WebRequest.UploadPart`

One piece of a request's upload data; file parts are metadata the library never reads. A blob
part keeps its `id` whether or not it was resolved: `blobs: "resolve"` fills `bytes` in beside
it, `blobs: "reference"` leaves `bytes` absent, and either way a rule that reads `id` can still
recognize the same blob after resolution instead of losing its identity to a bare `"bytes"` kind.

```ts
const UploadPart: Schema.Union<readonly [Schema.Struct<{
    readonly kind: Schema.Literal<"bytes">;
    readonly bytes: Bytes;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"file">;
    readonly path: Schema.String;
    readonly offset: Schema.optionalKey<Schema.Finite>;
    readonly length: Schema.optionalKey<Schema.Finite>;
    readonly modificationTime: Schema.optionalKey<Schema.Finite>;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"blob">;
    readonly id: Schema.String;
    readonly bytes: Schema.optionalKey<Bytes>;
}>]>;
type UploadPart = typeof UploadPart.Type;
```

### `WindowControls`

#### `WindowControls.AccentColor`

The Windows frame accent: `true` uses the system accent color, `false` none, a color string
that color, and `null` the system default.

```ts
const AccentColor: Schema.NullOr<Schema.Union<readonly [Schema.Boolean, Schema.String]>>;
type AccentColor = typeof AccentColor.Type;
```

#### `WindowControls.AlwaysOnTopLevel`

```ts
const AlwaysOnTopLevel: Schema.Literals<readonly ["normal", "floating", "torn-off-menu", "modal-panel", "main-menu", "status", "pop-up-menu", "screen-saver"]>;
type AlwaysOnTopLevel = typeof AlwaysOnTopLevel.Type;
```

#### `WindowControls.AppDetails`

How Windows groups and relaunches a window in the taskbar.

```ts
const AppDetails: Schema.Struct<{
    readonly appId: Schema.optionalKey<Schema.String>;
    readonly appIconPath: Schema.optionalKey<Schema.String>;
    readonly appIconIndex: Schema.optionalKey<Schema.Int>;
    readonly relaunchCommand: Schema.optionalKey<Schema.String>;
    readonly relaunchDisplayName: Schema.optionalKey<Schema.String>;
}>;
type AppDetails = typeof AppDetails.Type;
```

#### `WindowControls.AspectRatio`

Width divided by height that resizing keeps; zero removes the constraint.

```ts
const AspectRatio: Schema.Finite;
```

#### `WindowControls.BackgroundMaterial`

A Windows 11 system material drawn behind a window's content.

```ts
const BackgroundMaterial: Schema.Literals<readonly ["auto", "none", "mica", "acrylic", "tabbed"]>;
type BackgroundMaterial = typeof BackgroundMaterial.Type;
```

#### `WindowControls.Bounds`

```ts
const Bounds: Schema.Struct<{
    readonly x: Schema.Finite;
    readonly y: Schema.Finite;
    readonly width: Schema.Finite;
    readonly height: Schema.Finite;
}>;
type Bounds = typeof Bounds.Type;
```

#### `WindowControls.BoundsUpdate`

```ts
const BoundsUpdate: Schema.Struct<{
    readonly x: Schema.optionalKey<Schema.Finite>;
    readonly y: Schema.optionalKey<Schema.Finite>;
    readonly width: Schema.optionalKey<Schema.Finite>;
    readonly height: Schema.optionalKey<Schema.Finite>;
}>;
type BoundsUpdate = typeof BoundsUpdate.Type;
```

#### `WindowControls.capability`

One window's controls as one capability. Unlike the ambient surfaces, this one belongs to an
owner: `WindowControls.native(window)` in `@sewed/core/main` carries the window it was built for, so
every operation reaches that window and no other. `Capability.client` reaches it from a
document, and serving it twice for two windows gives two owners over this one protocol.

```ts
const capability: Capability.Capability<Rpc.Rpc<"audio", Schema.Void, RpcSchema.Stream<Schema.Struct<{
    readonly muted: Schema.Boolean;
    readonly audible: Schema.Boolean;
}>, typeof SewedError>, Schema.Never, never, never> | Rpc.Rpc<"back", Schema.Void, Schema.Union<readonly [Schema.Struct<{
    readonly status: Schema.Literal<"ready">;
    readonly url: Schema.String;
    readonly processId: Schema.Finite;
    readonly httpStatus: Schema.Finite;
}>, Schema.Struct<{
    readonly status: Schema.Literal<"failed">;
    readonly url: Schema.String;
    readonly code: Schema.Finite;
    readonly description: Schema.String;
}>]>, typeof SewedError, never, never> | Rpc.Rpc<"close", Schema.Void, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"current", Schema.Void, Schema.Struct<{
    readonly bounds: Schema.Struct<{
        readonly x: Schema.Finite;
        readonly y: Schema.Finite;
        readonly width: Schema.Finite;
        readonly height: Schema.Finite;
    }>;
    readonly normalBounds: Schema.Struct<{
        readonly x: Schema.Finite;
        readonly y: Schema.Finite;
        readonly width: Schema.Finite;
        readonly height: Schema.Finite;
    }>;
    /** The content area, excluding the frame; attached views are positioned within it. */
    readonly contentBounds: Schema.Struct<{
        readonly x: Schema.Finite;
        readonly y: Schema.Finite;
        readonly width: Schema.Finite;
        readonly height: Schema.Finite;
    }>;
    readonly visible: Schema.Boolean;
    readonly focused: Schema.Boolean;
    readonly minimized: Schema.Boolean;
    readonly maximized: Schema.Boolean;
    readonly fullScreen: Schema.Boolean;
    /**
     * macOS's pre-Lion fullscreen: it does not create a Space, which is why a window minimizing to
     * the tray leaves it first. Probed on Linux: `setSimpleFullScreen` is honoured there too — both
     * this and `fullScreen` answer true afterwards — so the field is not macOS-only, even though its
     * distinct behavior (no Space) is.
     */
    readonly simpleFullScreen: Schema.Boolean;
    readonly title: Schema.String;
    readonly alwaysOnTop: Schema.Boolean;
    readonly opacity: Schema.Finite;
    readonly resizable: Schema.Boolean;
    readonly movable: Schema.Boolean;
    readonly minimizable: Schema.Boolean;
    readonly maximizable: Schema.Boolean;
    readonly closable: Schema.Boolean;
    readonly fullScreenable: Schema.Boolean;
    readonly menuBarVisible: Schema.Boolean;
    readonly kiosk: Schema.Boolean;
}>, typeof SewedError, never, never> | Rpc.Rpc<"find", Schema.Struct<{
    text: Schema.String;
    options: Schema.optionalKey<Schema.Struct<{
        readonly forward: Schema.optionalKey<Schema.Boolean>;
        readonly matchCase: Schema.optionalKey<Schema.Boolean>;
    }>>;
}>, RpcSchema.Stream<Schema.Struct<{
    readonly activeMatchOrdinal: Schema.Int;
    readonly matches: Schema.Int;
    readonly selectionArea: Schema.Struct<{
        readonly x: Schema.Finite;
        readonly y: Schema.Finite;
        readonly width: Schema.Finite;
        readonly height: Schema.Finite;
    }>;
    readonly finalUpdate: Schema.Boolean;
}>, typeof SewedError>, Schema.Never, never, never> | Rpc.Rpc<"findNext", Schema.Struct<{
    forward: Schema.Boolean;
}>, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"flash", Schema.Struct<{
    flash: Schema.Boolean;
}>, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"focus", Schema.Void, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"forward", Schema.Void, Schema.Union<readonly [Schema.Struct<{
    readonly status: Schema.Literal<"ready">;
    readonly url: Schema.String;
    readonly processId: Schema.Finite;
    readonly httpStatus: Schema.Finite;
}>, Schema.Struct<{
    readonly status: Schema.Literal<"failed">;
    readonly url: Schema.String;
    readonly code: Schema.Finite;
    readonly description: Schema.String;
}>]>, typeof SewedError, never, never> | Rpc.Rpc<"hide", Schema.Void, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"history", Schema.Void, RpcSchema.Stream<Schema.Struct<{
    readonly index: Schema.Int;
    readonly entries: Schema.$Array<Schema.Struct<{
        readonly url: Schema.String;
        readonly title: Schema.String;
    }>>;
    readonly canGoBack: Schema.Boolean;
    readonly canGoForward: Schema.Boolean;
}>, typeof SewedError>, Schema.Never, never, never> | Rpc.Rpc<"maximize", Schema.Void, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"minimize", Schema.Void, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"restore", Schema.Void, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"setAlwaysOnTop", Schema.Struct<{
    alwaysOnTop: Schema.Boolean;
    level: Schema.optionalKey<Schema.Literals<readonly ["normal", "floating", "torn-off-menu", "modal-panel", "main-menu", "status", "pop-up-menu", "screen-saver"]>>;
}>, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"setAudioMuted", Schema.Struct<{
    muted: Schema.Boolean;
}>, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"setBounds", Schema.Struct<{
    readonly x: Schema.optionalKey<Schema.Finite>;
    readonly y: Schema.optionalKey<Schema.Finite>;
    readonly width: Schema.optionalKey<Schema.Finite>;
    readonly height: Schema.optionalKey<Schema.Finite>;
}>, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"setFullScreen", Schema.Struct<{
    fullScreen: Schema.Boolean;
}>, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"setOpacity", Schema.Struct<{
    opacity: Schema.Finite;
}>, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"setProgress", Schema.Struct<{
    progress: Schema.Finite;
    mode: Schema.optionalKey<Schema.Literals<readonly ["none", "normal", "indeterminate", "error", "paused"]>>;
}>, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"setSimpleFullScreen", Schema.Struct<{
    simpleFullScreen: Schema.Boolean;
}>, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"setTitle", Schema.Struct<{
    title: Schema.String;
}>, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"setZoom", Schema.Struct<{
    factor: Schema.Finite;
}>, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"show", Schema.Void, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"showInactive", Schema.Void, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"state", Schema.Void, RpcSchema.Stream<Schema.Struct<{
    readonly bounds: Schema.Struct<{
        readonly x: Schema.Finite;
        readonly y: Schema.Finite;
        readonly width: Schema.Finite;
        readonly height: Schema.Finite;
    }>;
    readonly normalBounds: Schema.Struct<{
        readonly x: Schema.Finite;
        readonly y: Schema.Finite;
        readonly width: Schema.Finite;
        readonly height: Schema.Finite;
    }>;
    /** The content area, excluding the frame; attached views are positioned within it. */
    readonly contentBounds: Schema.Struct<{
        readonly x: Schema.Finite;
        readonly y: Schema.Finite;
        readonly width: Schema.Finite;
        readonly height: Schema.Finite;
    }>;
    readonly visible: Schema.Boolean;
    readonly focused: Schema.Boolean;
    readonly minimized: Schema.Boolean;
    readonly maximized: Schema.Boolean;
    readonly fullScreen: Schema.Boolean;
    /**
     * macOS's pre-Lion fullscreen: it does not create a Space, which is why a window minimizing to
     * the tray leaves it first. Probed on Linux: `setSimpleFullScreen` is honoured there too — both
     * this and `fullScreen` answer true afterwards — so the field is not macOS-only, even though its
     * distinct behavior (no Space) is.
     */
    readonly simpleFullScreen: Schema.Boolean;
    readonly title: Schema.String;
    readonly alwaysOnTop: Schema.Boolean;
    readonly opacity: Schema.Finite;
    readonly resizable: Schema.Boolean;
    readonly movable: Schema.Boolean;
    readonly minimizable: Schema.Boolean;
    readonly maximizable: Schema.Boolean;
    readonly closable: Schema.Boolean;
    readonly fullScreenable: Schema.Boolean;
    readonly menuBarVisible: Schema.Boolean;
    readonly kiosk: Schema.Boolean;
}>, typeof SewedError>, Schema.Never, never, never> | Rpc.Rpc<"stopFind", Schema.Struct<{
    action: Schema.Literals<readonly ["clearSelection", "keepSelection", "activateSelection"]>;
}>, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"zoom", Schema.Void, RpcSchema.Stream<Schema.Struct<{
    readonly factor: Schema.Finite;
}>, typeof SewedError>, Schema.Never, never, never>, "sewed/binding/window-controls">;
```

#### `WindowControls.Event`

Something that happened to a window that is not part of its state: it is ready to be shown
without a flash, a media or browser key was pressed (`app-command`, on Linux and Windows), or the
system context menu was requested on its non-client area (on Linux and Windows).

```ts
const Event: Schema.Union<readonly [Schema.Struct<{
    readonly kind: Schema.Literal<"ready-to-show">;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"persisted-state-restored">;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"app-command">;
    readonly command: Schema.String;
}>, Schema.Struct<{
    readonly kind: Schema.Literals<readonly ["moved", "resized"]>;
}>, Schema.Struct<{
    readonly kind: Schema.Literals<readonly ["will-move", "will-resize"]>;
    readonly bounds: Schema.Struct<{
        readonly x: Schema.Finite;
        readonly y: Schema.Finite;
        readonly width: Schema.Finite;
        readonly height: Schema.Finite;
    }>;
    readonly edge: Schema.optionalKey<Schema.String>;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"swipe">;
    readonly direction: Schema.String;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"rotate-gesture">;
    readonly rotation: Schema.Finite;
}>, Schema.Struct<{
    readonly kind: Schema.Literals<readonly ["sheet-begin", "sheet-end"]>;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"new-window-for-tab">;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"session-end">;
    readonly reasons: Schema.$Array<Schema.String>;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"system-context-menu">;
    readonly x: Schema.Finite;
    readonly y: Schema.Finite;
}>]>;
type Event = typeof Event.Type;
```

#### `WindowControls.Opacity`

```ts
const Opacity: Schema.Finite;
```

#### `WindowControls.Progress`

Taskbar progress from 0 to 1; a negative value removes the indicator.

```ts
const Progress: Schema.Finite;
```

#### `WindowControls.ProgressMode`

```ts
const ProgressMode: Schema.Literals<readonly ["none", "normal", "indeterminate", "error", "paused"]>;
type ProgressMode = typeof ProgressMode.Type;
```

#### `WindowControls.protocol`

```ts
const protocol: RpcGroup.RpcGroup<Rpc.Rpc<"audio", Schema.Void, RpcSchema.Stream<Schema.Struct<{
    readonly muted: Schema.Boolean;
    readonly audible: Schema.Boolean;
}>, typeof SewedError>, Schema.Never, never, never> | Rpc.Rpc<"back", Schema.Void, Schema.Union<readonly [Schema.Struct<{
    readonly status: Schema.Literal<"ready">;
    readonly url: Schema.String;
    readonly processId: Schema.Finite;
    readonly httpStatus: Schema.Finite;
}>, Schema.Struct<{
    readonly status: Schema.Literal<"failed">;
    readonly url: Schema.String;
    readonly code: Schema.Finite;
    readonly description: Schema.String;
}>]>, typeof SewedError, never, never> | Rpc.Rpc<"close", Schema.Void, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"current", Schema.Void, Schema.Struct<{
    readonly bounds: Schema.Struct<{
        readonly x: Schema.Finite;
        readonly y: Schema.Finite;
        readonly width: Schema.Finite;
        readonly height: Schema.Finite;
    }>;
    readonly normalBounds: Schema.Struct<{
        readonly x: Schema.Finite;
        readonly y: Schema.Finite;
        readonly width: Schema.Finite;
        readonly height: Schema.Finite;
    }>;
    /** The content area, excluding the frame; attached views are positioned within it. */
    readonly contentBounds: Schema.Struct<{
        readonly x: Schema.Finite;
        readonly y: Schema.Finite;
        readonly width: Schema.Finite;
        readonly height: Schema.Finite;
    }>;
    readonly visible: Schema.Boolean;
    readonly focused: Schema.Boolean;
    readonly minimized: Schema.Boolean;
    readonly maximized: Schema.Boolean;
    readonly fullScreen: Schema.Boolean;
    /**
     * macOS's pre-Lion fullscreen: it does not create a Space, which is why a window minimizing to
     * the tray leaves it first. Probed on Linux: `setSimpleFullScreen` is honoured there too — both
     * this and `fullScreen` answer true afterwards — so the field is not macOS-only, even though its
     * distinct behavior (no Space) is.
     */
    readonly simpleFullScreen: Schema.Boolean;
    readonly title: Schema.String;
    readonly alwaysOnTop: Schema.Boolean;
    readonly opacity: Schema.Finite;
    readonly resizable: Schema.Boolean;
    readonly movable: Schema.Boolean;
    readonly minimizable: Schema.Boolean;
    readonly maximizable: Schema.Boolean;
    readonly closable: Schema.Boolean;
    readonly fullScreenable: Schema.Boolean;
    readonly menuBarVisible: Schema.Boolean;
    readonly kiosk: Schema.Boolean;
}>, typeof SewedError, never, never> | Rpc.Rpc<"find", Schema.Struct<{
    text: Schema.String;
    options: Schema.optionalKey<Schema.Struct<{
        readonly forward: Schema.optionalKey<Schema.Boolean>;
        readonly matchCase: Schema.optionalKey<Schema.Boolean>;
    }>>;
}>, RpcSchema.Stream<Schema.Struct<{
    readonly activeMatchOrdinal: Schema.Int;
    readonly matches: Schema.Int;
    readonly selectionArea: Schema.Struct<{
        readonly x: Schema.Finite;
        readonly y: Schema.Finite;
        readonly width: Schema.Finite;
        readonly height: Schema.Finite;
    }>;
    readonly finalUpdate: Schema.Boolean;
}>, typeof SewedError>, Schema.Never, never, never> | Rpc.Rpc<"findNext", Schema.Struct<{
    forward: Schema.Boolean;
}>, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"flash", Schema.Struct<{
    flash: Schema.Boolean;
}>, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"focus", Schema.Void, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"forward", Schema.Void, Schema.Union<readonly [Schema.Struct<{
    readonly status: Schema.Literal<"ready">;
    readonly url: Schema.String;
    readonly processId: Schema.Finite;
    readonly httpStatus: Schema.Finite;
}>, Schema.Struct<{
    readonly status: Schema.Literal<"failed">;
    readonly url: Schema.String;
    readonly code: Schema.Finite;
    readonly description: Schema.String;
}>]>, typeof SewedError, never, never> | Rpc.Rpc<"hide", Schema.Void, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"history", Schema.Void, RpcSchema.Stream<Schema.Struct<{
    readonly index: Schema.Int;
    readonly entries: Schema.$Array<Schema.Struct<{
        readonly url: Schema.String;
        readonly title: Schema.String;
    }>>;
    readonly canGoBack: Schema.Boolean;
    readonly canGoForward: Schema.Boolean;
}>, typeof SewedError>, Schema.Never, never, never> | Rpc.Rpc<"maximize", Schema.Void, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"minimize", Schema.Void, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"restore", Schema.Void, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"setAlwaysOnTop", Schema.Struct<{
    alwaysOnTop: Schema.Boolean;
    level: Schema.optionalKey<Schema.Literals<readonly ["normal", "floating", "torn-off-menu", "modal-panel", "main-menu", "status", "pop-up-menu", "screen-saver"]>>;
}>, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"setAudioMuted", Schema.Struct<{
    muted: Schema.Boolean;
}>, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"setBounds", Schema.Struct<{
    readonly x: Schema.optionalKey<Schema.Finite>;
    readonly y: Schema.optionalKey<Schema.Finite>;
    readonly width: Schema.optionalKey<Schema.Finite>;
    readonly height: Schema.optionalKey<Schema.Finite>;
}>, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"setFullScreen", Schema.Struct<{
    fullScreen: Schema.Boolean;
}>, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"setOpacity", Schema.Struct<{
    opacity: Schema.Finite;
}>, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"setProgress", Schema.Struct<{
    progress: Schema.Finite;
    mode: Schema.optionalKey<Schema.Literals<readonly ["none", "normal", "indeterminate", "error", "paused"]>>;
}>, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"setSimpleFullScreen", Schema.Struct<{
    simpleFullScreen: Schema.Boolean;
}>, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"setTitle", Schema.Struct<{
    title: Schema.String;
}>, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"setZoom", Schema.Struct<{
    factor: Schema.Finite;
}>, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"show", Schema.Void, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"showInactive", Schema.Void, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"state", Schema.Void, RpcSchema.Stream<Schema.Struct<{
    readonly bounds: Schema.Struct<{
        readonly x: Schema.Finite;
        readonly y: Schema.Finite;
        readonly width: Schema.Finite;
        readonly height: Schema.Finite;
    }>;
    readonly normalBounds: Schema.Struct<{
        readonly x: Schema.Finite;
        readonly y: Schema.Finite;
        readonly width: Schema.Finite;
        readonly height: Schema.Finite;
    }>;
    /** The content area, excluding the frame; attached views are positioned within it. */
    readonly contentBounds: Schema.Struct<{
        readonly x: Schema.Finite;
        readonly y: Schema.Finite;
        readonly width: Schema.Finite;
        readonly height: Schema.Finite;
    }>;
    readonly visible: Schema.Boolean;
    readonly focused: Schema.Boolean;
    readonly minimized: Schema.Boolean;
    readonly maximized: Schema.Boolean;
    readonly fullScreen: Schema.Boolean;
    /**
     * macOS's pre-Lion fullscreen: it does not create a Space, which is why a window minimizing to
     * the tray leaves it first. Probed on Linux: `setSimpleFullScreen` is honoured there too — both
     * this and `fullScreen` answer true afterwards — so the field is not macOS-only, even though its
     * distinct behavior (no Space) is.
     */
    readonly simpleFullScreen: Schema.Boolean;
    readonly title: Schema.String;
    readonly alwaysOnTop: Schema.Boolean;
    readonly opacity: Schema.Finite;
    readonly resizable: Schema.Boolean;
    readonly movable: Schema.Boolean;
    readonly minimizable: Schema.Boolean;
    readonly maximizable: Schema.Boolean;
    readonly closable: Schema.Boolean;
    readonly fullScreenable: Schema.Boolean;
    readonly menuBarVisible: Schema.Boolean;
    readonly kiosk: Schema.Boolean;
}>, typeof SewedError>, Schema.Never, never, never> | Rpc.Rpc<"stopFind", Schema.Struct<{
    action: Schema.Literals<readonly ["clearSelection", "keepSelection", "activateSelection"]>;
}>, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"zoom", Schema.Void, RpcSchema.Stream<Schema.Struct<{
    readonly factor: Schema.Finite;
}>, typeof SewedError>, Schema.Never, never, never>>;
```

#### `WindowControls.Size`

A width and height in pixels. As a maximum, zero in a dimension leaves it unlimited.

```ts
const Size: Schema.Struct<{
    readonly width: Schema.Finite;
    readonly height: Schema.Finite;
}>;
type Size = typeof Size.Type;
```

#### `WindowControls.SizeLimits`

The smallest and largest size the user may resize the window to.

```ts
const SizeLimits: Schema.Struct<{
    readonly minimum: Schema.Struct<{
        readonly width: Schema.Finite;
        readonly height: Schema.Finite;
    }>;
    readonly maximum: Schema.Struct<{
        readonly width: Schema.Finite;
        readonly height: Schema.Finite;
    }>;
}>;
type SizeLimits = typeof SizeLimits.Type;
```

#### `WindowControls.State`

```ts
const State: Schema.Struct<{
    readonly bounds: Schema.Struct<{
        readonly x: Schema.Finite;
        readonly y: Schema.Finite;
        readonly width: Schema.Finite;
        readonly height: Schema.Finite;
    }>;
    readonly normalBounds: Schema.Struct<{
        readonly x: Schema.Finite;
        readonly y: Schema.Finite;
        readonly width: Schema.Finite;
        readonly height: Schema.Finite;
    }>;
    /** The content area, excluding the frame; attached views are positioned within it. */
    readonly contentBounds: Schema.Struct<{
        readonly x: Schema.Finite;
        readonly y: Schema.Finite;
        readonly width: Schema.Finite;
        readonly height: Schema.Finite;
    }>;
    readonly visible: Schema.Boolean;
    readonly focused: Schema.Boolean;
    readonly minimized: Schema.Boolean;
    readonly maximized: Schema.Boolean;
    readonly fullScreen: Schema.Boolean;
    /**
     * macOS's pre-Lion fullscreen: it does not create a Space, which is why a window minimizing to
     * the tray leaves it first. Probed on Linux: `setSimpleFullScreen` is honoured there too — both
     * this and `fullScreen` answer true afterwards — so the field is not macOS-only, even though its
     * distinct behavior (no Space) is.
     */
    readonly simpleFullScreen: Schema.Boolean;
    readonly title: Schema.String;
    readonly alwaysOnTop: Schema.Boolean;
    readonly opacity: Schema.Finite;
    readonly resizable: Schema.Boolean;
    readonly movable: Schema.Boolean;
    readonly minimizable: Schema.Boolean;
    readonly maximizable: Schema.Boolean;
    readonly closable: Schema.Boolean;
    readonly fullScreenable: Schema.Boolean;
    readonly menuBarVisible: Schema.Boolean;
    readonly kiosk: Schema.Boolean;
}>;
type State = typeof State.Type;
```

#### `WindowControls.ThumbarButton`

One button of a Windows taskbar thumbnail toolbar; `id` names it in `thumbarClicks`.

```ts
const ThumbarButton: Schema.Struct<{
    readonly id: Schema.String;
    readonly icon: Schema.Union<readonly [Schema.String, Bytes, Schema.Struct<{
        readonly representations: Schema.NonEmptyArray<Schema.Struct<{
            readonly scaleFactor: Schema.Finite;
            readonly bytes: Bytes;
        }>>;
    }>]>;
    readonly tooltip: Schema.optionalKey<Schema.String>;
    readonly flags: Schema.optionalKey<Schema.$Array<Schema.Literals<readonly ["enabled", "disabled", "dismissonclick", "nobackground", "hidden", "noninteractive"]>>>;
}>;
type ThumbarButton = typeof ThumbarButton.Type;
```

#### `WindowControls.TitleBarOverlay`

Colors and height of the native window controls drawn over a frameless window's content.

```ts
const TitleBarOverlay: Schema.Struct<{
    readonly color: Schema.optionalKey<Schema.String>;
    readonly symbolColor: Schema.optionalKey<Schema.String>;
    readonly height: Schema.optionalKey<Schema.Int>;
}>;
type TitleBarOverlay = typeof TitleBarOverlay.Type;
```

#### `WindowControls.Vibrancy`

A macOS material drawn behind a window's content; `null` removes it.

```ts
const Vibrancy: Schema.NullOr<Schema.Literals<readonly ["titlebar", "selection", "menu", "popover", "sidebar", "header", "sheet", "window", "hud", "fullscreen-ui", "tooltip", "content", "under-window", "under-page"]>>;
type Vibrancy = typeof Vibrancy.Type;
```

#### `WindowControls.WindowMessage`

A raw Windows message delivered to a window, with its parameters as bytes.

```ts
const WindowMessage: Schema.Struct<{
    readonly wParam: Bytes;
    readonly lParam: Bytes;
}>;
type WindowMessage = typeof WindowMessage.Type;
```

### `WorkerContext`

```ts
class WorkerContext extends WorkerContext_base {}
```

## `@sewed/core/desktop`

### `Activation`

```ts
interface Activation {
  readonly hasVisibleWindows: boolean;
}
```

### `App`

Use `App.renderer` to resolve a document and `App.asset` to resolve a bundled worker or utility. The host chooses the development or packaged URL.

```ts
import { App } from "@sewed/core/desktop";

const clockEntry = App.asset("worker/clock");
```

Portable application lifecycle and inventory operations backed by `DesktopHost`.

```ts
const App: {
    host: Effect.Effect<HostKind, never, DesktopHost>;
    info: Effect.Effect<{
        readonly name: string;
        readonly version: string;
        readonly locale: string;
        readonly localeCountryCode: string;
        readonly systemLocale: string;
        readonly preferredLanguages: readonly string[];
        readonly packaged: boolean;
        readonly appPath: string;
        readonly hardwareAcceleration: boolean;
    }, SewedError, DesktopHost | MainContext>;
    path: (name: PathName) => Effect.Effect<string, SewedError, DesktopContext>;
    renderer: typeof resolveRenderer;
    asset: (assetPath: string) => Effect.Effect<URL, SewedError, DesktopContext>;
    quit: Effect.Effect<void, SewedError, DesktopHost | MainContext>;
    exit: (code: number) => Effect.Effect<never, SewedError, DesktopContext>;
    menu: (options: ApplicationOptions) => Effect.Effect<MenuHandle, SewedError, DesktopContext | Scope.Scope>;
    dock: {
        setBadge: (text: string) => Effect.Effect<void, SewedError, DesktopContext>;
        setProgress: (progress: number | null) => Effect.Effect<void, SewedError, DesktopContext>;
        hide: Effect.Effect<void, SewedError, DesktopHost | MainContext>;
        show: Effect.Effect<void, SewedError, DesktopHost | MainContext>;
        visible: Effect.Effect<boolean, SewedError, DesktopHost | MainContext>;
        menu: (options: DockOptions) => Effect.Effect<MenuHandle<DockOptions>, SewedError, DesktopContext | Scope.Scope>;
    };
    launches: Stream.Stream<Request, SewedError, DesktopContext>;
    activations: Stream.Stream<Activation, SewedError, DesktopContext>;
    decide: <Event, Answer, Timing extends "sync" | "async", R = never>(decidable: Decidable<Event, Answer, Timing, Composition, "app">, decider: DeciderFor<NoInfer<Event>, NoInfer<Answer>, NoInfer<Timing>, R>) => Effect.Effect<void, SewedError, DesktopContext | Scope.Scope | R>;
    windows: Effect.Effect<readonly {
        readonly id: string | null;
        readonly nativeId: number;
        readonly title: string;
        readonly focused: boolean;
        readonly visible: boolean;
    }[], SewedError, DesktopHost | MainContext>;
    window: (id: string) => Effect.Effect<WindowHandle | null, SewedError, DesktopContext>;
    focusedWindow: Effect.Effect<{
        readonly id: string | null;
        readonly nativeId: number;
        readonly title: string;
        readonly focused: boolean;
        readonly visible: boolean;
    } | null, SewedError, DesktopHost | MainContext>;
    windowsCreated: Stream.Stream<WindowEntry, SewedError, DesktopContext>;
    willQuit: Stream.Stream<void, SewedError, DesktopContext>;
};
```

### `Bridge`

```ts
type Bridge = PortBridge | ConnectionBridge;
```

### `BridgeConnection`

Structural connection returned by non-MessagePort renderer bridges (e.g. Electrobun WebSocket).

```ts
interface BridgeConnection {
  readonly send: (message: string | Uint8Array) => void;
  readonly subscribe: (
    receive: (message: unknown) => void,
    close: (reason: unknown) => void,
  ) => () => void;
  readonly close: () => void;
  /** Optional leading headroom bytes reserved in binary packets for zero-copy framing. */
  readonly binaryHeadroom?: number;
}
```

### `BrowserWindow`

Call `BrowserWindow.make` inside the program you pass to the host. The returned handle belongs to the current Effect scope. Closing the scope releases the window.

```ts
import { BrowserWindow } from "@sewed/core/desktop";

const openWindow = BrowserWindow.make({ title: "Clock", width: 960, height: 640 });
```

Portable native browser window operations backed by `DesktopHost`.

```ts
const BrowserWindow: {
    make: (options?: WindowOptions) => Effect.Effect<WindowHandle, SewedError, DesktopContext | Scope.Scope>;
};
```

### `Capability`

#### `Capability.Capability`

```ts
interface Capability<Rpcs extends Rpc.Any, Key extends string = string> extends Context.Service<
  Capability<Rpcs, Key>,
  Operations<Rpcs>
> {
  readonly key: Key;
  readonly protocol: RpcGroup.RpcGroup<Rpcs>;
  readonly slot: Slot<Rpcs, Key>;
}
```

#### `Capability.client`

```ts
const client: <Rpcs extends Rpc.Any, Key extends string>(capability: Capability<Rpcs, Key>, options?: {
    readonly connection?: Connection;
}) => Layer.Layer<Capability<Rpcs, Key>, never, ClientContext>;
```

#### `Capability.Client`

A capability's operations: what `yield* capability` answers, named so a helper can take it as a
parameter instead of writing out `Operations<Rpcs>` by hand.

```ts
type Client<C extends HasProtocol> = Operations<RpcsOf<C>>;
```

#### `Capability.declaration`

The slot a served capability's owner binds to, for a renderer entry's `bindings` list.
`Binding.to(capability.slot, owner)` pairs it with the owner `serve` returns.

```ts
const declaration: <Rpcs extends Rpc.Any, Key extends string>(capability: Capability<Rpcs, Key>) => Declaration<Key>;
```

#### `Capability.define`

```ts
const define: <const Name extends string, Rpcs extends Rpc.Any>(name: Name, protocol: RpcGroup.RpcGroup<Rpcs>) => Capability<Rpcs, `sewed/binding/${Name}`>;
```

#### `Capability.fromHandlers`

```ts
const fromHandlers: <Rpcs extends Rpc.Any, Key extends string, E, R>(capability: Capability<Rpcs, Key>, handlers: HandlerLayer<Rpcs, E, R>) => Layer.Layer<Capability<Rpcs, Key>, E, R>;
```

#### `Capability.Handlers`

The handlers a host serves for a capability's protocol: a Layer of the protocol's handlers, or
a function of `implement` (the protocol's `toLayer`) returning one. This is what
{@link fromHandlers}, `Testing.client`, and `Testing.layer` all take, named so a function can
take a host as a parameter.

```ts
type Handlers<Rpcs extends Rpc.Any, E = never, R = never> = HandlerLayer<Rpcs, E, R>;
```

#### `Capability.Implementation`

A capability's handler record — one function per operation — sharing the requirement `R`.
Effect's own `RpcGroup.HandlersFrom` types every handler's requirement as `any`, because its
`Rpc.ToHandlerFn` defaults `R` to `any` when nothing supplies one; a record annotated with
`HandlersFrom` therefore makes `toLayer` infer `R = any`, and a host built over it collapses
`R | MainContext | Scope` to `any` — a requirement no caller can discharge, so `Effect.runPromise`
accepts it though nothing was actually provided. A record typed with `Implementation` keeps `R`,
so the host built from it carries a requirement a caller can still discharge, and `R` defaults to
`never` for a record whose handlers need nothing.

```ts
type Implementation<C extends HasProtocol, R = never> = {
  readonly [Current in RpcsOf<C> as Current["_tag"]]: Rpc.ToHandlerFn<Current, R>;
};
```

#### `Capability.Operations`

What a capability offers its caller: one method per RPC, carrying only the requirements that are
genuinely the caller's to provide — the protocol's own schema services. Acquiring the capability
is what proves the environment, so an operation needs no client context, no scope, and no
middleware service. Both layers satisfy this: the native one calls handlers directly, and the
client one captures its environment when it is built.

```ts
type Operations<Rpcs extends Rpc.Any> = {
  readonly [Current in Rpcs as Current["_tag"]]: (
    input: Rpc.PayloadConstructor<Current>,
  ) => Current extends Rpc.Rpc<
    infer _Tag,
    infer _Payload,
    infer Success,
    infer Error,
    infer _Middleware,
    infer _Requires
  >
    ? Success extends RpcSchema.Stream<infer A, infer E>
      ? Stream.Stream<
          A["Type"],
          E["Type"] | Error["Type"] | SewedError,
          Rpc.ServicesClient<Current>
        >
      : Effect.Effect<Success["Type"], Error["Type"] | SewedError, Rpc.ServicesClient<Current>>
    : never;
};
```

#### `Capability.pending`

A capability's operations over a `ClientContext` that may not exist yet (for example, a
framework runtime store). Every call resolves `options.context` first, provides it, and runs
in its own scope, returning one stable `Operations<Rpcs>` object across runtime transitions.

```ts
const pending: <Rpcs extends Rpc.Any, Key extends string>(capability: Capability<Rpcs, Key>, options: {
    readonly context: Effect.Effect<ClientContext["Service"], SewedError>;
    readonly connection?: Connection;
}) => Operations<Rpcs>;
```

#### `Capability.serve`

```ts
const serve: <Rpcs extends Rpc.Any, Key extends string>(capability: Capability<Rpcs, Key>) => Effect.Effect<Owner<Rpcs>, SewedError, Capability<Rpcs, Key> | MainContext | Scope.Scope>;
```

#### `Capability.withKey`

Derives a capability with a distinct binding key over an existing capability's protocol, so
one document can bind multiple owners of the same surface (such as two guest tabs or two
windows) while staying inside the `Capability` model.

```ts
const withKey: <const Name extends string, Rpcs extends Rpc.Any, Key extends string>(capability: Capability<Rpcs, Key>, name: Name) => Capability<Rpcs, `sewed/binding/${Name}`>;
```

### `Clipboard`

Portable clipboard operations and policy-enforced capability layer backed by `DesktopHost`.

```ts
const Clipboard: {
    Content: Schema.Union<readonly [Schema.Struct<{
        readonly kind: Schema.Literal<"text">;
        readonly text: Schema.String;
    }>, Schema.Struct<{
        readonly kind: Schema.Literal<"html">;
        readonly html: Schema.String;
        readonly text: Schema.optionalKey<Schema.String>;
    }>, Schema.Struct<{
        readonly kind: Schema.Literal<"rtf">;
        readonly rtf: Schema.String;
    }>, Schema.Struct<{
        readonly kind: Schema.Literal<"image">;
        readonly png: Binary.Bytes;
    }>, Schema.Struct<{
        readonly kind: Schema.Literal<"bookmark">;
        readonly title: Schema.String;
        readonly url: Schema.String;
    }>]>;
    Format: Schema.Literals<readonly ["text", "html", "rtf", "image", "bookmark"]>;
    Policy: Schema.Struct<{
        readonly read: Schema.$Array<Schema.Literals<readonly ["text", "html", "rtf", "image", "bookmark"]>>;
        readonly write: Schema.$Array<Schema.Literals<readonly ["text", "html", "rtf", "image", "bookmark"]>>;
    }>;
    capability: Capability.Capability<Rpc.Rpc<"clear", Schema.Void, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"formats", Schema.Void, Schema.$Array<Schema.Literals<readonly ["text", "html", "rtf", "image", "bookmark"]>>, typeof SewedError, never, never> | Rpc.Rpc<"read", Schema.Struct<{
        format: Schema.Literals<readonly ["text", "html", "rtf", "image", "bookmark"]>;
    }>, Schema.NullOr<Schema.Union<readonly [Schema.Struct<{
        readonly kind: Schema.Literal<"text">;
        readonly text: Schema.String;
    }>, Schema.Struct<{
        readonly kind: Schema.Literal<"html">;
        readonly html: Schema.String;
        readonly text: Schema.optionalKey<Schema.String>;
    }>, Schema.Struct<{
        readonly kind: Schema.Literal<"rtf">;
        readonly rtf: Schema.String;
    }>, Schema.Struct<{
        readonly kind: Schema.Literal<"image">;
        readonly png: Binary.Bytes;
    }>, Schema.Struct<{
        readonly kind: Schema.Literal<"bookmark">;
        readonly title: Schema.String;
        readonly url: Schema.String;
    }>]>>, typeof SewedError, never, never> | Rpc.Rpc<"write", Schema.Struct<{
        content: Schema.Union<readonly [Schema.Struct<{
            readonly kind: Schema.Literal<"text">;
            readonly text: Schema.String;
        }>, Schema.Struct<{
            readonly kind: Schema.Literal<"html">;
            readonly html: Schema.String;
            readonly text: Schema.optionalKey<Schema.String>;
        }>, Schema.Struct<{
            readonly kind: Schema.Literal<"rtf">;
            readonly rtf: Schema.String;
        }>, Schema.Struct<{
            readonly kind: Schema.Literal<"image">;
            readonly png: Binary.Bytes;
        }>, Schema.Struct<{
            readonly kind: Schema.Literal<"bookmark">;
            readonly title: Schema.String;
            readonly url: Schema.String;
        }>]>;
    }>, Schema.Void, typeof SewedError, never, never>, "sewed/binding/clipboard">;
    protocol: RpcGroup.RpcGroup<Rpc.Rpc<"clear", Schema.Void, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"formats", Schema.Void, Schema.$Array<Schema.Literals<readonly ["text", "html", "rtf", "image", "bookmark"]>>, typeof SewedError, never, never> | Rpc.Rpc<"read", Schema.Struct<{
        format: Schema.Literals<readonly ["text", "html", "rtf", "image", "bookmark"]>;
    }>, Schema.NullOr<Schema.Union<readonly [Schema.Struct<{
        readonly kind: Schema.Literal<"text">;
        readonly text: Schema.String;
    }>, Schema.Struct<{
        readonly kind: Schema.Literal<"html">;
        readonly html: Schema.String;
        readonly text: Schema.optionalKey<Schema.String>;
    }>, Schema.Struct<{
        readonly kind: Schema.Literal<"rtf">;
        readonly rtf: Schema.String;
    }>, Schema.Struct<{
        readonly kind: Schema.Literal<"image">;
        readonly png: Binary.Bytes;
    }>, Schema.Struct<{
        readonly kind: Schema.Literal<"bookmark">;
        readonly title: Schema.String;
        readonly url: Schema.String;
    }>]>>, typeof SewedError, never, never> | Rpc.Rpc<"write", Schema.Struct<{
        content: Schema.Union<readonly [Schema.Struct<{
            readonly kind: Schema.Literal<"text">;
            readonly text: Schema.String;
        }>, Schema.Struct<{
            readonly kind: Schema.Literal<"html">;
            readonly html: Schema.String;
            readonly text: Schema.optionalKey<Schema.String>;
        }>, Schema.Struct<{
            readonly kind: Schema.Literal<"rtf">;
            readonly rtf: Schema.String;
        }>, Schema.Struct<{
            readonly kind: Schema.Literal<"image">;
            readonly png: Binary.Bytes;
        }>, Schema.Struct<{
            readonly kind: Schema.Literal<"bookmark">;
            readonly title: Schema.String;
            readonly url: Schema.String;
        }>]>;
    }>, Schema.Void, typeof SewedError, never, never>>;
    read: (format: ClipboardSchemaFormat) => Effect.Effect<ClipboardSchemaContent | null, SewedError, DesktopContext>;
    write: (content: ClipboardSchemaContent) => Effect.Effect<void, SewedError, DesktopContext>;
    formats: Effect.Effect<readonly ("bookmark" | "html" | "image" | "rtf" | "text")[], SewedError, DesktopHost | MainContext>;
    clear: Effect.Effect<void, SewedError, DesktopHost | MainContext>;
    native: (policy: ClipboardSchemaPolicy) => Layer.Layer<typeof clipboardSchemaCapability, SewedError, DesktopContext>;
};
```

### `Connection`

```ts
interface Connection {
  readonly send: (message: Wire) => void;
  readonly subscribe: (
    receive: (message: unknown) => void,
    close: (reason: SewedError) => void,
  ) => () => void;
  readonly close: () => void;
  /** Optional leading headroom bytes reserved in binary packets so framed transports can prepend headers zero-copy. */
  readonly binaryHeadroom?: number;
}
```

### `ConnectionBridge`

```ts
interface ConnectionBridge<Handshake = unknown> {
  readonly kind: "connection";
  readonly hello: () => Promise<Handshake>;
  readonly open: (session: string, slot: string, connection: string) => Promise<BridgeConnection>;
  readonly observe: (session: string, batch: string) => Promise<void>;
  readonly disconnect: (session: string) => void;
  /** Optional native path lookup; absent on system webview hosts that do not disclose file paths. */
  readonly pathOf?: (file: File) => string;
}
```

### `Cookies`

Portable policy-enforced cookie capability layer over any `SessionHandle`.

```ts
const Cookies: {
    Change: Schema.Struct<{
        readonly cookie: Schema.Struct<{
            readonly name: Schema.String;
            readonly value: Schema.String;
            readonly domain: Schema.optionalKey<Schema.String>;
            readonly hostOnly: Schema.optionalKey<Schema.Boolean>;
            readonly path: Schema.optionalKey<Schema.String>;
            readonly secure: Schema.optionalKey<Schema.Boolean>;
            readonly httpOnly: Schema.optionalKey<Schema.Boolean>;
            readonly session: Schema.optionalKey<Schema.Boolean>;
            readonly expirationDate: Schema.optionalKey<Schema.Finite>;
            readonly sameSite: Schema.Literals<readonly ["unspecified", "no_restriction", "lax", "strict"]>;
        }>;
        readonly cause: Schema.Literals<readonly ["inserted", "inserted-no-change-overwrite", "inserted-no-value-change-overwrite", "explicit", "overwrite", "expired", "evicted", "expired-overwrite"]>;
        readonly removed: Schema.Boolean;
    }>;
    Cookie: Schema.Struct<{
        readonly name: Schema.String;
        readonly value: Schema.String;
        readonly domain: Schema.optionalKey<Schema.String>;
        readonly hostOnly: Schema.optionalKey<Schema.Boolean>;
        readonly path: Schema.optionalKey<Schema.String>;
        readonly secure: Schema.optionalKey<Schema.Boolean>;
        readonly httpOnly: Schema.optionalKey<Schema.Boolean>;
        readonly session: Schema.optionalKey<Schema.Boolean>;
        readonly expirationDate: Schema.optionalKey<Schema.Finite>;
        readonly sameSite: Schema.Literals<readonly ["unspecified", "no_restriction", "lax", "strict"]>;
    }>;
    Details: Schema.Struct<{
        readonly url: Schema.String;
        readonly name: Schema.String;
        readonly value: Schema.String;
        readonly domain: Schema.optionalKey<Schema.String>;
        readonly path: Schema.optionalKey<Schema.String>;
        readonly secure: Schema.optionalKey<Schema.Boolean>;
        readonly httpOnly: Schema.optionalKey<Schema.Boolean>;
        readonly expirationDate: Schema.optionalKey<Schema.Finite>;
        readonly sameSite: Schema.optionalKey<Schema.Literals<readonly ["unspecified", "no_restriction", "lax", "strict"]>>;
    }>;
    Filter: Schema.Struct<{
        readonly url: Schema.optionalKey<Schema.String>;
        readonly name: Schema.optionalKey<Schema.String>;
        readonly domain: Schema.optionalKey<Schema.String>;
        readonly path: Schema.optionalKey<Schema.String>;
        readonly secure: Schema.optionalKey<Schema.Boolean>;
        readonly session: Schema.optionalKey<Schema.Boolean>;
        readonly httpOnly: Schema.optionalKey<Schema.Boolean>;
    }>;
    Policy: Schema.$Array<Schema.Struct<{
        readonly kind: Schema.Literal<"origin">;
        readonly origin: Schema.String;
    }>>;
    SameSite: Schema.Literals<readonly ["unspecified", "no_restriction", "lax", "strict"]>;
    capability: Capability.Capability<Rpc.Rpc<"changes", Schema.Void, RpcSchema.Stream<Schema.Struct<{
        readonly cookie: Schema.Struct<{
            readonly name: Schema.String;
            readonly value: Schema.String;
            readonly domain: Schema.optionalKey<Schema.String>;
            readonly hostOnly: Schema.optionalKey<Schema.Boolean>;
            readonly path: Schema.optionalKey<Schema.String>;
            readonly secure: Schema.optionalKey<Schema.Boolean>;
            readonly httpOnly: Schema.optionalKey<Schema.Boolean>;
            readonly session: Schema.optionalKey<Schema.Boolean>;
            readonly expirationDate: Schema.optionalKey<Schema.Finite>;
            readonly sameSite: Schema.Literals<readonly ["unspecified", "no_restriction", "lax", "strict"]>;
        }>;
        readonly cause: Schema.Literals<readonly ["inserted", "inserted-no-change-overwrite", "inserted-no-value-change-overwrite", "explicit", "overwrite", "expired", "evicted", "expired-overwrite"]>;
        readonly removed: Schema.Boolean;
    }>, typeof SewedError>, Schema.Never, never, never> | Rpc.Rpc<"flush", Schema.Void, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"get", Schema.Struct<{
        filter: Schema.Struct<{
            readonly url: Schema.optionalKey<Schema.String>;
            readonly name: Schema.optionalKey<Schema.String>;
            readonly domain: Schema.optionalKey<Schema.String>;
            readonly path: Schema.optionalKey<Schema.String>;
            readonly secure: Schema.optionalKey<Schema.Boolean>;
            readonly session: Schema.optionalKey<Schema.Boolean>;
            readonly httpOnly: Schema.optionalKey<Schema.Boolean>;
        }>;
    }>, Schema.$Array<Schema.Struct<{
        readonly name: Schema.String;
        readonly value: Schema.String;
        readonly domain: Schema.optionalKey<Schema.String>;
        readonly hostOnly: Schema.optionalKey<Schema.Boolean>;
        readonly path: Schema.optionalKey<Schema.String>;
        readonly secure: Schema.optionalKey<Schema.Boolean>;
        readonly httpOnly: Schema.optionalKey<Schema.Boolean>;
        readonly session: Schema.optionalKey<Schema.Boolean>;
        readonly expirationDate: Schema.optionalKey<Schema.Finite>;
        readonly sameSite: Schema.Literals<readonly ["unspecified", "no_restriction", "lax", "strict"]>;
    }>>, typeof SewedError, never, never> | Rpc.Rpc<"remove", Schema.Struct<{
        url: Schema.String;
        name: Schema.String;
    }>, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"set", Schema.Struct<{
        details: Schema.Struct<{
            readonly url: Schema.String;
            readonly name: Schema.String;
            readonly value: Schema.String;
            readonly domain: Schema.optionalKey<Schema.String>;
            readonly path: Schema.optionalKey<Schema.String>;
            readonly secure: Schema.optionalKey<Schema.Boolean>;
            readonly httpOnly: Schema.optionalKey<Schema.Boolean>;
            readonly expirationDate: Schema.optionalKey<Schema.Finite>;
            readonly sameSite: Schema.optionalKey<Schema.Literals<readonly ["unspecified", "no_restriction", "lax", "strict"]>>;
        }>;
    }>, Schema.Void, typeof SewedError, never, never>, "sewed/binding/cookies">;
    protocol: RpcGroup.RpcGroup<Rpc.Rpc<"changes", Schema.Void, RpcSchema.Stream<Schema.Struct<{
        readonly cookie: Schema.Struct<{
            readonly name: Schema.String;
            readonly value: Schema.String;
            readonly domain: Schema.optionalKey<Schema.String>;
            readonly hostOnly: Schema.optionalKey<Schema.Boolean>;
            readonly path: Schema.optionalKey<Schema.String>;
            readonly secure: Schema.optionalKey<Schema.Boolean>;
            readonly httpOnly: Schema.optionalKey<Schema.Boolean>;
            readonly session: Schema.optionalKey<Schema.Boolean>;
            readonly expirationDate: Schema.optionalKey<Schema.Finite>;
            readonly sameSite: Schema.Literals<readonly ["unspecified", "no_restriction", "lax", "strict"]>;
        }>;
        readonly cause: Schema.Literals<readonly ["inserted", "inserted-no-change-overwrite", "inserted-no-value-change-overwrite", "explicit", "overwrite", "expired", "evicted", "expired-overwrite"]>;
        readonly removed: Schema.Boolean;
    }>, typeof SewedError>, Schema.Never, never, never> | Rpc.Rpc<"flush", Schema.Void, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"get", Schema.Struct<{
        filter: Schema.Struct<{
            readonly url: Schema.optionalKey<Schema.String>;
            readonly name: Schema.optionalKey<Schema.String>;
            readonly domain: Schema.optionalKey<Schema.String>;
            readonly path: Schema.optionalKey<Schema.String>;
            readonly secure: Schema.optionalKey<Schema.Boolean>;
            readonly session: Schema.optionalKey<Schema.Boolean>;
            readonly httpOnly: Schema.optionalKey<Schema.Boolean>;
        }>;
    }>, Schema.$Array<Schema.Struct<{
        readonly name: Schema.String;
        readonly value: Schema.String;
        readonly domain: Schema.optionalKey<Schema.String>;
        readonly hostOnly: Schema.optionalKey<Schema.Boolean>;
        readonly path: Schema.optionalKey<Schema.String>;
        readonly secure: Schema.optionalKey<Schema.Boolean>;
        readonly httpOnly: Schema.optionalKey<Schema.Boolean>;
        readonly session: Schema.optionalKey<Schema.Boolean>;
        readonly expirationDate: Schema.optionalKey<Schema.Finite>;
        readonly sameSite: Schema.Literals<readonly ["unspecified", "no_restriction", "lax", "strict"]>;
    }>>, typeof SewedError, never, never> | Rpc.Rpc<"remove", Schema.Struct<{
        url: Schema.String;
        name: Schema.String;
    }>, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"set", Schema.Struct<{
        details: Schema.Struct<{
            readonly url: Schema.String;
            readonly name: Schema.String;
            readonly value: Schema.String;
            readonly domain: Schema.optionalKey<Schema.String>;
            readonly path: Schema.optionalKey<Schema.String>;
            readonly secure: Schema.optionalKey<Schema.Boolean>;
            readonly httpOnly: Schema.optionalKey<Schema.Boolean>;
            readonly expirationDate: Schema.optionalKey<Schema.Finite>;
            readonly sameSite: Schema.optionalKey<Schema.Literals<readonly ["unspecified", "no_restriction", "lax", "strict"]>>;
        }>;
    }>, Schema.Void, typeof SewedError, never, never>>;
    native: (session: SessionHandle, policy: CookieSchemaPolicy) => Layer.Layer<typeof cookieSchemaCapability, SewedError, MainContext>;
};
```

### `DesktopBridge`

#### `DesktopBridge.Bridge`

```ts
type Bridge = PortBridge | ConnectionBridge;
```

#### `DesktopBridge.BridgeConnection`

Structural connection returned by non-MessagePort renderer bridges (e.g. Electrobun WebSocket).

```ts
interface BridgeConnection {
  readonly send: (message: string | Uint8Array) => void;
  readonly subscribe: (
    receive: (message: unknown) => void,
    close: (reason: unknown) => void,
  ) => () => void;
  readonly close: () => void;
  /** Optional leading headroom bytes reserved in binary packets for zero-copy framing. */
  readonly binaryHeadroom?: number;
}
```

#### `DesktopBridge.CloseGate`

Namespace; see the members below.

#### `DesktopBridge.CloseGate.make`

Gates a native close/quit event behind a decidable, resolved against the owner's own registry.
`approve` performs the real close/quit once the resolved answer allows it; `event` and
`approvingAnswer` are fixed at construction, since both quit and window-close events carry nothing
that changes across requests for the same owner. Generic over `Event`/`Answer` because two owners
gate an event this way — `internal/AppRuntime.ts` for `App.Quit` and `internal/WindowClose.ts`
for `Window.Close` — and each passes its own registry, decidable, event, and approving answer:
nothing here names "quit" or "allow" itself.

Composition replaces what this module used to enforce alone: any number of deciders may be
installed on `decidable` through the owner's own `decide`, and the registry's own composition rule
(declared on the decidable, not here) decides among them. There is no longer a single "guard" slot
and no `Limit` failure for a second one.

The approving answer is compared with `===`, not structurally: every decidable this wave gates a
close/quit event with answers in a plain string literal union (`"allow" | "deny"`), for which `===`
and structural equality agree. A future `Answer` that is a tagged object would not be `===`-equal to
`approvingAnswer` even when structurally identical, since `resolveCore` decodes every candidate
afresh — this gate is narrower than its `Answer` type parameter alone suggests.

`event` and `approvingAnswer` are `NoInfer`d so `Event`/`Answer` are fixed by `decidable` alone, the
same idiom `Decision.ts`'s `fallback` uses. `Answer` is what makes this more than defensive
symmetry: `Decidable` is covariant in `Answer`, so without `NoInfer` an `approvingAnswer` outside
what `decidable` actually produces would still type-check, by widening `Answer` to a union that
admits both instead of being checked against the decidable's own answer type. Left uninferred, that
compiles clean and the gate is silently inert — nothing installed ever equals an approving answer it
was never wired to reach.

`event` is `NoInfer`d for the identical reason, and this is proven differential rather than kept
for symmetry alone: for a decidable whose event is a literal union (`Schema.Literals(["opened",
"hidden"])`, say), passing a literal outside that union is `TS2345` with `NoInfer<Event>` in place
and compiles clean without it — pinned in `decision-types.ts`. TypeScript reduces multiple
inference candidates by union when every one is a literal over the same base type, and by common
supertype otherwise, which is why every event this wave actually gates with (a plain object) does
not expose the gap in practice; the guarantee itself does not depend on that.

`O` is the owner kind, and it is what stops this gate being handed a registry that can never
resolve its own decidable — a wrong pairing here is not a gate that fails, it is a gate whose
resolution never consults anything. `O` is inferred from `registry` alone and the decidable's own
owner is checked against it, which is why the decidable's fifth type argument is `NoInfer<O>` and
not a bare `O`: with a bare `O` the two inference sites reduce to the _union_ of both owners and
the wrong pairing compiles clean — the same hazard `Event` and `Answer` above document, one type
parameter over, and proven the same way, by compiling both spellings.

```ts
const make: <Event, Answer, O extends OwnerKind>(approve: () => void, registry: Resolver<O>, decidable: Decidable<Event, Answer, "sync" | "async", "first" | "restrictive", NoInfer<O>>, event: NoInfer<Event>, approvingAnswer: NoInfer<Answer>) => {
    request(): void;
    close(): Effect.Effect<void>;
};
```

#### `DesktopBridge.Connection`

```ts
interface Connection {
  readonly send: (message: Wire) => void;
  readonly subscribe: (
    receive: (message: unknown) => void,
    close: (reason: SewedError) => void,
  ) => () => void;
  readonly close: () => void;
  /** Optional leading headroom bytes reserved in binary packets so framed transports can prepend headers zero-copy. */
  readonly binaryHeadroom?: number;
}
```

#### `DesktopBridge.ConnectionBridge`

```ts
interface ConnectionBridge<Handshake = unknown> {
  readonly kind: "connection";
  readonly hello: () => Promise<Handshake>;
  readonly open: (session: string, slot: string, connection: string) => Promise<BridgeConnection>;
  readonly observe: (session: string, batch: string) => Promise<void>;
  readonly disconnect: (session: string) => void;
  /** Optional native path lookup; absent on system webview hosts that do not disclose file paths. */
  readonly pathOf?: (file: File) => string;
}
```

#### `DesktopBridge.DecisionRegistry`

Namespace; see the members below.

#### `DesktopBridge.DecisionRegistry.Control`

What an owner must expose for its deciders to refuse installation after it closes.

```ts
interface Control {
  readonly isClosed: () => boolean;
}
```

#### `DesktopBridge.DecisionRegistry.decide`

Builds the `decide` an owner exposes, which is {@link Decision.Owner}'s method: a scoped install.
The decider starts deciding when this Effect runs and is removed when the caller's scope closes: it
is not consulted by any resolution that begins after that. A resolution already in flight when the
scope closes is unaffected — `resolveCore` snapshots its entry list at the start of each resolution,
so it still completes with every decider installed when it began, this one included.

An owner that has already closed refuses with `Closed` rather than registering a decider nothing
will consult. `isClosed` is read when this Effect runs rather than when it is built — the body is
deferred, the way every `Effect.gen` body is — so an owner that closes between building the
install and running it still refuses.

An asynchronous decider's services are provided from the installing Effect's own context, the way
`internal/CloseGate.ts`'s `make` captures it, so the decider runs inside a native callback later
with the services its installer had. That is why the returned Effect requires the decider's `R`.

`installOne` itself can throw now — a hook's `attach`, run when this decider is the decidable's
first, and a decidable belonging to another owner — so the install step is `Effect.try`, not
`Effect.sync`, and it re-raises a thrown `SewedError` as itself: a thrown `attach` surfaces here
as code `Native` and a foreign decidable as the `Protocol` `installOne` threw, both typed failures
this Effect already declares rather than a defect the caller never asked for the shape of.

`O` is inferred from `registry`'s own `owner` and threaded into the returned function's decidable
parameter, which is what makes this the `decide` of {@link Decision.Owner}`<O>` and nothing
wider. Every owner's handle publishes the result of one of these calls, so the owner kind its
registry was built with is the owner kind its `decide` accepts — a construction site that names
the wrong one is a compile error against that handle's own contract assertions.

```ts
const decide: <O extends OwnerKind>(registry: Registry<O>, control: Control) => <Event, Answer, Timing extends "sync" | "async", R = never>(decidable: Decidable<Event, Answer, Timing, Composition, O>, decider: DeciderFor<NoInfer<Event>, NoInfer<Answer>, NoInfer<Timing>, R>) => Effect.Effect<void, SewedError, MainContext | Scope.Scope | R>;
```

#### `DesktopBridge.DecisionRegistry.fallback`

Declares one owner's override of `decidable`'s own fallback. Validated when the registry that
receives it is built (`make`, not here) — so a bad override fails at construction rather than
inside an Electron callback — against everything `decidable()` itself validates its own `fallback`
against: the answer schema, and, under restrictive composition, membership in the decidable's own
`order`. The second check matters for the same reason it matters in `Decision.decidable`'s own
fallback check: an override outside the declared order cannot rank, so a decider that fails would
contribute nothing instead of the fallback, and the resolution could answer less restrictively
than the decidable itself declares — the exact guarantee restrictive composition exists to give.

The owner check happens there too, and for the same reason: an override for another owner's
decidable is data this registry can never reach, and a posture nobody applies is exactly the
silent kind of wrong this wave exists to end. `decidable` keeps the "any decidable" spelling —
`fallback` is declared long before it meets a registry, and which owner it is for is the
registry's question, not this one's.

```ts
const fallback: <Event, Answer, Timing extends "sync" | "async">(decidable: Decidable<Event, Answer, Timing>, value: NoInfer<Answer>) => Fallback;
```

#### `DesktopBridge.DecisionRegistry.Fallback`

One owner's override of a decidable's own `fallback`, built by {@link fallback} and consumed only
by {@link make}. `WebContents.Download`'s catalog fallback is `deny`, the safe end for any owner
that declares nothing; a plain web contents' own registry overrides it to `prompt` at its
construction site, visible there rather than requiring a reader to cross-reference the decidable's
own declaration. See `Decidables.ts`'s doc on `Download` for why one decidable needs two postures.

Not a `ReadonlyMap<string, unknown>`: keying by the decidable's own `key` string reopens exactly
the collision `entries` above was keyed by identity to close — two decidables sharing a `key` could
override each other's fallback — and a value erased to `unknown` would need a cast to read back
typed, which is the one erasure this whole module is written to avoid: nothing here ever recovers
a type it lost. `apply` closes over `Event`, `Answer`, and `Timing` where {@link fallback} is
called, with them fully in scope, so nothing downstream — `make`, `resolveSync`, `resolveAsync` —
ever needs one to use it.

The brand is why: an object literal satisfies `{ apply: (overrides) => void }` structurally, so
without it a hand-built `{ apply: (o) => o.set(SomeDecidable, "whatever") }` would install into
`make`'s `fallbacks` with no cast, skipping every check `fallback` makes — an unvalidated override
included, and the first resolution that falls back to it would throw a decode error out of
`resolveSync`, inside the native callback the construction-time check exists to keep clean. Mirrors
`Decision.ts`'s `decidableIdentity` exactly, including why it works: `fallbackIdentity` is not
exported, so nothing outside this module can write the property key at all.

```ts
interface Fallback {
  readonly [fallbackIdentity]: true;
  readonly apply: (owner: OwnerKind, overrides: WeakMap<object, unknown>) => void;
}
```

#### `DesktopBridge.DecisionRegistry.hook`

Declares that `decidable`'s registry should call `native.attach()` the moment its entry count
goes from zero to one, and `native.detach()` the moment it goes back to zero — see `installOne`'s
own doc for exactly when, relative to the entry list, each runs. A second hook for the same
decidable fails when the registry that receives both is built, the same way a bad fallback does:
two hooks would leave `installOne` unable to tell which one owns the transition. A hook for
another owner's decidable fails there too, for the reason {@link fallback}'s own owner check
gives: its entry count would never move, so its native counterpart would never attach.

```ts
const hook: <Event, Answer, Timing extends "sync" | "async">(decidable: Decidable<Event, Answer, Timing, Composition>, native: NativeHook) => Hook;
```

#### `DesktopBridge.DecisionRegistry.Hook`

One owner's declaration that a decidable has a native counterpart that should exist only while
the decidable has at least one decider — the certificate proc and the display-media handler are
the two `internal/Session.ts` declares, and a plain web contents' input gate
(`internal/ContentsInput.ts`) is the third; `internal/WebRequest.ts`'s own tap bookkeeping is the
same idea grown by hand before this existed. Built by {@link hook} and consumed only by
{@link make}.

Mirrors `Fallback` exactly, including why it works: the brand makes a hook impossible to
_assemble_ — a hand-built `{ apply: (hooks) => hooks.set(SomeDecidable, { attach, detach }) }`
satisfies the structural shape with no cast, which would skip the duplicate check `hook` makes.
`hookIdentity` is not exported, so nothing outside this module can write the property key at all.

```ts
interface Hook {
  readonly [hookIdentity]: true;
  readonly apply: (owner: OwnerKind, hooks: HookMap) => void;
}
```

#### `DesktopBridge.DecisionRegistry.make`

```ts
const make: <O extends OwnerKind>(options: {
    /**
     * Which owner this registry decides for. Required and never defaulted: a registry that did not
     * know its own owner could not refuse another owner's decidable, and refusing is the whole point.
     */
    readonly owner: O;
    readonly fallbacks?: ReadonlyArray<Fallback>;
    readonly hooks?: ReadonlyArray<Hook>;
}) => Registry<O>;
```

#### `DesktopBridge.DecisionRegistry.Registry`

One owner's decision registry, tagged with the kind of owner it belongs to. `O` is what makes
every install door take that owner's decidables and refuse every other owner's, and it is
threaded from here into {@link decide}, so the `decide` an owner publishes carries the same
refusal — a construction site that names the wrong kind is a compile error wherever that owner's
handle says which kind it is.

`owner` (declared on {@link Resolver}) is a plain property rather than a phantom, for three
reasons: the runtime checks read it; a covariant property is what lets `O` be _inferred_ at a
`decide(registry, control)` call site with nothing annotated there; and it is the only thing
carrying `O` through to a consult-only helper, whose three resolutions name no owner at all.

```ts
interface Registry<O extends OwnerKind> extends Resolver<O> {
  readonly installOne: <Event, Answer, Timing extends "sync" | "async", R>(
    decidable: Decidable<Event, Answer, Timing, Composition, O>,
    decider: DeciderFor<NoInfer<Event>, NoInfer<Answer>, NoInfer<Timing>, R>,
    context: Context.Context<R>,
  ) => () => void;
  /**
   * Installs a decider and returns its removal. Install order is the `first` composition's order,
   * and the `chain` composition's walking order. Every composition installs through this one door,
   * which is what keeps a hook's entry-count edges true whatever a decidable composes as.
   */
  readonly install: <Event, Answer, Timing extends "sync" | "async">(
    decidable: Decidable<Event, Answer, Timing, Composition, O>,
    decider: Fits<Event, Answer, Timing>,
  ) => () => void;
}
```

#### `DesktopBridge.DecisionRegistry.Resolver`

The three resolutions, which are the only thing a helper that merely _consults_ a registry needs —
`internal/CloseGate.ts`, `internal/ContentsInput.ts`, `internal/DisplayMedia.ts`,
`internal/Session.ts`'s two permission gates, and `internal/WebRequest.ts`'s three native
listeners.

All three name `O` on the _decidable_ they resolve, not on `owner` alone. Carrying it on `owner`
alone constrained which registry a consumer would accept and said nothing about which decidable it
would then hand that registry, so `sessionResolver.resolveSync(Decidables.WebContents.Navigation,
…)` compiled clean — the consult path's own version of the install-elsewhere hole `O` exists to
close, and the one that matters most, since every consult site is inside a native Electron
callback where the refusal can only be a log and a fallback. The pairing is a compile error now,
and `foreignSync`/`resolvable` stay as the runtime half for a caller who is not compiling against
these types.

It costs no call site a type argument: each of the eleven passes a decidable whose own declared
owner kind fixes `O` by inference, exactly as `Event` and `Answer` are already fixed. What it does
cost is the `Decidable<Event, Answer, Timing>` "any owner" default here — a helper that genuinely
means "whoever owns it" is `Registry.fallback` and `Registry.hook`, which keep it.

`C` is spelled out rather than left to its default only because reaching the fifth parameter
requires naming the fourth; each resolution keeps exactly the compositions it could already fold
or rank, so a chain decidable stays out of the two ranking resolutions and a ranked one out of
`resolveChain`.

```ts
interface Resolver<O extends OwnerKind> {
  /** The kind of owner this registry decides for; every decidable installed on it must name it. */
  readonly owner: O;
  /**
   * Resolves synchronously. Only a `"sync"`-timing decidable may be resolved this way: `install`
   * refuses an async decider on one, so every entry installed *for this same decidable* is a
   * `sync` entry — there is no async-entry branch here to fall back silently, because there is
   * nothing left for it to do.
   */
  readonly resolveSync: <Event, Answer>(
    decidable: Decidable<Event, Answer, "sync", "first" | "restrictive", O>,
    event: NoInfer<Event>,
  ) => Answer;
  /** Resolves as an Effect, running the deciders in order and awaiting each. */
  readonly resolveAsync: <Event, Answer>(
    decidable: Decidable<Event, Answer, "sync" | "async", "first" | "restrictive", O>,
    event: NoInfer<Event>,
  ) => Effect.Effect<Answer, never>;
  /**
   * Resolves a chain decidable: a fold over the installed deciders rather than a ranking of their
   * answers — see {@link chainCore}. Only a `"chain"` decidable reaches it, and `resolveAsync`
   * refuses one, so neither resolution can be asked for an outcome it has no way to produce.
   */
  readonly resolveChain: <Event, Answer>(
    decidable: Decidable<Event, Answer, "sync" | "async", "chain", O>,
    event: NoInfer<Event>,
  ) => Effect.Effect<ChainOutcome<Event, Answer>>;
}
```

#### `DesktopBridge.electrobunLayer`

Nominal `ElectrobunContext` layer provided by `@sewed/electrobun`.

```ts
const electrobunLayer: Layer.Layer<ElectrobunContext>;
```

#### `DesktopBridge.formatUpdaterError`

```ts
const formatUpdaterError: (cause: unknown) => string;
```

#### `DesktopBridge.Hello`

```ts
const Hello: Schema.Struct<{
    readonly session: Schema.String;
    readonly runtimeId: Schema.String;
    readonly tracing: Schema.Boolean;
    readonly bindings: Schema.$Array<Schema.Struct<{
        readonly key: Schema.String;
        readonly ownerId: Schema.String;
    }>>;
}>;
export type { Hello as Hello };
```

#### `DesktopBridge.mainLayer`

Nominal `MainContext` layer provided by desktop host entrypoints.

```ts
const mainLayer: Layer.Layer<MainContext>;
```

#### `DesktopBridge.make`

Creates a scoped host session bridge attached to the caller's Effect scope.

```ts
const make: (options: SessionBridgeOptions) => Effect.Effect<SessionBridge, never, Scope.Scope>;
```

#### `DesktopBridge.makeUpdaterHandle`

Shared state machine, concurrency guard, and background scheduler backing `Updater.make`
across Electron, Electrobun, and `Testing.desktop()`.

```ts
const makeUpdaterHandle: (backend: UpdaterBackend, options?: Options) => Effect.Effect<UpdaterHandle, SewedError, MainContext | Scope.Scope>;
```

#### `DesktopBridge.maxMessageBytes`

```ts
const maxMessageBytes: number;
```

#### `DesktopBridge.Packet`

```ts
const Packet: Schema.Struct<{
    readonly connection: Schema.String;
    readonly error: Schema.String;
}>;
export type { Packet as Packet };
```

#### `DesktopBridge.PortBridge`

```ts
interface PortBridge<Handshake = unknown, Opened = unknown> {
  readonly kind?: "port";
  readonly hello: () => Promise<Handshake>;
  readonly open: (session: string, slot: string, connection: string) => Promise<Opened>;
  readonly observe: (session: string, batch: string) => Promise<void>;
  readonly close: (session: string, connection: string) => void;
  readonly disconnect: (session: string) => void;
  readonly subscribe: (connection: string, receive: (packet: unknown) => void) => () => void;
  /** The native path of a `File` the user dropped or chose; empty when it has none. */
  readonly pathOf: (file: File) => string;
}
```

#### `DesktopBridge.SessionBridge`

Runtime-agnostic host bridge for connection-oriented desktop runtimes (Electrobun, memory test
hosts, or custom webview adapters). Enforces the exact same bound-URL handshake, connection
limits, relay validation, diagnostics forwarding, and navigation teardown invariants as
Electron's `MainBridge`.

```ts
interface SessionBridge {
  readonly configure: (url: URL, bindings: ReadonlyArray<Bound>) => void;
  readonly hello: (pageUrl: string) => typeof Hello.Type;
  readonly open: (token: unknown, key: unknown, id: unknown, peer: Connection) => Promise<string>;
  readonly observe: (token: unknown, batch: unknown, processId?: number) => void;
  readonly closeConnection: (token: unknown, id: unknown, reason?: string) => void;
  readonly disconnect: (token: unknown) => void;
  readonly navigated: (inPlace: boolean, url?: string) => void;
  readonly dispose: (
    reason: Extract<
      Event,
      {
        _tag: "BindingClosed";
      }
    >["reason"],
  ) => void;
}
```

#### `DesktopBridge.SessionBridgeOptions`

```ts
interface SessionBridgeOptions {
  readonly surfaceId: string | number;
  readonly onPacket?: (packet: typeof Packet.Type) => void;
}
```

#### `DesktopBridge.spawnSubprocess`

Portable out-of-process `Utility.spawn` implementation using `node:child_process.fork` + IPC.
Runs identically under Bun (Electrobun) and Node without Electron's `utilityProcess`.

```ts
const spawnSubprocess: <Rpcs extends Rpc.Any, Keys extends string, const B extends ReadonlyArray<Bound<Keys>> = []>(entry: Entry<Rpcs, Keys> & Complete<Keys, B>, options?: {
    readonly bindings: B;
}, serialization?: "json" | "advanced") => Effect.Effect<UtilityHandle<Rpcs>, SewedError, MainContext | Scope.Scope>;
```

#### `DesktopBridge.UpdaterBackend`

```ts
interface UpdaterBackend {
  readonly currentVersion: string;
  readonly supported: boolean;
  readonly unsupportedReason?: string;
  readonly check: (emit: (event: UpdaterBackendEvent) => void) => Promise<{
    readonly startedDownload?: boolean;
    readonly available?: boolean;
  } | void>;
  readonly download: (emit: (event: UpdaterBackendEvent) => void) => Promise<void>;
  readonly install: () => Promise<boolean> | boolean;
  readonly subscribe?: (emit: (event: UpdaterBackendEvent) => void) => () => void;
  readonly dispose?: () => void;
}
```

#### `DesktopBridge.UpdaterBackendEvent`

```ts
type UpdaterBackendEvent =
  | {
      readonly kind: "checking";
    }
  | {
      readonly kind: "available";
      readonly version?: string;
      readonly releaseNotes?: string;
    }
  | {
      readonly kind: "up-to-date";
    }
  | {
      readonly kind: "downloading";
      readonly percent?: number;
    }
  | {
      readonly kind: "downloaded";
      readonly version?: string;
      readonly releaseNotes?: string;
    }
  | {
      readonly kind: "cancelled";
    }
  | {
      readonly kind: "installing";
    }
  | {
      readonly kind: "error";
      readonly message: string;
    };
```

#### `DesktopBridge.validateUpdaterFeed`

```ts
const validateUpdaterFeed: (feed: Feed | undefined) => Effect.Effect<Feed, SewedError>;
```

#### `DesktopBridge.Wire`

```ts
type Wire = string | Uint8Array;
```

### `DesktopContext`

Requirement for portable desktop programs that run on any Sewed host (Electron or Electrobun).

```ts
type DesktopContext = MainContext | DesktopHost;
```

### `DesktopDriver`

The complete runtime driver contract implemented by `@sewed/electron`, `@sewed/electrobun`,
and `@sewed/core/testing`'s in-memory desktop host.

```ts
interface DesktopDriver {
  readonly host: HostKind;
  readonly app: AppDriver;
  readonly windows: {
    readonly make: (
      options?: WindowOptions,
    ) => Effect.Effect<WindowHandle, SewedError, MainContext | Scope.Scope>;
  };
  readonly dialog: DialogOperations;
  readonly tray: {
    readonly make: (
      options: Options,
    ) => Effect.Effect<TrayHandle, SewedError, MainContext | Scope.Scope>;
  };
  readonly screen: {
    readonly primary: Effect.Effect<Display, SewedError, MainContext>;
    readonly all: Effect.Effect<ReadonlyArray<Display>, SewedError, MainContext>;
    readonly cursor: Effect.Effect<Point, SewedError, MainContext>;
    readonly changes: Stream.Stream<Change, SewedError, MainContext>;
  };
  readonly globalShortcut: {
    readonly register: (
      accelerator: Accelerator,
    ) => Effect.Effect<
      Stream.Stream<void, SewedError, MainContext>,
      SewedError,
      MainContext | Scope.Scope
    >;
    readonly isRegistered: (
      accelerator: Accelerator,
    ) => Effect.Effect<boolean, SewedError, MainContext>;
  };
  readonly clipboard: Core<MainContext>;
  readonly shell: ShellPolicyCore<MainContext>;
  readonly notification: NotificationPolicyCore<MainContext> & {
    readonly supported: Effect.Effect<boolean, SewedError, MainContext>;
  };
  readonly session: {
    readonly defaultSession: Effect.Effect<SessionHandle, SewedError, MainContext>;
    readonly fromPartition: (
      partition: Partition,
    ) => Effect.Effect<SessionHandle, SewedError, MainContext>;
  };
  readonly nativeTheme: NativeThemeOperations;
  readonly updater: {
    readonly make: (
      options?: UpdaterOptions,
    ) => Effect.Effect<UpdaterHandle, SewedError, MainContext | Scope.Scope>;
  };
  readonly utility: {
    readonly spawn: <
      Rpcs extends Rpc.Any,
      Keys extends string,
      const B extends ReadonlyArray<Bound<Keys>> = [],
    >(
      entry: UtilityEntry<Rpcs, Keys> & Complete<Keys, B>,
      options?: {
        readonly bindings: B;
      },
    ) => Effect.Effect<UtilityHandle<Rpcs>, SewedError, MainContext | Scope.Scope>;
  };
}
```

### `DesktopHost`

Effect Context service supplying the active native desktop runtime driver.

```ts
class DesktopHost extends DesktopHost_base {}
```

### `Dialog`

Portable standalone dialog operations backed by `DesktopHost`.

```ts
const Dialog: {
    open: (options: OpenOptions) => Effect.Effect<DialogSchemaOpenResult, SewedError, DesktopContext>;
    save: (options?: SaveOptions) => Effect.Effect<SaveResult, SewedError, DesktopContext>;
    message: (options: MessageOptions) => Effect.Effect<MessageResult, SewedError, DesktopContext>;
};
```

### `DialogOperations`

Portable file and message dialog operations.

```ts
interface DialogOperations {
  readonly open: (options: OpenOptions) => Effect.Effect<OpenResult, SewedError, MainContext>;
  readonly save: (options?: SaveOptions) => Effect.Effect<SaveResult, SewedError, MainContext>;
  readonly message: (
    options: MessageOptions,
  ) => Effect.Effect<MessageResult, SewedError, MainContext>;
}
```

### `DockOperations`

Dock operations shared across hosts (no-op or typed `Native` off macOS).

```ts
interface DockOperations {
  readonly setBadge: (text: string) => Effect.Effect<void, SewedError, MainContext>;
  readonly setProgress: (progress: number | null) => Effect.Effect<void, SewedError, MainContext>;
  readonly hide: Effect.Effect<void, SewedError, MainContext>;
  readonly show: Effect.Effect<void, SewedError, MainContext>;
  readonly visible: Effect.Effect<boolean, SewedError, MainContext>;
  readonly menu: (
    options: DockOptions,
  ) => Effect.Effect<MenuHandle<DockOptions>, SewedError, MainContext | Scope.Scope>;
}
```

### `DownloadEvent`

Portable download progress and completion event emitted by a window's web contents.

```ts
type DownloadEvent =
  | {
      readonly kind: "started";
      readonly url: string;
      readonly filename?: string;
      readonly totalBytes?: number;
    }
  | {
      readonly kind: "progress";
      readonly url: string;
      readonly receivedBytes: number;
      readonly totalBytes?: number;
    }
  | {
      readonly kind: "completed";
      readonly url: string;
      readonly path?: string;
      readonly totalBytes?: number;
    }
  | {
      readonly kind: "failed";
      readonly url: string;
      readonly error: string;
    };
```

### `GlobalShortcut`

Portable global shortcut registration backed by `DesktopHost`.

```ts
const GlobalShortcut: {
    register: (accelerator: Accelerator) => Effect.Effect<Stream.Stream<void, SewedError, MainContext>, SewedError, DesktopContext | Scope.Scope>;
    isRegistered: (accelerator: Accelerator) => Effect.Effect<boolean, SewedError, DesktopContext>;
};
```

### `Hello`

```ts
const Hello: Schema.Struct<{
    readonly session: Schema.String;
    readonly runtimeId: Schema.String;
    readonly tracing: Schema.Boolean;
    readonly bindings: Schema.$Array<Schema.Struct<{
        readonly key: Schema.String;
        readonly ownerId: Schema.String;
    }>>;
}>;
export type { Hello as Hello };
```

### `host`

```ts
const host: <Rpcs extends Rpc.Any, E, R>(protocol: RpcGroup.RpcGroup<Rpcs>, handlers: HandlerLayer<Rpcs, E, R>) => Effect.Effect<Binding.Owner<Rpcs>, E, R | MainContext | Scope.Scope>;
```

### `HostKind`

Identifies the active native host runtime providing `DesktopHost`.

```ts
type HostKind = "electron" | "electrobun" | "memory" | (string & {});
```

### `MenuHandle`

Portable owned application or dock menu handle.

```ts
interface MenuHandle<O = ApplicationOptions> {
  readonly replace: (options: O) => Effect.Effect<void, SewedError>;
  readonly selections: Stream.Stream<Selection, SewedError, MainContext>;
  readonly item: (id: string) => Effect.Effect<ItemState, SewedError>;
  readonly update: (id: string, change: ItemUpdate) => Effect.Effect<void, SewedError>;
  readonly visibility: Stream.Stream<"will-show" | "will-close", SewedError, MainContext>;
}
```

### `NativeTheme`

Portable native theme operations and capability layer backed by `DesktopHost`.

```ts
const NativeTheme: {
    Source: Schema.Literals<readonly ["system", "light", "dark"]>;
    State: Schema.Struct<{
        readonly source: Schema.Literals<readonly ["system", "light", "dark"]>;
        readonly shouldUseDarkColors: Schema.Boolean;
        readonly shouldUseHighContrastColors: Schema.Boolean;
        readonly shouldUseInvertedColorScheme: Schema.Boolean;
        readonly inForcedColorsMode: Schema.Boolean;
        readonly prefersReducedTransparency: Schema.Boolean;
        readonly shouldDifferentiateWithoutColor: Schema.optionalKey<Schema.Boolean>;
        readonly shouldUseDarkColorsForSystemIntegratedUI: Schema.optionalKey<Schema.Boolean>;
    }>;
    capability: Capability.Capability<Rpc.Rpc<"setSource", Schema.Struct<{
        source: Schema.Literals<readonly ["system", "light", "dark"]>;
    }>, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"state", Schema.Void, RpcSchema.Stream<Schema.Struct<{
        readonly source: Schema.Literals<readonly ["system", "light", "dark"]>;
        readonly shouldUseDarkColors: Schema.Boolean;
        readonly shouldUseHighContrastColors: Schema.Boolean;
        readonly shouldUseInvertedColorScheme: Schema.Boolean;
        readonly inForcedColorsMode: Schema.Boolean;
        readonly prefersReducedTransparency: Schema.Boolean;
        readonly shouldDifferentiateWithoutColor: Schema.optionalKey<Schema.Boolean>;
        readonly shouldUseDarkColorsForSystemIntegratedUI: Schema.optionalKey<Schema.Boolean>;
    }>, typeof SewedError>, Schema.Never, never, never>, "sewed/binding/native-theme">;
    protocol: RpcGroup.RpcGroup<Rpc.Rpc<"setSource", Schema.Struct<{
        source: Schema.Literals<readonly ["system", "light", "dark"]>;
    }>, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"state", Schema.Void, RpcSchema.Stream<Schema.Struct<{
        readonly source: Schema.Literals<readonly ["system", "light", "dark"]>;
        readonly shouldUseDarkColors: Schema.Boolean;
        readonly shouldUseHighContrastColors: Schema.Boolean;
        readonly shouldUseInvertedColorScheme: Schema.Boolean;
        readonly inForcedColorsMode: Schema.Boolean;
        readonly prefersReducedTransparency: Schema.Boolean;
        readonly shouldDifferentiateWithoutColor: Schema.optionalKey<Schema.Boolean>;
        readonly shouldUseDarkColorsForSystemIntegratedUI: Schema.optionalKey<Schema.Boolean>;
    }>, typeof SewedError>, Schema.Never, never, never>>;
    current: Effect.Effect<NativeThemeSchemaState, SewedError, DesktopContext>;
    state: Stream.Stream<NativeThemeSchemaState, SewedError, DesktopContext>;
    setSource: (source: NativeThemeSchemaSource) => Effect.Effect<void, SewedError, DesktopContext>;
    native: (options?: NativeThemeSchemaOptions) => Layer.Layer<typeof nativeThemeSchemaCapability, SewedError, DesktopContext>;
};
```

### `NativeThemeOperations`

Portable native theme operations backed by the active desktop host.

```ts
interface NativeThemeOperations extends NativeThemePolicyCore<MainContext> {
  readonly current: Effect.Effect<State, SewedError, MainContext>;
}
```

### `Notification`

Portable desktop notification operations and capability layer backed by `DesktopHost`.

```ts
const Notification: {
    Action: Schema.Struct<{
        readonly id: Schema.String;
        readonly text: Schema.String;
    }>;
    Event: Schema.Union<readonly [Schema.Struct<{
        readonly kind: Schema.Literal<"shown">;
    }>, Schema.Struct<{
        readonly kind: Schema.Literal<"clicked">;
    }>, Schema.Struct<{
        readonly kind: Schema.Literal<"action">;
        readonly id: Schema.String;
    }>, Schema.Struct<{
        readonly kind: Schema.Literal<"replied">;
        readonly text: Schema.String;
    }>, Schema.Struct<{
        readonly kind: Schema.Literal<"closed">;
    }>, Schema.Struct<{
        readonly kind: Schema.Literal<"failed">;
        readonly message: Schema.String;
    }>]>;
    Options: Schema.Struct<{
        readonly title: Schema.String;
        readonly body: Schema.optionalKey<Schema.String>;
        readonly subtitle: Schema.optionalKey<Schema.String>;
        readonly silent: Schema.optionalKey<Schema.Boolean>;
        readonly urgency: Schema.optionalKey<Schema.Literals<readonly ["normal", "critical", "low"]>>;
        readonly timeout: Schema.optionalKey<Schema.Literals<readonly ["default", "never"]>>;
        readonly icon: Schema.optionalKey<Schema.String>;
        readonly actions: Schema.optionalKey<Schema.NonEmptyArray<Schema.Struct<{
            readonly id: Schema.String;
            readonly text: Schema.String;
        }>>>;
        readonly reply: Schema.optionalKey<Schema.Struct<{
            readonly placeholder: Schema.String;
        }>>;
        readonly closeButtonText: Schema.optionalKey<Schema.String>;
        readonly id: Schema.optionalKey<Schema.String>;
        readonly groupId: Schema.optionalKey<Schema.String>;
        readonly groupTitle: Schema.optionalKey<Schema.String>;
        readonly sound: Schema.optionalKey<Schema.String>;
        readonly toastXml: Schema.optionalKey<Schema.String>;
    }>;
    Timeout: Schema.Literals<readonly ["default", "never"]>;
    Urgency: Schema.Literals<readonly ["normal", "critical", "low"]>;
    capability: Capability.Capability<Rpc.Rpc<"show", Schema.Struct<{
        readonly title: Schema.String;
        readonly body: Schema.optionalKey<Schema.String>;
        readonly subtitle: Schema.optionalKey<Schema.String>;
        readonly silent: Schema.optionalKey<Schema.Boolean>;
        readonly urgency: Schema.optionalKey<Schema.Literals<readonly ["normal", "critical", "low"]>>;
        readonly timeout: Schema.optionalKey<Schema.Literals<readonly ["default", "never"]>>;
        readonly icon: Schema.optionalKey<Schema.String>;
        readonly actions: Schema.optionalKey<Schema.NonEmptyArray<Schema.Struct<{
            readonly id: Schema.String;
            readonly text: Schema.String;
        }>>>;
        readonly reply: Schema.optionalKey<Schema.Struct<{
            readonly placeholder: Schema.String;
        }>>;
        readonly closeButtonText: Schema.optionalKey<Schema.String>;
        readonly id: Schema.optionalKey<Schema.String>;
        readonly groupId: Schema.optionalKey<Schema.String>;
        readonly groupTitle: Schema.optionalKey<Schema.String>;
        readonly sound: Schema.optionalKey<Schema.String>;
        readonly toastXml: Schema.optionalKey<Schema.String>;
    }>, RpcSchema.Stream<Schema.Union<readonly [Schema.Struct<{
        readonly kind: Schema.Literal<"shown">;
    }>, Schema.Struct<{
        readonly kind: Schema.Literal<"clicked">;
    }>, Schema.Struct<{
        readonly kind: Schema.Literal<"action">;
        readonly id: Schema.String;
    }>, Schema.Struct<{
        readonly kind: Schema.Literal<"replied">;
        readonly text: Schema.String;
    }>, Schema.Struct<{
        readonly kind: Schema.Literal<"closed">;
    }>, Schema.Struct<{
        readonly kind: Schema.Literal<"failed">;
        readonly message: Schema.String;
    }>]>, typeof SewedError>, Schema.Never, never, never>, "sewed/binding/notification">;
    protocol: RpcGroup.RpcGroup<Rpc.Rpc<"show", Schema.Struct<{
        readonly title: Schema.String;
        readonly body: Schema.optionalKey<Schema.String>;
        readonly subtitle: Schema.optionalKey<Schema.String>;
        readonly silent: Schema.optionalKey<Schema.Boolean>;
        readonly urgency: Schema.optionalKey<Schema.Literals<readonly ["normal", "critical", "low"]>>;
        readonly timeout: Schema.optionalKey<Schema.Literals<readonly ["default", "never"]>>;
        readonly icon: Schema.optionalKey<Schema.String>;
        readonly actions: Schema.optionalKey<Schema.NonEmptyArray<Schema.Struct<{
            readonly id: Schema.String;
            readonly text: Schema.String;
        }>>>;
        readonly reply: Schema.optionalKey<Schema.Struct<{
            readonly placeholder: Schema.String;
        }>>;
        readonly closeButtonText: Schema.optionalKey<Schema.String>;
        readonly id: Schema.optionalKey<Schema.String>;
        readonly groupId: Schema.optionalKey<Schema.String>;
        readonly groupTitle: Schema.optionalKey<Schema.String>;
        readonly sound: Schema.optionalKey<Schema.String>;
        readonly toastXml: Schema.optionalKey<Schema.String>;
    }>, RpcSchema.Stream<Schema.Union<readonly [Schema.Struct<{
        readonly kind: Schema.Literal<"shown">;
    }>, Schema.Struct<{
        readonly kind: Schema.Literal<"clicked">;
    }>, Schema.Struct<{
        readonly kind: Schema.Literal<"action">;
        readonly id: Schema.String;
    }>, Schema.Struct<{
        readonly kind: Schema.Literal<"replied">;
        readonly text: Schema.String;
    }>, Schema.Struct<{
        readonly kind: Schema.Literal<"closed">;
    }>, Schema.Struct<{
        readonly kind: Schema.Literal<"failed">;
        readonly message: Schema.String;
    }>]>, typeof SewedError>, Schema.Never, never, never>>;
    supported: Effect.Effect<boolean, SewedError, DesktopHost | MainContext>;
    show: (options: NotificationSchemaOptions) => Stream.Stream<NotificationSchemaEvent, SewedError, DesktopContext>;
    native: () => Layer.Layer<typeof notificationSchemaCapability, SewedError, DesktopContext>;
};
```

### `Packet`

```ts
const Packet: Schema.Struct<{
    readonly connection: Schema.String;
    readonly error: Schema.String;
}>;
export type { Packet as Packet };
```

### `Partition`

A browser partition selected by a Sewed caller.

```ts
const Partition: Schema.Struct<{
    readonly kind: Schema.Literals<readonly ["memory", "persistent"]>;
    readonly name: Schema.String;
    /**
     * `raw` hands the native runtime `name` unchanged (`persist:`-prefixed for a persistent
     * partition), for an application that already has users under a native partition name. Omitted
     * or `"hashed"` keeps the default `sewed-v1-<sha256>` mapping.
     */
    readonly mapping: Schema.optionalKey<Schema.Literals<readonly ["hashed", "raw"]>>;
}>;
type Partition = typeof Partition.Type;
export type { Partition as Partition };
```

### `PortBridge`

```ts
interface PortBridge<Handshake = unknown, Opened = unknown> {
  readonly kind?: "port";
  readonly hello: () => Promise<Handshake>;
  readonly open: (session: string, slot: string, connection: string) => Promise<Opened>;
  readonly observe: (session: string, batch: string) => Promise<void>;
  readonly close: (session: string, connection: string) => void;
  readonly disconnect: (session: string) => void;
  readonly subscribe: (connection: string, receive: (packet: unknown) => void) => () => void;
  /** The native path of a `File` the user dropped or chose; empty when it has none. */
  readonly pathOf: (file: File) => string;
}
```

### `Screen`

Portable display and cursor queries backed by `DesktopHost`.

```ts
const Screen: {
    primary: Effect.Effect<Display, SewedError, DesktopContext>;
    all: Effect.Effect<ReadonlyArray<Display>, SewedError, DesktopContext>;
    cursor: Effect.Effect<Point, SewedError, DesktopContext>;
    changes: Stream.Stream<ScreenSchemaChange, SewedError, DesktopContext>;
};
```

### `Session`

Portable browser session and storage partition access backed by `DesktopHost`.

```ts
const Session: {
    defaultSession: Effect.Effect<SessionHandle, SewedError, DesktopHost | MainContext>;
    fromPartition: (partition: Partition) => Effect.Effect<SessionHandle, SewedError, DesktopContext>;
};
```

### `SessionBridge`

Runtime-agnostic host bridge for connection-oriented desktop runtimes (Electrobun, memory test
hosts, or custom webview adapters). Enforces the exact same bound-URL handshake, connection
limits, relay validation, diagnostics forwarding, and navigation teardown invariants as
Electron's `MainBridge`.

```ts
interface SessionBridge {
  readonly configure: (url: URL, bindings: ReadonlyArray<Bound>) => void;
  readonly hello: (pageUrl: string) => typeof Hello.Type;
  readonly open: (token: unknown, key: unknown, id: unknown, peer: Connection) => Promise<string>;
  readonly observe: (token: unknown, batch: unknown, processId?: number) => void;
  readonly closeConnection: (token: unknown, id: unknown, reason?: string) => void;
  readonly disconnect: (token: unknown) => void;
  readonly navigated: (inPlace: boolean, url?: string) => void;
  readonly dispose: (
    reason: Extract<
      Event,
      {
        _tag: "BindingClosed";
      }
    >["reason"],
  ) => void;
}
```

### `SessionBridgeOptions`

```ts
interface SessionBridgeOptions {
  readonly surfaceId: string | number;
  readonly onPacket?: (packet: typeof Packet.Type) => void;
}
```

### `SessionHandle`

Portable browser storage partition handle.

```ts
interface SessionHandle {
  readonly partition: string;
  readonly cookies: CookiePolicyCore<MainContext>;
  readonly clearStorage: (options: ClearOptions) => Effect.Effect<void, SewedError, MainContext>;
  readonly clearData: (options?: ClearData) => Effect.Effect<void, SewedError, MainContext>;
}
```

### `Shell`

Portable shell operations and policy-enforced capability layer backed by `DesktopHost`.

```ts
const Shell: {
    Grants: typeof ShellSchemaGrants;
    OpenResult: Schema.Struct<{
        readonly opened: Schema.Boolean;
        readonly message: Schema.String;
    }>;
    Policy: Schema.$Array<Schema.Union<readonly [Schema.Struct<{
        readonly kind: Schema.Literal<"origin">;
        readonly origin: Schema.String;
    }>, Schema.Struct<{
        readonly kind: Schema.Literal<"document">;
        readonly url: Schema.String;
    }>, Schema.Struct<{
        readonly kind: Schema.Literal<"mailto">;
        readonly address: Schema.String;
    }>, Schema.String]>>;
    capability: Capability.Capability<Rpc.Rpc<"beep", Schema.Struct<{}>, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"openExternal", Schema.Struct<{
        url: Schema.String;
    }>, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"openPath", Schema.Struct<{
        path: Schema.String;
    }>, Schema.Struct<{
        readonly opened: Schema.Boolean;
        readonly message: Schema.String;
    }>, typeof SewedError, never, never> | Rpc.Rpc<"showItemInFolder", Schema.Struct<{
        path: Schema.String;
    }>, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"trashItem", Schema.Struct<{
        path: Schema.String;
    }>, Schema.Void, typeof SewedError, never, never>, "sewed/binding/shell">;
    protocol: RpcGroup.RpcGroup<Rpc.Rpc<"beep", Schema.Struct<{}>, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"openExternal", Schema.Struct<{
        url: Schema.String;
    }>, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"openPath", Schema.Struct<{
        path: Schema.String;
    }>, Schema.Struct<{
        readonly opened: Schema.Boolean;
        readonly message: Schema.String;
    }>, typeof SewedError, never, never> | Rpc.Rpc<"showItemInFolder", Schema.Struct<{
        path: Schema.String;
    }>, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"trashItem", Schema.Struct<{
        path: Schema.String;
    }>, Schema.Void, typeof SewedError, never, never>>;
    openExternal: (url: string) => Effect.Effect<void, SewedError, DesktopContext>;
    openPath: (target: string) => Effect.Effect<ShellSchemaOpenResult, SewedError, DesktopContext>;
    showItemInFolder: (target: string) => Effect.Effect<void, SewedError, DesktopContext>;
    trashItem: (target: string) => Effect.Effect<void, SewedError, DesktopContext>;
    beep: Effect.Effect<void, SewedError, DesktopHost | MainContext>;
    native: (options: ShellSchemaOptions) => Layer.Layer<typeof shellSchemaCapability | ShellSchemaGrants, SewedError, DesktopContext>;
};
```

### `TitleBarOverlayOptions`

```ts
interface TitleBarOverlayOptions {
  readonly color?: string;
  readonly symbolColor?: string;
  readonly height?: number;
}
```

### `Tray`

Portable system tray operations backed by `DesktopHost`.

```ts
const Tray: {
    make: (options: TraySchemaOptions) => Effect.Effect<TrayHandle, SewedError, DesktopContext | Scope.Scope>;
};
```

### `TrayHandle`

Portable system tray handle.

```ts
interface TrayHandle {
  readonly setTooltip: (tooltip: string) => Effect.Effect<void, SewedError, MainContext>;
  readonly setTitle: (title: string) => Effect.Effect<void, SewedError, MainContext>;
  readonly setImage: (icon: ImageSource) => Effect.Effect<void, SewedError, MainContext>;
  readonly setMenu: (menu: MenuOptions | null) => Effect.Effect<void, SewedError, MainContext>;
  readonly setVisible: (visible: boolean) => Effect.Effect<void, SewedError, MainContext>;
  readonly bounds: Effect.Effect<Bounds, SewedError, MainContext>;
  readonly events: Stream.Stream<TrayEvent, SewedError, MainContext>;
}
```

### `Updater`

Portable desktop auto-updater backed by Electron (`electron-updater` / Squirrel) or Electrobun (`bsdiff`).

```ts
const Updater: {
    Status: Schema.Literals<readonly ["unsupported", "idle", "checking", "available", "downloading", "downloaded", "up-to-date", "installing", "error"]>;
    State: Schema.Struct<{
        readonly status: Schema.Literals<readonly ["unsupported", "idle", "checking", "available", "downloading", "downloaded", "up-to-date", "installing", "error"]>;
        readonly currentVersion: Schema.String;
        readonly availableVersion: Schema.optionalKey<Schema.String>;
        readonly releaseNotes: Schema.optionalKey<Schema.String>;
        readonly percent: Schema.optionalKey<Schema.Finite>;
        readonly checkedAt: Schema.optionalKey<Schema.Finite>;
        readonly error: Schema.optionalKey<Schema.String>;
        readonly reason: Schema.optionalKey<Schema.String>;
    }>;
    GithubFeed: Schema.Struct<{
        readonly provider: Schema.Literal<"github">;
        readonly owner: Schema.String;
        readonly repo: Schema.String;
        readonly host: Schema.optionalKey<Schema.String>;
        readonly channel: Schema.optionalKey<Schema.String>;
        readonly prerelease: Schema.optionalKey<Schema.Boolean>;
    }>;
    GenericFeed: Schema.Struct<{
        readonly provider: Schema.Literal<"generic">;
        readonly url: Schema.String;
        readonly headers: Schema.optionalKey<Schema.$Record<Schema.String, Schema.String>>;
        readonly channel: Schema.optionalKey<Schema.String>;
    }>;
    HostFeed: Schema.Struct<{
        readonly provider: Schema.Literal<"host">;
        readonly channel: Schema.optionalKey<Schema.String>;
    }>;
    Feed: Schema.Union<readonly [Schema.Struct<{
        readonly provider: Schema.Literal<"github">;
        readonly owner: Schema.String;
        readonly repo: Schema.String;
        readonly host: Schema.optionalKey<Schema.String>;
        readonly channel: Schema.optionalKey<Schema.String>;
        readonly prerelease: Schema.optionalKey<Schema.Boolean>;
    }>, Schema.Struct<{
        readonly provider: Schema.Literal<"generic">;
        readonly url: Schema.String;
        readonly headers: Schema.optionalKey<Schema.$Record<Schema.String, Schema.String>>;
        readonly channel: Schema.optionalKey<Schema.String>;
    }>, Schema.Struct<{
        readonly provider: Schema.Literal<"host">;
        readonly channel: Schema.optionalKey<Schema.String>;
    }>]>;
    capability: Capability.Capability<Rpc.Rpc<"check", Schema.Void, Schema.Struct<{
        readonly status: Schema.Literals<readonly ["unsupported", "idle", "checking", "available", "downloading", "downloaded", "up-to-date", "installing", "error"]>;
        readonly currentVersion: Schema.String;
        readonly availableVersion: Schema.optionalKey<Schema.String>;
        readonly releaseNotes: Schema.optionalKey<Schema.String>;
        readonly percent: Schema.optionalKey<Schema.Finite>;
        readonly checkedAt: Schema.optionalKey<Schema.Finite>;
        readonly error: Schema.optionalKey<Schema.String>;
        readonly reason: Schema.optionalKey<Schema.String>;
    }>, typeof SewedError, never, never> | Rpc.Rpc<"current", Schema.Void, Schema.Struct<{
        readonly status: Schema.Literals<readonly ["unsupported", "idle", "checking", "available", "downloading", "downloaded", "up-to-date", "installing", "error"]>;
        readonly currentVersion: Schema.String;
        readonly availableVersion: Schema.optionalKey<Schema.String>;
        readonly releaseNotes: Schema.optionalKey<Schema.String>;
        readonly percent: Schema.optionalKey<Schema.Finite>;
        readonly checkedAt: Schema.optionalKey<Schema.Finite>;
        readonly error: Schema.optionalKey<Schema.String>;
        readonly reason: Schema.optionalKey<Schema.String>;
    }>, typeof SewedError, never, never> | Rpc.Rpc<"download", Schema.Void, Schema.Struct<{
        readonly status: Schema.Literals<readonly ["unsupported", "idle", "checking", "available", "downloading", "downloaded", "up-to-date", "installing", "error"]>;
        readonly currentVersion: Schema.String;
        readonly availableVersion: Schema.optionalKey<Schema.String>;
        readonly releaseNotes: Schema.optionalKey<Schema.String>;
        readonly percent: Schema.optionalKey<Schema.Finite>;
        readonly checkedAt: Schema.optionalKey<Schema.Finite>;
        readonly error: Schema.optionalKey<Schema.String>;
        readonly reason: Schema.optionalKey<Schema.String>;
    }>, typeof SewedError, never, never> | Rpc.Rpc<"install", Schema.Void, Schema.Boolean, typeof SewedError, never, never> | Rpc.Rpc<"state", Schema.Void, RpcSchema.Stream<Schema.Struct<{
        readonly status: Schema.Literals<readonly ["unsupported", "idle", "checking", "available", "downloading", "downloaded", "up-to-date", "installing", "error"]>;
        readonly currentVersion: Schema.String;
        readonly availableVersion: Schema.optionalKey<Schema.String>;
        readonly releaseNotes: Schema.optionalKey<Schema.String>;
        readonly percent: Schema.optionalKey<Schema.Finite>;
        readonly checkedAt: Schema.optionalKey<Schema.Finite>;
        readonly error: Schema.optionalKey<Schema.String>;
        readonly reason: Schema.optionalKey<Schema.String>;
    }>, typeof SewedError>, Schema.Never, never, never>, "sewed/binding/updater">;
    protocol: RpcGroup.RpcGroup<Rpc.Rpc<"check", Schema.Void, Schema.Struct<{
        readonly status: Schema.Literals<readonly ["unsupported", "idle", "checking", "available", "downloading", "downloaded", "up-to-date", "installing", "error"]>;
        readonly currentVersion: Schema.String;
        readonly availableVersion: Schema.optionalKey<Schema.String>;
        readonly releaseNotes: Schema.optionalKey<Schema.String>;
        readonly percent: Schema.optionalKey<Schema.Finite>;
        readonly checkedAt: Schema.optionalKey<Schema.Finite>;
        readonly error: Schema.optionalKey<Schema.String>;
        readonly reason: Schema.optionalKey<Schema.String>;
    }>, typeof SewedError, never, never> | Rpc.Rpc<"current", Schema.Void, Schema.Struct<{
        readonly status: Schema.Literals<readonly ["unsupported", "idle", "checking", "available", "downloading", "downloaded", "up-to-date", "installing", "error"]>;
        readonly currentVersion: Schema.String;
        readonly availableVersion: Schema.optionalKey<Schema.String>;
        readonly releaseNotes: Schema.optionalKey<Schema.String>;
        readonly percent: Schema.optionalKey<Schema.Finite>;
        readonly checkedAt: Schema.optionalKey<Schema.Finite>;
        readonly error: Schema.optionalKey<Schema.String>;
        readonly reason: Schema.optionalKey<Schema.String>;
    }>, typeof SewedError, never, never> | Rpc.Rpc<"download", Schema.Void, Schema.Struct<{
        readonly status: Schema.Literals<readonly ["unsupported", "idle", "checking", "available", "downloading", "downloaded", "up-to-date", "installing", "error"]>;
        readonly currentVersion: Schema.String;
        readonly availableVersion: Schema.optionalKey<Schema.String>;
        readonly releaseNotes: Schema.optionalKey<Schema.String>;
        readonly percent: Schema.optionalKey<Schema.Finite>;
        readonly checkedAt: Schema.optionalKey<Schema.Finite>;
        readonly error: Schema.optionalKey<Schema.String>;
        readonly reason: Schema.optionalKey<Schema.String>;
    }>, typeof SewedError, never, never> | Rpc.Rpc<"install", Schema.Void, Schema.Boolean, typeof SewedError, never, never> | Rpc.Rpc<"state", Schema.Void, RpcSchema.Stream<Schema.Struct<{
        readonly status: Schema.Literals<readonly ["unsupported", "idle", "checking", "available", "downloading", "downloaded", "up-to-date", "installing", "error"]>;
        readonly currentVersion: Schema.String;
        readonly availableVersion: Schema.optionalKey<Schema.String>;
        readonly releaseNotes: Schema.optionalKey<Schema.String>;
        readonly percent: Schema.optionalKey<Schema.Finite>;
        readonly checkedAt: Schema.optionalKey<Schema.Finite>;
        readonly error: Schema.optionalKey<Schema.String>;
        readonly reason: Schema.optionalKey<Schema.String>;
    }>, typeof SewedError>, Schema.Never, never, never>>;
    githubReleaseBaseUrl: typeof updaterSchemaGithubReleaseBaseUrl;
    electronUpdateFeedUrl: typeof updaterSchemaElectronUpdateFeedUrl;
    make: (options?: UpdaterSchemaOptions) => Effect.Effect<UpdaterHandle, SewedError, DesktopContext | Scope.Scope>;
    native: (handle: UpdaterHandle) => Layer.Layer<typeof updaterSchemaCapability, SewedError, MainContext>;
};
```

### `UpdaterHandle`

Portable auto-updater handle backed by the active desktop host (Electron or Electrobun).

```ts
interface UpdaterHandle {
  /** Replays the current updater state and emits every subsequent transition. */
  readonly state: Stream.Stream<UpdaterState, SewedError, MainContext>;
  readonly current: Effect.Effect<UpdaterState, SewedError, MainContext>;
  readonly check: Effect.Effect<UpdaterState, SewedError, MainContext>;
  readonly download: Effect.Effect<UpdaterState, SewedError, MainContext>;
  readonly install: Effect.Effect<boolean, SewedError, MainContext>;
}
```

### `Utility`

Portable out-of-process utility hosting backed by `DesktopHost`.

```ts
const Utility: {
    entry: typeof utilityBaseEntry;
    spawn: <Rpcs extends Rpc.Any, Keys extends string, const B extends ReadonlyArray<Bound<Keys>> = []>(entry: UtilityBaseEntry<Rpcs, Keys> & Complete<Keys, B>, options?: {
        readonly bindings: B;
    }) => Effect.Effect<UtilityHandle<Rpcs>, SewedError, DesktopContext | Scope.Scope>;
};
```

### `UtilityHandle`

Portable utility process handle.

```ts
interface UtilityHandle<Rpcs extends Rpc.Any> extends Owner<Rpcs> {
  readonly processId: number;
  readonly shutdown: Effect.Effect<void, SewedError, MainContext>;
  readonly terminate: Effect.Effect<void, SewedError, MainContext>;
  readonly awaitExit: Effect.Effect<number, never, MainContext>;
}
```

### `WebContentsHandle`

Portable web contents surface attached to a `WindowHandle`.

```ts
interface WebContentsHandle extends Contents<MainContext> {
  readonly load: <Keys extends string, const B extends ReadonlyArray<Bound<Keys>> = []>(
    entry: RendererEntry<Keys> & Complete<Keys, B>,
    options?: {
      readonly bindings: B;
    },
  ) => Effect.Effect<void, SewedError, MainContext>;
  readonly reload: Effect.Effect<void, SewedError, MainContext>;
  readonly url: Effect.Effect<string, SewedError, MainContext>;
  readonly capture: (options?: CaptureOptions) => Effect.Effect<Capture, SewedError, MainContext>;
  readonly downloads: Stream.Stream<DownloadEvent, SewedError, MainContext>;
  readonly setNavigationRules: (
    rules: ReadonlyArray<string>,
  ) => Effect.Effect<void, SewedError, MainContext>;
  readonly decide: <Event, Answer, Timing extends "sync" | "async", R = never>(
    decidable: Decidable<Event, Answer, Timing, Composition, "contents">,
    decider: DeciderFor<NoInfer<Event>, NoInfer<Answer>, NoInfer<Timing>, R>,
  ) => Effect.Effect<void, SewedError, MainContext | Scope.Scope | R>;
  readonly openDevTools: Effect.Effect<void, SewedError, MainContext>;
  readonly closeDevTools: Effect.Effect<void, SewedError, MainContext>;
}
```

### `WindowControls`

Create the controls for a specific window in main. Bind those controls to its renderer so a button can request a resize or maximize operation without direct access to a native handle.

Portable window-controls capability over any acquired `WindowHandle`.

```ts
const WindowControls: {
    AlwaysOnTopLevel: Schema.Literals<readonly ["normal", "floating", "torn-off-menu", "modal-panel", "main-menu", "status", "pop-up-menu", "screen-saver"]>;
    Bounds: Schema.Struct<{
        readonly x: Schema.Finite;
        readonly y: Schema.Finite;
        readonly width: Schema.Finite;
        readonly height: Schema.Finite;
    }>;
    BoundsUpdate: Schema.Struct<{
        readonly x: Schema.optionalKey<Schema.Finite>;
        readonly y: Schema.optionalKey<Schema.Finite>;
        readonly width: Schema.optionalKey<Schema.Finite>;
        readonly height: Schema.optionalKey<Schema.Finite>;
    }>;
    Opacity: Schema.Finite;
    Progress: Schema.Finite;
    ProgressMode: Schema.Literals<readonly ["none", "normal", "indeterminate", "error", "paused"]>;
    State: Schema.Struct<{
        readonly bounds: Schema.Struct<{
            readonly x: Schema.Finite;
            readonly y: Schema.Finite;
            readonly width: Schema.Finite;
            readonly height: Schema.Finite;
        }>;
        readonly normalBounds: Schema.Struct<{
            readonly x: Schema.Finite;
            readonly y: Schema.Finite;
            readonly width: Schema.Finite;
            readonly height: Schema.Finite;
        }>;
        readonly contentBounds: Schema.Struct<{
            readonly x: Schema.Finite;
            readonly y: Schema.Finite;
            readonly width: Schema.Finite;
            readonly height: Schema.Finite;
        }>;
        readonly visible: Schema.Boolean;
        readonly focused: Schema.Boolean;
        readonly minimized: Schema.Boolean;
        readonly maximized: Schema.Boolean;
        readonly fullScreen: Schema.Boolean;
        readonly simpleFullScreen: Schema.Boolean;
        readonly title: Schema.String;
        readonly alwaysOnTop: Schema.Boolean;
        readonly opacity: Schema.Finite;
        readonly resizable: Schema.Boolean;
        readonly movable: Schema.Boolean;
        readonly minimizable: Schema.Boolean;
        readonly maximizable: Schema.Boolean;
        readonly closable: Schema.Boolean;
        readonly fullScreenable: Schema.Boolean;
        readonly menuBarVisible: Schema.Boolean;
        readonly kiosk: Schema.Boolean;
    }>;
    capability: Capability.Capability<Rpc.Rpc<"audio", Schema.Void, RpcSchema.Stream<Schema.Struct<{
        readonly muted: Schema.Boolean;
        readonly audible: Schema.Boolean;
    }>, typeof SewedError>, Schema.Never, never, never> | Rpc.Rpc<"back", Schema.Void, Schema.Union<readonly [Schema.Struct<{
        readonly status: Schema.Literal<"ready">;
        readonly url: Schema.String;
        readonly processId: Schema.Finite;
        readonly httpStatus: Schema.Finite;
    }>, Schema.Struct<{
        readonly status: Schema.Literal<"failed">;
        readonly url: Schema.String;
        readonly code: Schema.Finite;
        readonly description: Schema.String;
    }>]>, typeof SewedError, never, never> | Rpc.Rpc<"close", Schema.Void, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"current", Schema.Void, Schema.Struct<{
        readonly bounds: Schema.Struct<{
            readonly x: Schema.Finite;
            readonly y: Schema.Finite;
            readonly width: Schema.Finite;
            readonly height: Schema.Finite;
        }>;
        readonly normalBounds: Schema.Struct<{
            readonly x: Schema.Finite;
            readonly y: Schema.Finite;
            readonly width: Schema.Finite;
            readonly height: Schema.Finite;
        }>;
        readonly contentBounds: Schema.Struct<{
            readonly x: Schema.Finite;
            readonly y: Schema.Finite;
            readonly width: Schema.Finite;
            readonly height: Schema.Finite;
        }>;
        readonly visible: Schema.Boolean;
        readonly focused: Schema.Boolean;
        readonly minimized: Schema.Boolean;
        readonly maximized: Schema.Boolean;
        readonly fullScreen: Schema.Boolean;
        readonly simpleFullScreen: Schema.Boolean;
        readonly title: Schema.String;
        readonly alwaysOnTop: Schema.Boolean;
        readonly opacity: Schema.Finite;
        readonly resizable: Schema.Boolean;
        readonly movable: Schema.Boolean;
        readonly minimizable: Schema.Boolean;
        readonly maximizable: Schema.Boolean;
        readonly closable: Schema.Boolean;
        readonly fullScreenable: Schema.Boolean;
        readonly menuBarVisible: Schema.Boolean;
        readonly kiosk: Schema.Boolean;
    }>, typeof SewedError, never, never> | Rpc.Rpc<"find", Schema.Struct<{
        text: Schema.String;
        options: Schema.optionalKey<Schema.Struct<{
            readonly forward: Schema.optionalKey<Schema.Boolean>;
            readonly matchCase: Schema.optionalKey<Schema.Boolean>;
        }>>;
    }>, RpcSchema.Stream<Schema.Struct<{
        readonly activeMatchOrdinal: Schema.Int;
        readonly matches: Schema.Int;
        readonly selectionArea: Schema.Struct<{
            readonly x: Schema.Finite;
            readonly y: Schema.Finite;
            readonly width: Schema.Finite;
            readonly height: Schema.Finite;
        }>;
        readonly finalUpdate: Schema.Boolean;
    }>, typeof SewedError>, Schema.Never, never, never> | Rpc.Rpc<"findNext", Schema.Struct<{
        forward: Schema.Boolean;
    }>, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"flash", Schema.Struct<{
        flash: Schema.Boolean;
    }>, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"focus", Schema.Void, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"forward", Schema.Void, Schema.Union<readonly [Schema.Struct<{
        readonly status: Schema.Literal<"ready">;
        readonly url: Schema.String;
        readonly processId: Schema.Finite;
        readonly httpStatus: Schema.Finite;
    }>, Schema.Struct<{
        readonly status: Schema.Literal<"failed">;
        readonly url: Schema.String;
        readonly code: Schema.Finite;
        readonly description: Schema.String;
    }>]>, typeof SewedError, never, never> | Rpc.Rpc<"hide", Schema.Void, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"history", Schema.Void, RpcSchema.Stream<Schema.Struct<{
        readonly index: Schema.Int;
        readonly entries: Schema.$Array<Schema.Struct<{
            readonly url: Schema.String;
            readonly title: Schema.String;
        }>>;
        readonly canGoBack: Schema.Boolean;
        readonly canGoForward: Schema.Boolean;
    }>, typeof SewedError>, Schema.Never, never, never> | Rpc.Rpc<"maximize", Schema.Void, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"minimize", Schema.Void, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"restore", Schema.Void, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"setAlwaysOnTop", Schema.Struct<{
        alwaysOnTop: Schema.Boolean;
        level: Schema.optionalKey<Schema.Literals<readonly ["normal", "floating", "torn-off-menu", "modal-panel", "main-menu", "status", "pop-up-menu", "screen-saver"]>>;
    }>, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"setAudioMuted", Schema.Struct<{
        muted: Schema.Boolean;
    }>, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"setBounds", Schema.Struct<{
        readonly x: Schema.optionalKey<Schema.Finite>;
        readonly y: Schema.optionalKey<Schema.Finite>;
        readonly width: Schema.optionalKey<Schema.Finite>;
        readonly height: Schema.optionalKey<Schema.Finite>;
    }>, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"setFullScreen", Schema.Struct<{
        fullScreen: Schema.Boolean;
    }>, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"setOpacity", Schema.Struct<{
        opacity: Schema.Finite;
    }>, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"setProgress", Schema.Struct<{
        progress: Schema.Finite;
        mode: Schema.optionalKey<Schema.Literals<readonly ["none", "normal", "indeterminate", "error", "paused"]>>;
    }>, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"setSimpleFullScreen", Schema.Struct<{
        simpleFullScreen: Schema.Boolean;
    }>, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"setTitle", Schema.Struct<{
        title: Schema.String;
    }>, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"setZoom", Schema.Struct<{
        factor: Schema.Finite;
    }>, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"show", Schema.Void, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"showInactive", Schema.Void, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"state", Schema.Void, RpcSchema.Stream<Schema.Struct<{
        readonly bounds: Schema.Struct<{
            readonly x: Schema.Finite;
            readonly y: Schema.Finite;
            readonly width: Schema.Finite;
            readonly height: Schema.Finite;
        }>;
        readonly normalBounds: Schema.Struct<{
            readonly x: Schema.Finite;
            readonly y: Schema.Finite;
            readonly width: Schema.Finite;
            readonly height: Schema.Finite;
        }>;
        readonly contentBounds: Schema.Struct<{
            readonly x: Schema.Finite;
            readonly y: Schema.Finite;
            readonly width: Schema.Finite;
            readonly height: Schema.Finite;
        }>;
        readonly visible: Schema.Boolean;
        readonly focused: Schema.Boolean;
        readonly minimized: Schema.Boolean;
        readonly maximized: Schema.Boolean;
        readonly fullScreen: Schema.Boolean;
        readonly simpleFullScreen: Schema.Boolean;
        readonly title: Schema.String;
        readonly alwaysOnTop: Schema.Boolean;
        readonly opacity: Schema.Finite;
        readonly resizable: Schema.Boolean;
        readonly movable: Schema.Boolean;
        readonly minimizable: Schema.Boolean;
        readonly maximizable: Schema.Boolean;
        readonly closable: Schema.Boolean;
        readonly fullScreenable: Schema.Boolean;
        readonly menuBarVisible: Schema.Boolean;
        readonly kiosk: Schema.Boolean;
    }>, typeof SewedError>, Schema.Never, never, never> | Rpc.Rpc<"stopFind", Schema.Struct<{
        action: Schema.Literals<readonly ["clearSelection", "keepSelection", "activateSelection"]>;
    }>, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"zoom", Schema.Void, RpcSchema.Stream<Schema.Struct<{
        readonly factor: Schema.Finite;
    }>, typeof SewedError>, Schema.Never, never, never>, "sewed/binding/window-controls">;
    protocol: RpcGroup.RpcGroup<Rpc.Rpc<"audio", Schema.Void, RpcSchema.Stream<Schema.Struct<{
        readonly muted: Schema.Boolean;
        readonly audible: Schema.Boolean;
    }>, typeof SewedError>, Schema.Never, never, never> | Rpc.Rpc<"back", Schema.Void, Schema.Union<readonly [Schema.Struct<{
        readonly status: Schema.Literal<"ready">;
        readonly url: Schema.String;
        readonly processId: Schema.Finite;
        readonly httpStatus: Schema.Finite;
    }>, Schema.Struct<{
        readonly status: Schema.Literal<"failed">;
        readonly url: Schema.String;
        readonly code: Schema.Finite;
        readonly description: Schema.String;
    }>]>, typeof SewedError, never, never> | Rpc.Rpc<"close", Schema.Void, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"current", Schema.Void, Schema.Struct<{
        readonly bounds: Schema.Struct<{
            readonly x: Schema.Finite;
            readonly y: Schema.Finite;
            readonly width: Schema.Finite;
            readonly height: Schema.Finite;
        }>;
        readonly normalBounds: Schema.Struct<{
            readonly x: Schema.Finite;
            readonly y: Schema.Finite;
            readonly width: Schema.Finite;
            readonly height: Schema.Finite;
        }>;
        readonly contentBounds: Schema.Struct<{
            readonly x: Schema.Finite;
            readonly y: Schema.Finite;
            readonly width: Schema.Finite;
            readonly height: Schema.Finite;
        }>;
        readonly visible: Schema.Boolean;
        readonly focused: Schema.Boolean;
        readonly minimized: Schema.Boolean;
        readonly maximized: Schema.Boolean;
        readonly fullScreen: Schema.Boolean;
        readonly simpleFullScreen: Schema.Boolean;
        readonly title: Schema.String;
        readonly alwaysOnTop: Schema.Boolean;
        readonly opacity: Schema.Finite;
        readonly resizable: Schema.Boolean;
        readonly movable: Schema.Boolean;
        readonly minimizable: Schema.Boolean;
        readonly maximizable: Schema.Boolean;
        readonly closable: Schema.Boolean;
        readonly fullScreenable: Schema.Boolean;
        readonly menuBarVisible: Schema.Boolean;
        readonly kiosk: Schema.Boolean;
    }>, typeof SewedError, never, never> | Rpc.Rpc<"find", Schema.Struct<{
        text: Schema.String;
        options: Schema.optionalKey<Schema.Struct<{
            readonly forward: Schema.optionalKey<Schema.Boolean>;
            readonly matchCase: Schema.optionalKey<Schema.Boolean>;
        }>>;
    }>, RpcSchema.Stream<Schema.Struct<{
        readonly activeMatchOrdinal: Schema.Int;
        readonly matches: Schema.Int;
        readonly selectionArea: Schema.Struct<{
            readonly x: Schema.Finite;
            readonly y: Schema.Finite;
            readonly width: Schema.Finite;
            readonly height: Schema.Finite;
        }>;
        readonly finalUpdate: Schema.Boolean;
    }>, typeof SewedError>, Schema.Never, never, never> | Rpc.Rpc<"findNext", Schema.Struct<{
        forward: Schema.Boolean;
    }>, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"flash", Schema.Struct<{
        flash: Schema.Boolean;
    }>, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"focus", Schema.Void, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"forward", Schema.Void, Schema.Union<readonly [Schema.Struct<{
        readonly status: Schema.Literal<"ready">;
        readonly url: Schema.String;
        readonly processId: Schema.Finite;
        readonly httpStatus: Schema.Finite;
    }>, Schema.Struct<{
        readonly status: Schema.Literal<"failed">;
        readonly url: Schema.String;
        readonly code: Schema.Finite;
        readonly description: Schema.String;
    }>]>, typeof SewedError, never, never> | Rpc.Rpc<"hide", Schema.Void, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"history", Schema.Void, RpcSchema.Stream<Schema.Struct<{
        readonly index: Schema.Int;
        readonly entries: Schema.$Array<Schema.Struct<{
            readonly url: Schema.String;
            readonly title: Schema.String;
        }>>;
        readonly canGoBack: Schema.Boolean;
        readonly canGoForward: Schema.Boolean;
    }>, typeof SewedError>, Schema.Never, never, never> | Rpc.Rpc<"maximize", Schema.Void, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"minimize", Schema.Void, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"restore", Schema.Void, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"setAlwaysOnTop", Schema.Struct<{
        alwaysOnTop: Schema.Boolean;
        level: Schema.optionalKey<Schema.Literals<readonly ["normal", "floating", "torn-off-menu", "modal-panel", "main-menu", "status", "pop-up-menu", "screen-saver"]>>;
    }>, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"setAudioMuted", Schema.Struct<{
        muted: Schema.Boolean;
    }>, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"setBounds", Schema.Struct<{
        readonly x: Schema.optionalKey<Schema.Finite>;
        readonly y: Schema.optionalKey<Schema.Finite>;
        readonly width: Schema.optionalKey<Schema.Finite>;
        readonly height: Schema.optionalKey<Schema.Finite>;
    }>, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"setFullScreen", Schema.Struct<{
        fullScreen: Schema.Boolean;
    }>, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"setOpacity", Schema.Struct<{
        opacity: Schema.Finite;
    }>, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"setProgress", Schema.Struct<{
        progress: Schema.Finite;
        mode: Schema.optionalKey<Schema.Literals<readonly ["none", "normal", "indeterminate", "error", "paused"]>>;
    }>, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"setSimpleFullScreen", Schema.Struct<{
        simpleFullScreen: Schema.Boolean;
    }>, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"setTitle", Schema.Struct<{
        title: Schema.String;
    }>, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"setZoom", Schema.Struct<{
        factor: Schema.Finite;
    }>, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"show", Schema.Void, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"showInactive", Schema.Void, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"state", Schema.Void, RpcSchema.Stream<Schema.Struct<{
        readonly bounds: Schema.Struct<{
            readonly x: Schema.Finite;
            readonly y: Schema.Finite;
            readonly width: Schema.Finite;
            readonly height: Schema.Finite;
        }>;
        readonly normalBounds: Schema.Struct<{
            readonly x: Schema.Finite;
            readonly y: Schema.Finite;
            readonly width: Schema.Finite;
            readonly height: Schema.Finite;
        }>;
        readonly contentBounds: Schema.Struct<{
            readonly x: Schema.Finite;
            readonly y: Schema.Finite;
            readonly width: Schema.Finite;
            readonly height: Schema.Finite;
        }>;
        readonly visible: Schema.Boolean;
        readonly focused: Schema.Boolean;
        readonly minimized: Schema.Boolean;
        readonly maximized: Schema.Boolean;
        readonly fullScreen: Schema.Boolean;
        readonly simpleFullScreen: Schema.Boolean;
        readonly title: Schema.String;
        readonly alwaysOnTop: Schema.Boolean;
        readonly opacity: Schema.Finite;
        readonly resizable: Schema.Boolean;
        readonly movable: Schema.Boolean;
        readonly minimizable: Schema.Boolean;
        readonly maximizable: Schema.Boolean;
        readonly closable: Schema.Boolean;
        readonly fullScreenable: Schema.Boolean;
        readonly menuBarVisible: Schema.Boolean;
        readonly kiosk: Schema.Boolean;
    }>, typeof SewedError>, Schema.Never, never, never> | Rpc.Rpc<"stopFind", Schema.Struct<{
        action: Schema.Literals<readonly ["clearSelection", "keepSelection", "activateSelection"]>;
    }>, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"zoom", Schema.Void, RpcSchema.Stream<Schema.Struct<{
        readonly factor: Schema.Finite;
    }>, typeof SewedError>, Schema.Never, never, never>>;
    native: typeof windowControlsCoreNative;
};
```

### `WindowHandle`

Portable window handle. Structurally satisfies `WindowControls.Core<MainContext>` so
`WindowControls.native(window)` works identically across hosts without per-call indirection.

```ts
interface WindowHandle extends WindowControlsCore<MainContext> {
  readonly id: string;
  readonly destroy: Effect.Effect<void, SewedError, MainContext>;
  readonly center: Effect.Effect<void, SewedError, MainContext>;
  readonly setBackgroundColor: (color: string) => Effect.Effect<void, SewedError, MainContext>;
  readonly setTitleBarOverlay: (
    overlay: TitleBarOverlayOptions,
  ) => Effect.Effect<void, SewedError, MainContext>;
  readonly setMenuBarVisibility: (visible: boolean) => Effect.Effect<void, SewedError, MainContext>;
  readonly closed: Effect.Effect<boolean, never, MainContext>;
  readonly awaitClosed: Effect.Effect<void, never, MainContext>;
  readonly decide: <Event, Answer, Timing extends "sync" | "async", R = never>(
    decidable: Decidable<Event, Answer, Timing, Composition, "window">,
    decider: DeciderFor<NoInfer<Event>, NoInfer<Answer>, NoInfer<Timing>, R>,
  ) => Effect.Effect<void, SewedError, MainContext | Scope.Scope | R>;
  readonly webContents: WebContentsHandle;
  readonly dialog: DialogOperations;
  readonly menu: ContextMenuOperations;
}
```

### `WindowOptions`

Portable window creation options accepted by every `DesktopHost`.

```ts
interface WindowOptions {
  readonly title?: string;
  readonly x?: number;
  readonly y?: number;
  readonly width?: number;
  readonly height?: number;
  readonly minWidth?: number;
  readonly minHeight?: number;
  readonly show?: boolean;
  readonly resizable?: boolean;
  readonly movable?: boolean;
  readonly minimizable?: boolean;
  readonly maximizable?: boolean;
  readonly closable?: boolean;
  readonly fullScreenable?: boolean;
  readonly alwaysOnTop?: boolean;
  readonly fullScreen?: boolean;
  readonly transparent?: boolean;
  readonly frame?: boolean;
  readonly backgroundColor?: string;
  readonly autoHideMenuBar?: boolean;
  readonly titleBarStyle?: "default" | "hidden" | "hiddenInset";
  readonly titleBarOverlay?: boolean | TitleBarOverlayOptions;
  readonly trafficLightPosition?: {
    readonly x: number;
    readonly y: number;
  };
  readonly session?: SessionHandle;
}
```

### `Wire`

```ts
type Wire = string | Uint8Array;
```

### `Worker`

Call `Worker.spawn` in main. The worker file must default-export the definition for the same protocol. Pass the resulting owner to `Binding.to` for each window that needs the worker.

Inside your main program, resolve the asset before creating the entry.

```ts
const url = yield * App.asset("worker/clock");
const clock = yield * Worker.spawn(Worker.entry(url, ClockProtocol));
```

#### `Worker.Definition`

```ts
interface Definition<Rpcs extends Rpc.Any, Keys extends string = never> {
  readonly protocol: RpcGroup.RpcGroup<Rpcs>;
  readonly [definitionType]: {
    readonly rpcs: (rpc: Rpcs) => Rpcs;
    readonly keys: Keys;
  };
}
```

#### `Worker.entry`

Types the entry from the worker module without importing it into main.

```ts
function entry<Rpcs extends Rpc.Any>(
  url: URL,
  protocol: RpcGroup.RpcGroup<Rpcs>,
): Entry<Rpcs, never>;
function entry<Rpcs extends Rpc.Any, Keys extends string>(
  url: URL,
  protocol: RpcGroup.RpcGroup<Rpcs>,
  options: {
    readonly bindings: ReadonlyArray<Declaration<Keys>>;
  },
): Entry<Rpcs, Keys>;
function entry<
  Module extends {
    readonly default: unknown;
  },
>(
  url: URL,
  protocol: RpcGroup.RpcGroup<DefinitionRpcs<Module["default"]>>,
): Entry<DefinitionRpcs<Module["default"]>, DefinitionKeys<Module["default"]>>;
```

#### `Worker.Entry`

The entry's declared dependency keys. Defaults to `never` (no dependencies), so `Worker.spawn`
checks bindings at compile time by default.

```ts
interface Entry<Rpcs extends Rpc.Any, Keys extends string = never> {
  readonly url: URL;
  readonly protocol: RpcGroup.RpcGroup<Rpcs>;
  readonly bindings: ReadonlyArray<Declaration<Keys>>;
}
```

#### `Worker.Handle`

```ts
interface Handle<Rpcs extends Rpc.Any> extends Owner<Rpcs> {
  readonly shutdown: Effect.Effect<void, SewedError, MainContext>;
  readonly terminate: Effect.Effect<void, SewedError, MainContext>;
  readonly awaitExit: Effect.Effect<number, never, MainContext>;
}
```

#### `Worker.spawn`

```ts
const spawn: <Rpcs extends Rpc.Any, Keys extends string, const B extends ReadonlyArray<Bound<Keys>> = []>(entry: Entry<Rpcs, Keys> & Complete<Keys, B>, options?: {
    readonly bindings: B;
}) => Effect.Effect<Handle<Rpcs>, SewedError, MainContext | Scope.Scope>;
```

## `@sewed/core/main`

### `App`

#### `App.accessibility`

Chromium's accessibility tree, which assistive technology turns on by itself.

```ts
const accessibility: {
    enabled: Effect.Effect<boolean, SewedError, MainContext>;
    setEnabled: (enabled: boolean) => Effect.Effect<void, SewedError, MainContext>;
    /** Which parts of the accessibility tree are built, such as `nativeAPIs` and `webContents`. */
    features: Effect.Effect<readonly string[], SewedError, MainContext>;
    setFeatures: (features: ReadonlyArray<string>) => Effect.Effect<void, SewedError, MainContext>;
    changes: Stream.Stream<boolean, SewedError, MainContext>;
};
```

#### `App.Activation`

```ts
interface Activation {
  readonly hasVisibleWindows: boolean;
}
```

#### `App.activations`

```ts
const activations: Stream.Stream<Activation, SewedError, MainContext>;
```

#### `App.active`

Whether the application is the active one, on macOS.

```ts
const active: Effect.Effect<boolean, SewedError, MainContext>;
```

#### `App.activeChanges`

Emits `true` when the application becomes the active one and `false` when it stops, on macOS.

```ts
const activeChanges: Stream.Stream<boolean, SewedError, MainContext>;
```

#### `App.activity`

Handoff, on macOS: what the user is doing here, offered to their other devices.

```ts
const activity: {
    current: Effect.Effect<string, SewedError, MainContext>;
    set: (value: Activity) => Effect.Effect<void, SewedError, MainContext>;
    /** Replaces the current activity's state when its type matches. */
    update: (value: Activity) => Effect.Effect<void, SewedError, MainContext>;
    invalidate: Effect.Effect<void, SewedError, MainContext>;
    /** Stops offering the current activity without ending it. */
    resign: Effect.Effect<void, SewedError, MainContext>;
    /**
     * Activities arriving from another device and the state of this one's. Observing claims each
     * `continue` and `update-state`: their defaults are prevented, which tells macOS the application
     * handles them.
     */
    events: Stream.Stream<{
        readonly kind: "will-continue";
        readonly type: string;
    } | {
        readonly kind: "continue-error";
        readonly type: string;
        readonly error: string;
    } | {
        readonly kind: "continue" | "update-state" | "was-continued";
        readonly type: string;
        readonly userInfo: Schema.Json;
        readonly webpageUrl?: string;
    }, SewedError, MainContext>;
};
```

#### `App.allWebContents`

```ts
const allWebContents: Effect.Effect<ReadonlyArray<WebContentsEntry>, SewedError, MainContext>;
```

#### `App.applicationInfoForProtocol`

The application that opens a URL's scheme, with its path and icon; fails `Native` when none is
registered or the platform cannot say.

```ts
const applicationInfoForProtocol: (url: string) => Effect.Effect<ProtocolApplication, SewedError, MainContext>;
```

#### `App.applicationNameForProtocol`

The name of the application that opens a URL's scheme, or an empty string when none is
registered or the platform cannot say.

```ts
const applicationNameForProtocol: (url: string) => Effect.Effect<string, SewedError, MainContext>;
```

#### `App.applicationsFolder`

The macOS Applications folder.

```ts
const applicationsFolder: {
    contains: Effect.Effect<boolean, SewedError, MainContext>;
    /**
     * Moves the application there and relaunches it; answers `false` when the user declined. When
     * an application of the same name is already there, `replace` replaces it and `keep`, the
     * default, leaves both alone.
     */
    move: (conflict?: "keep" | "replace") => Effect.Effect<boolean, SewedError, MainContext>;
};
```

#### `App.appPath`

The application's own path, as Electron reports it before readiness, for an entry's first pass.

```ts
const appPath: () => string;
```

#### `App.badge`

```ts
const badge: Effect.Effect<number, SewedError, MainContext>;
```

#### `App.childProcesses`

```ts
const childProcesses: Stream.Stream<ChildProcessGone, SewedError, MainContext>;
```

#### `App.claimInstance`

Claims the single instance for the caller's scope, when the program chooses — after any
launcher or handoff checks it wants to run first. A second process's claim fails
{@link SecondaryInstance} once Electron has forwarded its arguments to this one, and that
process's program decides how to exit. Later launches arrive on the instance's `launches`; the
lock is released when the scope closes. One claim may be held at a time; a second fails `Limit`.

```ts
const claimInstance: (options?: InstanceOptions) => Effect.Effect<InstanceInstance, SewedError | InstanceSecondaryInstance, MainContext | Scope.Scope>;
```

#### `App.ClaimOptions`

```ts
interface Options {
  /** A JSON object forwarded to the primary process when this one turns out to be secondary. */
  readonly data?: Schema.JsonObject;
}
export type { Options as ClaimOptions };
```

#### `App.configureHostResolver`

Changes how the process resolves host names, for every session.

```ts
const configureHostResolver: (options: HostResolver) => Effect.Effect<void, SewedError, MainContext>;
```

#### `App.configureWebAuthn`

Lets the macOS Touch ID authenticator answer WebAuthn requests, storing credentials in a
keychain access group the application is entitled to.

```ts
const configureWebAuthn: (keychainAccessGroup: string) => Effect.Effect<void, SewedError, MainContext>;
```

#### `App.decide`

Installs a decider for one of `Decidables.App`'s decidables against the running application's own
registry, for the caller's scope. This is {@link Decision.Owner}'s method: any number of deciders
may be installed, and the decidable's own composition (declared in `Decidables.ts`) decides among
them. Without a running application owner, this fails `Closed` rather than installing a decider
nothing will ever consult.

```ts
const decide: <Event, Answer, Timing extends "sync" | "async", R = never>(decidable: Decidable<Event, Answer, Timing, Composition, "app">, decider: DeciderFor<NoInfer<Event>, NoInfer<Answer>, NoInfer<Timing>, R>) => Effect.Effect<void, SewedError, MainContext | Scope.Scope | R>;
```

#### `App.declare`

Declares facts about the application that must precede readiness, such as the Windows user model id.

```ts
const declare: (options: Identity) => Declaration;
```

#### `App.declareWillFinishLaunching`

Declares a step to run when the application has finished its basic startup, before readiness.
Readiness is where a program normally starts; this is for the little that must happen sooner.

```ts
const declareWillFinishLaunching: (run: () => void) => Declaration;
```

#### `App.defaultPath`

The path Electron uses for `name` with nothing declared — read before readiness, as an input to a
declaration. A pre-readiness `Paths.declare` of `userData` moves `sessionData`, `logs` and
`crashDumps` with it, so once a declaration has applied this reader reflects it; inside the
program, {@link path} is the reader. An invalid name throws `Protocol`; a name Electron cannot
answer on this platform (`recent` outside Windows) throws `Native`.

```ts
const defaultPath: (name: PathName) => string;
```

#### `App.dock`

macOS dock operations; every operation fails with Native elsewhere.

```ts
const dock: {
    /** Bounces the Downloads stack for a file that finished downloading, by absolute path. */
    downloadFinished: (path: string) => Effect.Effect<void, SewedError, MainContext>;
    badge: Effect.Effect<string, SewedError, MainContext>;
    setBadge: (text: string) => Effect.Effect<void, SewedError, MainContext>;
    /** A path, encoded bytes, or multi-resolution `Image.Source`; `Native` where there is no dock. */
    setIcon: (image: ImageSource) => Effect.Effect<void, SewedError, MainContext>;
    bounce: (kind?: DockBounce) => Effect.Effect<number, SewedError, MainContext>;
    cancelBounce: (id: number) => Effect.Effect<void, SewedError, MainContext>;
    hide: Effect.Effect<void, SewedError, MainContext>;
    show: Effect.Effect<void, SewedError, MainContext>;
    visible: Effect.Effect<boolean, SewedError, MainContext>;
    /**
     * Installs the dock menu for the caller's scope: the owned menu `App.menu` is, with its
     * selections, item reads and updates. One at a time; `Native` where there is no dock.
     */
    menu: (options: DockOptions) => Effect.Effect<Handle<DockOptions>, SewedError, MainContext | Scope.Scope>;
};
```

#### `App.emojiPanelSupported`

Whether the platform has an emoji panel to show.

```ts
const emojiPanelSupported: Effect.Effect<boolean, SewedError, MainContext>;
```

#### `App.exit`

Ends the application with exactly this exit code, once the application scope has closed and
its finalizers have run. It does not consult `Decidables.App.Quit`: Electron's own `app.exit`
fires no quit event, and a launcher that must answer a code cannot be vetoed by a feature.
Use {@link quit} for a quit a feature may refuse. `code` is an integer from 0 to 255. The first
request wins: once an exit or an accepted quit is already in progress, a further call fails
`Closed` and the code already requested stands — so call it from the program, not from a
finalizer, which runs only once a shutdown has begun.

```ts
const exit: (code: number) => Effect.Effect<never, SewedError, MainContext>;
```

#### `App.fileIcon`

The icon the operating system shows for a file, as PNG bytes; the path must be absolute.

```ts
const fileIcon: (path: string, size?: FileIconSize) => Effect.Effect<Uint8Array, SewedError, MainContext>;
```

#### `App.focusedWebContents`

```ts
const focusedWebContents: Effect.Effect<WebContentsEntry | null, SewedError, MainContext>;
```

#### `App.focusedWindow`

```ts
const focusedWindow: Effect.Effect<WindowEntry | null, SewedError, MainContext>;
```

#### `App.gpu`

```ts
const gpu: (kind?: GpuInfoKind) => Effect.Effect<Schema.Json, SewedError, MainContext>;
```

#### `App.gpuFeatures`

```ts
const gpuFeatures: Effect.Effect<Record<string, string>, SewedError, MainContext>;
```

#### `App.gpuInfoUpdates`

Emits each time the GPU information changes; read it with {@link gpu}.

```ts
const gpuInfoUpdates: Stream.Stream<void, SewedError, MainContext>;
```

#### `App.hasSingleInstanceLock`

Whether this instance holds the single-instance lock.

```ts
const hasSingleInstanceLock: Effect.Effect<boolean, SewedError, MainContext>;
```

#### `App.hidden`

Whether the application is hidden, on macOS.

```ts
const hidden: Effect.Effect<boolean, SewedError, MainContext>;
```

#### `App.importCertificate`

Imports a PKCS#12 file, by absolute path, into the platform certificate store, on Linux.

```ts
const importCertificate: (options: CertificateImport) => Effect.Effect<void, SewedError, MainContext>;
```

#### `App.info`

```ts
const info: Effect.Effect<Info, SewedError, MainContext>;
```

#### `App.Instance`

The claimed single instance: the launches of later processes, for as long as the claim's scope lives.

```ts
interface Instance {
  readonly launches: Stream.Stream<SecondInstance, SewedError>;
}
```

#### `App.isDefaultProtocolClient`

```ts
const isDefaultProtocolClient: (client: ProtocolClient) => Effect.Effect<boolean, SewedError, MainContext>;
```

#### `App.launches`

```ts
const launches: Stream.Stream<Request, SewedError, MainContext>;
```

#### `App.loginItems`

```ts
const loginItems: Effect.Effect<LoginItems, SewedError, MainContext>;
```

#### `App.menu`

Installs the application menu for the caller's scope and returns its handle: `replace` swaps
the menu, `selections` streams custom selections. One menu at a time; a second fails `Limit`.
Release stops the menu's callbacks without restoring or clearing the native menu.

One owner is the model, not a stopgap: the native menu is a single tree, so one place in the
program builds it. A feature that adds items hands its part to that place as data, and changes
its own items afterwards with `update`.

```ts
const menu: (options: ApplicationOptions) => Effect.Effect<Menu, SewedError, MainContext | Scope.Scope>;
```

#### `App.Menu`

```ts
type Menu = Handle;
```

#### `App.metrics`

Memory and processor use of every process the application runs. Processor percentages measure
the time since the previous read, so the first read of a process answers zero.

```ts
const metrics: Effect.Effect<ReadonlyArray<ProcessMetric>, SewedError, MainContext>;
```

#### `App.newWindowForTab`

Emits when the user asks for a new tab with no window to take it, on macOS.

```ts
const newWindowForTab: Stream.Stream<void, SewedError, MainContext>;
```

#### `App.path`

```ts
const path: (name: PathName) => Effect.Effect<string, SewedError, MainContext>;
```

#### `App.preferredSystemLanguages`

The OS's own preferred languages, in the order it reports them — read directly, with no Effect,
because this is meant to run as an input to a declaration thunk, before any Effect runs and
before Electron is ready. `getPreferredSystemLanguages` is safe pre-readiness; `getSystemLocale`
throws there and `getLocale` answers `""`. The values are the OS's own and unmapped — a POSIX
`C` locale answers `["c"]` — turning one into a `--lang` value is the application's decision.

```ts
const preferredSystemLanguages: () => ReadonlyArray<string>;
```

#### `App.quit`

```ts
const quit: Effect.Effect<void, SewedError, MainContext>;
```

#### `App.recentDocuments`

Recently opened documents, in the macOS Dock menu and the Windows jump list.

```ts
const recentDocuments: {
    add: (path: string) => Effect.Effect<void, SewedError, MainContext>;
    clear: Effect.Effect<void, SewedError, MainContext>;
    list: Effect.Effect<readonly string[], SewedError, MainContext>;
};
```

#### `App.relaunch`

Arranges for a new instance to start when this one exits. It does not end this instance:
follow it with {@link quit} or {@link exit}. Called more than once, every call starts an
instance.

```ts
const relaunch: (options?: Relaunch) => Effect.Effect<void, SewedError, MainContext>;
```

#### `App.removeDefaultProtocolClient`

```ts
const removeDefaultProtocolClient: (client: ProtocolClient) => Effect.Effect<boolean, SewedError, MainContext>;
```

#### `App.run`

Runs the application: installs the launch and quit listeners, applies every declaration in
order — failing `Startup` on the first that cannot apply — waits for Electron readiness, and
runs `program` under `MainContext` in the application scope until quit. The returned fiber
succeeds with the exit code passed to {@link exit}, or `undefined` on a normal {@link quit}.
A declaration is applied synchronously and before readiness; asynchronous work belongs in
`program`. A non-empty declaration list fails `Startup` immediately, applying nothing, if
Electron is already ready — call `App.run` in the entry module's first synchronous pass, or
after a top-level await in an ES-module entry.

```ts
const run: <E>(declarations: ReadonlyArray<Entry>, program: Effect.Effect<unknown, E, MainContext | DesktopHost | ElectronContext | Scope.Scope>, options?: RunOptions) => Fiber.Fiber<number | undefined, E | SewedError>;
```

#### `App.runningUnderArm64Translation`

Whether an x64 build is running translated on ARM64, under Rosetta or Windows on ARM.

```ts
const runningUnderArm64Translation: Effect.Effect<boolean, SewedError, MainContext>;
```

#### `App.RunOptions`

```ts
interface RunOptions {
  /** Explicit renderer URLs keyed by surface name. */
  readonly renderers?: Readonly<Record<string, URL | string>>;
  /** Base directory for worker and utility assets. */
  readonly assetsDir?: string;
}
```

#### `App.SecondaryInstance`

Another process already holds the single-instance lock. Electron forwarded this process's
arguments, working directory and claim data to it inside the lock request, so nothing is lost;
what remains is for the program to decide how this process exits.

```ts
class SecondaryInstance extends SecondaryInstance_base {
  get message(): string;
}
```

#### `App.secureKeyboardEntry`

```ts
const secureKeyboardEntry: Effect.Effect<boolean, SewedError, MainContext>;
```

#### `App.securityScopedResource`

Opens a file outside the sandbox through a security-scoped bookmark a dialog returned, for the
scope's lifetime, in a Mac App Store build.

```ts
const securityScopedResource: (bookmark: string) => Effect.Effect<void, SewedError, MainContext | Scope.Scope>;
```

#### `App.sendActionToFirstResponder`

Sends an Objective-C action, such as `selectAll:`, to whatever has keyboard focus in the macOS
application, as a menu item with that action would.

```ts
const sendActionToFirstResponder: (action: string) => Effect.Effect<void, SewedError, MainContext>;
```

#### `App.sessionsCreated`

Every session Electron creates.

```ts
const sessionsCreated: Stream.Stream<SessionCreated, SewedError, MainContext>;
```

#### `App.setAboutPanel`

```ts
const setAboutPanel: (options: AboutPanel) => Effect.Effect<void, SewedError, MainContext>;
```

#### `App.setActivationPolicy`

Whether the application shows in the Dock (`regular`), only as windows, or not at all.

```ts
const setActivationPolicy: (policy: ActivationPolicy) => Effect.Effect<void, SewedError, MainContext>;
```

#### `App.setBadge`

Sets the dock or taskbar badge count; zero clears it. Fails with Native where unsupported.

```ts
const setBadge: (count: number) => Effect.Effect<void, SewedError, MainContext>;
```

#### `App.setDefaultProtocolClient`

```ts
const setDefaultProtocolClient: (client: ProtocolClient) => Effect.Effect<boolean, SewedError, MainContext>;
```

#### `App.setLoginItems`

```ts
const setLoginItems: (settings: LoginItemSettings) => Effect.Effect<void, SewedError, MainContext>;
```

#### `App.setPath`

```ts
const setPath: (name: PathName, directory: string) => Effect.Effect<void, SewedError, MainContext>;
```

#### `App.setSecureKeyboardEntry`

```ts
const setSecureKeyboardEntry: (enabled: boolean) => Effect.Effect<void, SewedError, MainContext>;
```

#### `App.setToastActivatorClsid`

```ts
const setToastActivatorClsid: (id: string) => Effect.Effect<void, SewedError, MainContext>;
```

#### `App.setUserAgentFallback`

```ts
const setUserAgentFallback: (userAgent: string) => Effect.Effect<void, SewedError, MainContext>;
```

#### `App.showAboutPanel`

```ts
const showAboutPanel: Effect.Effect<void, SewedError, MainContext>;
```

#### `App.showCertificateTrustDialog`

Shows the system's dialog for trusting or importing a certificate, on macOS and Windows, for a
certificate the application was recently asked about (by a certificate or client certificate
decider), named by its fingerprint. It resolves when the dialog closes; whether the user
trusted it is theirs to know. An unknown fingerprint fails `Protocol`.

```ts
const showCertificateTrustDialog: (fingerprint: string, message: string) => Effect.Effect<void, SewedError, MainContext>;
```

#### `App.showEmojiPanel`

```ts
const showEmojiPanel: Effect.Effect<void, SewedError, MainContext>;
```

#### `App.showErrorBox`

Shows a fatal error with no window: a title and a message, for an entry that cannot yet build one
— before `App.run`, or when a window has nothing to attach it to. Probed on Linux:
before readiness the call prints `title` and `content` to stderr and returns at once, whether or
not a display is present, because GTK is not yet up; after readiness with a display it shows a
blocking native modal. Electron documents a native box before readiness on Windows and macOS too
(not probed here). A window with something to attach a message to uses `window.dialog.message`
instead — this is for the case where nothing can. `title` and `content` must both be non-empty
strings; either empty throws `Protocol`.

```ts
const showErrorBox: (options: ErrorBox) => void;
```

#### `App.taskbar`

Windows taskbar operations; every operation fails with Native elsewhere.

```ts
const taskbar: {
    /** What the user removed from the jump list, and its minimum size. */
    jumpListSettings: Effect.Effect<{
        readonly minItems: number;
        readonly removedItems: readonly {
            readonly type?: "file" | "separator" | "task";
            readonly path?: string;
            readonly program?: string;
            readonly args?: string;
            readonly title?: string;
            readonly description?: string;
            readonly iconPath?: string;
            readonly iconIndex?: number;
            readonly workingDirectory?: string;
        }[];
    }, SewedError, MainContext>;
    setUserTasks: (tasks: ReadonlyArray<Task>) => Effect.Effect<void, SewedError, MainContext>;
    setJumpList: (categories: ReadonlyArray<JumpListCategory> | null) => Effect.Effect<void, SewedError, MainContext>;
};
```

#### `App.terminate`

Ends the process now with exactly this code, running nothing: no finalizer, no listener, no quit
decider, and nothing after the call. It is for a harness whose program may hang — a timeout that
must answer the shell even when the program's finalizers would never finish. Everything else
uses {@link exit}, which closes the application scope first. `code` is an integer from 0 to 255;
an invalid one throws `Protocol` before anything ends.

```ts
const terminate: (code: number) => never;
```

#### `App.toastActivatorClsid`

The CLSID Windows activates for the application's toast notifications.

```ts
const toastActivatorClsid: Effect.Effect<string, SewedError, MainContext>;
```

#### `App.userAgentFallback`

The user agent sessions use when they set none of their own.

```ts
const userAgentFallback: Effect.Effect<string, SewedError, MainContext>;
```

#### `App.webContents`

The live web contents owned by the window, view or webview with this Sewed id, or `null`. An id
comes from `allWebContents`, `focusedWebContents`, a `hostId` or an `opener`. What comes back has
what every owned web contents has; the owner's own handle carries the rest.

```ts
const contents: (id: string) => Effect.Effect<Core | null, SewedError, MainContext>;
export { contents as webContents };
```

#### `App.webContentsCreated`

```ts
const webContentsCreated: Stream.Stream<WebContentsCreated, SewedError, MainContext>;
```

#### `App.webContentsOf`

The live web contents a frame or a DevTools target belongs to, as the handle its owner holds,
or `null` when nothing has such a part or the web contents it belongs to is not a Sewed one.

```ts
const contentsOf: (part: ContentsPart) => Effect.Effect<Core | null, SewedError, MainContext>;
export { contentsOf as webContentsOf };
```

#### `App.willQuit`

Emits once every window has closed and the process is about to quit, after the quit decision.
It is an observation: the application scope's finalizers are where shutdown work belongs.

```ts
const willQuit: Stream.Stream<void, SewedError, MainContext>;
```

#### `App.window`

The open window with this Sewed id, as the handle its owner holds, or `null`. An id comes from
`windows`, `focusedWindow`, a `parentId` or a `childIds`. A browser window's handle has
`webContents` and a base window's does not, which is how a caller tells them apart. The window
still belongs to the scope that made it; a lookup grants no second ownership and keeps nothing
alive.

```ts
const window: (id: string) => Effect.Effect<BrowserWindowHandle | BaseWindowHandle | null, SewedError, MainContext>;
```

#### `App.windowFocus`

Focus entering or leaving windows; Sewed windows are named by their id, others are null.

```ts
const windowFocus: Stream.Stream<WindowFocus, SewedError, MainContext>;
```

#### `App.windows`

What the process has open, as plain data. Electron's lookups hand out the native objects;
these name each one instead, by the Sewed id of the handle that owns it, so a program can find
its own windows and notice what it did not create without receiving a resource nobody owns.

```ts
const windows: Effect.Effect<ReadonlyArray<WindowEntry>, SewedError, MainContext>;
```

#### `App.windowsCreated`

Every window the process creates, a Sewed one or not.

```ts
const windowsCreated: Stream.Stream<WindowEntry, SewedError, MainContext>;
```

### `BaseWindow`

#### `BaseWindow.AttachOptions`

```ts
type AttachOptions = WindowAttachOptions;
```

#### `BaseWindow.clearPersistedState`

Forgets the bounds and display mode persisted for the window of this `name`, so its next
creation starts from its options. Works for a browser window's name too.

```ts
const clearPersistedState: (name: string) => Effect.Effect<void, SewedError, MainContext>;
```

#### `BaseWindow.Handle`

Handle for an acquired native `BaseWindow`.

```ts
interface Handle extends HandleShape {
  /** The identifier used by App.window. */
  id: HandleShape["id"];
}
```

#### `BaseWindow.make`

```ts
const make: (options?: Options) => Effect.Effect<Handle, SewedError, MainContext | Scope.Scope>;
```

#### `BaseWindow.Options`

```ts
interface Options extends WindowOptions {
  /** Another Sewed window; with `modal: true` this window blocks it. */
  readonly parent?: Parent;
}
```

### `BrowserWindow`

Import this module in Electron main when you need Electron-specific window options. For a window that can run under either host, import `BrowserWindow` from `@sewed/core/desktop`.

#### `BrowserWindow.AttachOptions`

```ts
type AttachOptions = WindowAttachOptions;
```

#### `BrowserWindow.Handle`

Handle for an acquired native `BrowserWindow`.

```ts
interface Handle<A extends Declaration = Record<never, never>> extends HandleShape<A> {
  /** The identifier used by App.window. */
  id: HandleShape<A>["id"];
}
```

#### `BrowserWindow.make`

```ts
const make: <const A extends Declaration = Record<never, never>>(options?: Options<A>) => Effect.Effect<Handle<A>, SewedError, MainContext | Scope.Scope>;
```

#### `BrowserWindow.Options`

```ts
interface Options<A extends Declaration = Record<never, never>> extends WindowOptions {
  readonly session?: SessionHandle;
  /** Whether Chromium throttles timers and animations while the window is hidden or occluded. */
  readonly backgroundThrottling?: boolean;
  /**
   * Renders the page offscreen: nothing is drawn in a window, and `webContents.frames` delivers
   * each frame instead.
   */
  readonly offscreen?: boolean;
  /**
   * Lets the page use `<webview>`. Each attachment is still denied unless a
   * `Decidables.WebContents.WebviewAttach` decider allows it.
   */
  readonly webviewTag?: boolean;
  /** Another Sewed window; with `modal: true` this window blocks it. */
  readonly parent?: Parent;
  /**
   * Automation for development tooling, declared by the composition that creates the window.
   * Undeclared members do not exist on the handle, so a composition that omits it has none.
   */
  readonly automation?: A;
}
```

#### `BrowserWindow.Popup`

A window a page opened with `window.open`, as the owned handle `webContents.popups` delivers.

```ts
type Popup = ContentsPopupsHandle;
```

#### `BrowserWindow.Webview`

A `<webview>` a window's page attached, as the owned handle `webContents.webviews` delivers.

```ts
type Webview = ContentsWebviewsHandle;
```

### `Capability`

#### `Capability.Capability`

```ts
interface Capability<Rpcs extends Rpc.Any, Key extends string = string> extends Context.Service<
  Capability<Rpcs, Key>,
  Operations<Rpcs>
> {
  readonly key: Key;
  readonly protocol: RpcGroup.RpcGroup<Rpcs>;
  readonly slot: Slot<Rpcs, Key>;
}
```

#### `Capability.client`

```ts
const client: <Rpcs extends Rpc.Any, Key extends string>(capability: Capability<Rpcs, Key>, options?: {
    readonly connection?: Connection;
}) => Layer.Layer<Capability<Rpcs, Key>, never, ClientContext>;
```

#### `Capability.Client`

A capability's operations: what `yield* capability` answers, named so a helper can take it as a
parameter instead of writing out `Operations<Rpcs>` by hand.

```ts
type Client<C extends HasProtocol> = Operations<RpcsOf<C>>;
```

#### `Capability.declaration`

The slot a served capability's owner binds to, for a renderer entry's `bindings` list.
`Binding.to(capability.slot, owner)` pairs it with the owner `serve` returns.

```ts
const declaration: <Rpcs extends Rpc.Any, Key extends string>(capability: Capability<Rpcs, Key>) => Declaration<Key>;
```

#### `Capability.define`

```ts
const define: <const Name extends string, Rpcs extends Rpc.Any>(name: Name, protocol: RpcGroup.RpcGroup<Rpcs>) => Capability<Rpcs, `sewed/binding/${Name}`>;
```

#### `Capability.fromHandlers`

```ts
const fromHandlers: <Rpcs extends Rpc.Any, Key extends string, E, R>(capability: Capability<Rpcs, Key>, handlers: HandlerLayer<Rpcs, E, R>) => Layer.Layer<Capability<Rpcs, Key>, E, R>;
```

#### `Capability.Handlers`

The handlers a host serves for a capability's protocol: a Layer of the protocol's handlers, or
a function of `implement` (the protocol's `toLayer`) returning one. This is what
{@link fromHandlers}, `Testing.client`, and `Testing.layer` all take, named so a function can
take a host as a parameter.

```ts
type Handlers<Rpcs extends Rpc.Any, E = never, R = never> = HandlerLayer<Rpcs, E, R>;
```

#### `Capability.Implementation`

A capability's handler record — one function per operation — sharing the requirement `R`.
Effect's own `RpcGroup.HandlersFrom` types every handler's requirement as `any`, because its
`Rpc.ToHandlerFn` defaults `R` to `any` when nothing supplies one; a record annotated with
`HandlersFrom` therefore makes `toLayer` infer `R = any`, and a host built over it collapses
`R | MainContext | Scope` to `any` — a requirement no caller can discharge, so `Effect.runPromise`
accepts it though nothing was actually provided. A record typed with `Implementation` keeps `R`,
so the host built from it carries a requirement a caller can still discharge, and `R` defaults to
`never` for a record whose handlers need nothing.

```ts
type Implementation<C extends HasProtocol, R = never> = {
  readonly [Current in RpcsOf<C> as Current["_tag"]]: Rpc.ToHandlerFn<Current, R>;
};
```

#### `Capability.Operations`

What a capability offers its caller: one method per RPC, carrying only the requirements that are
genuinely the caller's to provide — the protocol's own schema services. Acquiring the capability
is what proves the environment, so an operation needs no client context, no scope, and no
middleware service. Both layers satisfy this: the native one calls handlers directly, and the
client one captures its environment when it is built.

```ts
type Operations<Rpcs extends Rpc.Any> = {
  readonly [Current in Rpcs as Current["_tag"]]: (
    input: Rpc.PayloadConstructor<Current>,
  ) => Current extends Rpc.Rpc<
    infer _Tag,
    infer _Payload,
    infer Success,
    infer Error,
    infer _Middleware,
    infer _Requires
  >
    ? Success extends RpcSchema.Stream<infer A, infer E>
      ? Stream.Stream<
          A["Type"],
          E["Type"] | Error["Type"] | SewedError,
          Rpc.ServicesClient<Current>
        >
      : Effect.Effect<Success["Type"], Error["Type"] | SewedError, Rpc.ServicesClient<Current>>
    : never;
};
```

#### `Capability.pending`

A capability's operations over a `ClientContext` that may not exist yet (for example, a
framework runtime store). Every call resolves `options.context` first, provides it, and runs
in its own scope, returning one stable `Operations<Rpcs>` object across runtime transitions.

```ts
const pending: <Rpcs extends Rpc.Any, Key extends string>(capability: Capability<Rpcs, Key>, options: {
    readonly context: Effect.Effect<ClientContext["Service"], SewedError>;
    readonly connection?: Connection;
}) => Operations<Rpcs>;
```

#### `Capability.serve`

```ts
const serve: <Rpcs extends Rpc.Any, Key extends string>(capability: Capability<Rpcs, Key>) => Effect.Effect<Owner<Rpcs>, SewedError, Capability<Rpcs, Key> | MainContext | Scope.Scope>;
```

#### `Capability.withKey`

Derives a capability with a distinct binding key over an existing capability's protocol, so
one document can bind multiple owners of the same surface (such as two guest tabs or two
windows) while staying inside the `Capability` model.

```ts
const withKey: <const Name extends string, Rpcs extends Rpc.Any, Key extends string>(capability: Capability<Rpcs, Key>, name: Name) => Capability<Rpcs, `sewed/binding/${Name}`>;
```

### `Clipboard`

#### `Clipboard.capability`

The whole clipboard surface as one capability: `Clipboard.native` in `@sewed/core/main` carries the
format policy, `Capability.client` reaches it from a document, and `Testing.Clipboard.memory`
stands in for tests.

```ts
const capability: Capability.Capability<Rpc.Rpc<"clear", Schema.Void, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"formats", Schema.Void, Schema.$Array<Schema.Literals<readonly ["text", "html", "rtf", "image", "bookmark"]>>, typeof SewedError, never, never> | Rpc.Rpc<"read", Schema.Struct<{
    format: Schema.Literals<readonly ["text", "html", "rtf", "image", "bookmark"]>;
}>, Schema.NullOr<Schema.Union<readonly [Schema.Struct<{
    readonly kind: Schema.Literal<"text">;
    readonly text: Schema.String;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"html">;
    readonly html: Schema.String;
    readonly text: Schema.optionalKey<Schema.String>;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"rtf">;
    readonly rtf: Schema.String;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"image">;
    readonly png: Bytes;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"bookmark">;
    readonly title: Schema.String;
    readonly url: Schema.String;
}>]>>, typeof SewedError, never, never> | Rpc.Rpc<"write", Schema.Struct<{
    content: Schema.Union<readonly [Schema.Struct<{
        readonly kind: Schema.Literal<"text">;
        readonly text: Schema.String;
    }>, Schema.Struct<{
        readonly kind: Schema.Literal<"html">;
        readonly html: Schema.String;
        readonly text: Schema.optionalKey<Schema.String>;
    }>, Schema.Struct<{
        readonly kind: Schema.Literal<"rtf">;
        readonly rtf: Schema.String;
    }>, Schema.Struct<{
        readonly kind: Schema.Literal<"image">;
        readonly png: Bytes;
    }>, Schema.Struct<{
        readonly kind: Schema.Literal<"bookmark">;
        readonly title: Schema.String;
        readonly url: Schema.String;
    }>]>;
}>, Schema.Void, typeof SewedError, never, never>, "sewed/binding/clipboard">;
```

#### `Clipboard.clear`

Direct main-process clear of the system clipboard. Use {@link native} to enforce a {@link Policy}.

```ts
const clear: Effect.Effect<void, SewedError, MainContext>;
```

#### `Clipboard.Content`

```ts
const Content: Schema.Union<readonly [Schema.Struct<{
    readonly kind: Schema.Literal<"text">;
    readonly text: Schema.String;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"html">;
    readonly html: Schema.String;
    readonly text: Schema.optionalKey<Schema.String>;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"rtf">;
    readonly rtf: Schema.String;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"image">;
    readonly png: Bytes;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"bookmark">;
    readonly title: Schema.String;
    readonly url: Schema.String;
}>]>;
type Content = typeof Content.Type;
```

#### `Clipboard.Format`

```ts
const Format: Schema.Literals<readonly ["text", "html", "rtf", "image", "bookmark"]>;
type Format = typeof Format.Type;
```

#### `Clipboard.formats`

Direct main-process query of formats currently on the clipboard. Use {@link native} to enforce a {@link Policy}.

```ts
const formats: Effect.Effect<ReadonlyArray<ClipboardFormat>, SewedError, MainContext>;
```

#### `Clipboard.native`

The clipboard capability for main. The policy lives in this Layer, not in a separate host, so
`Capability.serve(Clipboard.capability)` gives a document exactly the rules a main-side call
obeys.

```ts
const native: (policy: ClipboardPolicy) => Layer.Layer<typeof clipboardCapability, SewedError, MainContext>;
```

#### `Clipboard.Policy`

Formats this capability may read and write; anything omitted is denied.

```ts
const Policy: Schema.Struct<{
    readonly read: Schema.$Array<Schema.Literals<readonly ["text", "html", "rtf", "image", "bookmark"]>>;
    readonly write: Schema.$Array<Schema.Literals<readonly ["text", "html", "rtf", "image", "bookmark"]>>;
}>;
type Policy = typeof Policy.Type;
```

#### `Clipboard.protocol`

```ts
const protocol: RpcGroup.RpcGroup<Rpc.Rpc<"clear", Schema.Void, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"formats", Schema.Void, Schema.$Array<Schema.Literals<readonly ["text", "html", "rtf", "image", "bookmark"]>>, typeof SewedError, never, never> | Rpc.Rpc<"read", Schema.Struct<{
    format: Schema.Literals<readonly ["text", "html", "rtf", "image", "bookmark"]>;
}>, Schema.NullOr<Schema.Union<readonly [Schema.Struct<{
    readonly kind: Schema.Literal<"text">;
    readonly text: Schema.String;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"html">;
    readonly html: Schema.String;
    readonly text: Schema.optionalKey<Schema.String>;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"rtf">;
    readonly rtf: Schema.String;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"image">;
    readonly png: Bytes;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"bookmark">;
    readonly title: Schema.String;
    readonly url: Schema.String;
}>]>>, typeof SewedError, never, never> | Rpc.Rpc<"write", Schema.Struct<{
    content: Schema.Union<readonly [Schema.Struct<{
        readonly kind: Schema.Literal<"text">;
        readonly text: Schema.String;
    }>, Schema.Struct<{
        readonly kind: Schema.Literal<"html">;
        readonly html: Schema.String;
        readonly text: Schema.optionalKey<Schema.String>;
    }>, Schema.Struct<{
        readonly kind: Schema.Literal<"rtf">;
        readonly rtf: Schema.String;
    }>, Schema.Struct<{
        readonly kind: Schema.Literal<"image">;
        readonly png: Bytes;
    }>, Schema.Struct<{
        readonly kind: Schema.Literal<"bookmark">;
        readonly title: Schema.String;
        readonly url: Schema.String;
    }>]>;
}>, Schema.Void, typeof SewedError, never, never>>;
```

#### `Clipboard.read`

Direct main-process read of one format, or `null` if absent. Use {@link native} to enforce a {@link Policy}.

```ts
const read: (format: ClipboardFormat) => Effect.Effect<ClipboardContent | null, SewedError, MainContext>;
```

#### `Clipboard.selection`

The primary selection on Linux: what was last selected, pasted with the middle button. It has
the system clipboard's operations and is main's alone, with no policy and no capability. Every
operation fails `Native` on other platforms.

```ts
const selection: Core<MainContext>;
```

#### `Clipboard.write`

Direct main-process write replacing the clipboard atomically. Use {@link native} to enforce a {@link Policy}.

```ts
const write: (content: ClipboardContent) => Effect.Effect<void, SewedError, MainContext>;
```

### `CommandLine`

#### `CommandLine.declare`

Declares one Chromium command-line switch, appended before readiness. One switch per declaration.

```ts
const declare: (flag: CommandLineSwitch) => Declaration;
```

#### `CommandLine.declareArgument`

Declares one bare argument, appended after Chromium's switches before readiness.

```ts
const declareArgument: (value: string) => Declaration;
```

#### `CommandLine.declareRemoval`

Declares the removal of a switch before readiness, whoever added it.

```ts
const declareRemoval: (name: string) => Declaration;
```

#### `CommandLine.has`

Whether the process was started with a switch, named without its leading dashes.

```ts
const has: (name: string) => Effect.Effect<boolean, SewedError, MainContext>;
```

#### `CommandLine.value`

A switch's value; empty when the switch is absent or carries none.

```ts
const value: (name: string) => Effect.Effect<string, SewedError, MainContext>;
```

### `ContentTracing`

#### `ContentTracing.bufferUsage`

```ts
const bufferUsage: Effect.Effect<ContentTracingBufferUsage, SewedError, MainContext>;
```

#### `ContentTracing.BufferUsage`

```ts
const BufferUsage: Schema.Struct<{
    readonly value: Schema.Finite;
    readonly percentage: Schema.Finite;
}>;
type BufferUsage = typeof BufferUsage.Type;
```

#### `ContentTracing.categories`

```ts
const categories: Effect.Effect<ReadonlyArray<string>, SewedError, MainContext>;
```

#### `ContentTracing.Handle`

```ts
interface Handle {
  /** Stops recording and returns the trace file; a second stop fails with `Closed`. */
  readonly stop: Effect.Effect<string, SewedError, MainContext>;
}
```

#### `ContentTracing.Mode`

```ts
const Mode: Schema.Literals<readonly ["record-until-full", "record-continuously", "record-as-much-as-possible", "trace-to-console"]>;
type Mode = typeof Mode.Type;
```

#### `ContentTracing.NativeHeapProfiling`

Native (C/C++) heap allocation profiling options for a trace recording.

```ts
const NativeHeapProfiling: Schema.Struct<{
    /** Milliseconds between snapshots; 0 writes one snapshot when tracing stops. */
    readonly dumpInterval: Schema.optionalKey<Schema.Int>;
    /** Average bytes allocated between samples; must be greater than 0. */
    readonly samplingInterval: Schema.optionalKey<Schema.Int>;
}>;
type NativeHeapProfiling = typeof NativeHeapProfiling.Type;
```

#### `ContentTracing.Options`

```ts
const Options: Schema.Struct<{
    readonly included: Schema.optionalKey<Schema.$Array<Schema.String>>;
    readonly excluded: Schema.optionalKey<Schema.$Array<Schema.String>>;
    readonly mode: Schema.optionalKey<Schema.Literals<readonly ["record-until-full", "record-continuously", "record-as-much-as-possible", "trace-to-console"]>>;
    readonly bufferKb: Schema.optionalKey<Schema.Int>;
    readonly argumentFilter: Schema.optionalKey<Schema.Boolean>;
    readonly nativeHeapProfiling: Schema.optionalKey<Schema.Struct<{
        /** Milliseconds between snapshots; 0 writes one snapshot when tracing stops. */
        readonly dumpInterval: Schema.optionalKey<Schema.Int>;
        /** Average bytes allocated between samples; must be greater than 0. */
        readonly samplingInterval: Schema.optionalKey<Schema.Int>;
    }>>;
}>;
type Options = typeof Options.Type;
```

#### `ContentTracing.record`

Records a Chromium trace for the scope's lifetime and writes it to an absolute path. Stop early
with `stop`; closing the scope stops a recording that is still running.

```ts
const record: (file: string, options?: ContentTracingOptions) => Effect.Effect<Handle, SewedError, MainContext | Scope.Scope>;
```

### `Cookies`

#### `Cookies.capability`

A session's cookies as one capability: `Cookies.native(session, policy)` in `@sewed/core/main` carries
the origin policy for one acquired session, `Capability.client` reaches it from a document, and
`Testing.Cookies.memory` stands in for tests.

```ts
const capability: Capability.Capability<Rpc.Rpc<"changes", Schema.Void, RpcSchema.Stream<Schema.Struct<{
    readonly cookie: Schema.Struct<{
        readonly name: Schema.String;
        readonly value: Schema.String;
        readonly domain: Schema.optionalKey<Schema.String>;
        readonly hostOnly: Schema.optionalKey<Schema.Boolean>;
        readonly path: Schema.optionalKey<Schema.String>;
        readonly secure: Schema.optionalKey<Schema.Boolean>;
        readonly httpOnly: Schema.optionalKey<Schema.Boolean>;
        readonly session: Schema.optionalKey<Schema.Boolean>;
        readonly expirationDate: Schema.optionalKey<Schema.Finite>;
        readonly sameSite: Schema.Literals<readonly ["unspecified", "no_restriction", "lax", "strict"]>;
    }>;
    readonly cause: Schema.Literals<readonly ["inserted", "inserted-no-change-overwrite", "inserted-no-value-change-overwrite", "explicit", "overwrite", "expired", "evicted", "expired-overwrite"]>;
    readonly removed: Schema.Boolean;
}>, typeof SewedError>, Schema.Never, never, never> | Rpc.Rpc<"flush", Schema.Void, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"get", Schema.Struct<{
    filter: Schema.Struct<{
        readonly url: Schema.optionalKey<Schema.String>;
        readonly name: Schema.optionalKey<Schema.String>;
        readonly domain: Schema.optionalKey<Schema.String>;
        readonly path: Schema.optionalKey<Schema.String>;
        readonly secure: Schema.optionalKey<Schema.Boolean>;
        readonly session: Schema.optionalKey<Schema.Boolean>;
        readonly httpOnly: Schema.optionalKey<Schema.Boolean>;
    }>;
}>, Schema.$Array<Schema.Struct<{
    readonly name: Schema.String;
    readonly value: Schema.String;
    readonly domain: Schema.optionalKey<Schema.String>;
    readonly hostOnly: Schema.optionalKey<Schema.Boolean>;
    readonly path: Schema.optionalKey<Schema.String>;
    readonly secure: Schema.optionalKey<Schema.Boolean>;
    readonly httpOnly: Schema.optionalKey<Schema.Boolean>;
    readonly session: Schema.optionalKey<Schema.Boolean>;
    readonly expirationDate: Schema.optionalKey<Schema.Finite>;
    readonly sameSite: Schema.Literals<readonly ["unspecified", "no_restriction", "lax", "strict"]>;
}>>, typeof SewedError, never, never> | Rpc.Rpc<"remove", Schema.Struct<{
    url: Schema.String;
    name: Schema.String;
}>, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"set", Schema.Struct<{
    details: Schema.Struct<{
        readonly url: Schema.String;
        readonly name: Schema.String;
        readonly value: Schema.String;
        readonly domain: Schema.optionalKey<Schema.String>;
        readonly path: Schema.optionalKey<Schema.String>;
        readonly secure: Schema.optionalKey<Schema.Boolean>;
        readonly httpOnly: Schema.optionalKey<Schema.Boolean>;
        readonly expirationDate: Schema.optionalKey<Schema.Finite>;
        readonly sameSite: Schema.optionalKey<Schema.Literals<readonly ["unspecified", "no_restriction", "lax", "strict"]>>;
    }>;
}>, Schema.Void, typeof SewedError, never, never>, "sewed/binding/cookies">;
```

#### `Cookies.Cause`

```ts
const Cause: Schema.Literals<readonly ["inserted", "inserted-no-change-overwrite", "inserted-no-value-change-overwrite", "explicit", "overwrite", "expired", "evicted", "expired-overwrite"]>;
type Cause = typeof Cause.Type;
```

#### `Cookies.Change`

```ts
const Change: Schema.Struct<{
    readonly cookie: Schema.Struct<{
        readonly name: Schema.String;
        readonly value: Schema.String;
        readonly domain: Schema.optionalKey<Schema.String>;
        readonly hostOnly: Schema.optionalKey<Schema.Boolean>;
        readonly path: Schema.optionalKey<Schema.String>;
        readonly secure: Schema.optionalKey<Schema.Boolean>;
        readonly httpOnly: Schema.optionalKey<Schema.Boolean>;
        readonly session: Schema.optionalKey<Schema.Boolean>;
        readonly expirationDate: Schema.optionalKey<Schema.Finite>;
        readonly sameSite: Schema.Literals<readonly ["unspecified", "no_restriction", "lax", "strict"]>;
    }>;
    readonly cause: Schema.Literals<readonly ["inserted", "inserted-no-change-overwrite", "inserted-no-value-change-overwrite", "explicit", "overwrite", "expired", "evicted", "expired-overwrite"]>;
    readonly removed: Schema.Boolean;
}>;
type Change = typeof Change.Type;
```

#### `Cookies.Cookie`

```ts
const Cookie: Schema.Struct<{
    readonly name: Schema.String;
    readonly value: Schema.String;
    readonly domain: Schema.optionalKey<Schema.String>;
    readonly hostOnly: Schema.optionalKey<Schema.Boolean>;
    readonly path: Schema.optionalKey<Schema.String>;
    readonly secure: Schema.optionalKey<Schema.Boolean>;
    readonly httpOnly: Schema.optionalKey<Schema.Boolean>;
    readonly session: Schema.optionalKey<Schema.Boolean>;
    readonly expirationDate: Schema.optionalKey<Schema.Finite>;
    readonly sameSite: Schema.Literals<readonly ["unspecified", "no_restriction", "lax", "strict"]>;
}>;
type Cookie = typeof Cookie.Type;
```

#### `Cookies.Details`

```ts
const Details: Schema.Struct<{
    readonly url: Schema.String;
    readonly name: Schema.String;
    readonly value: Schema.String;
    readonly domain: Schema.optionalKey<Schema.String>;
    readonly path: Schema.optionalKey<Schema.String>;
    readonly secure: Schema.optionalKey<Schema.Boolean>;
    readonly httpOnly: Schema.optionalKey<Schema.Boolean>;
    readonly expirationDate: Schema.optionalKey<Schema.Finite>;
    readonly sameSite: Schema.optionalKey<Schema.Literals<readonly ["unspecified", "no_restriction", "lax", "strict"]>>;
}>;
type Details = typeof Details.Type;
```

#### `Cookies.Filter`

```ts
const Filter: Schema.Struct<{
    readonly url: Schema.optionalKey<Schema.String>;
    readonly name: Schema.optionalKey<Schema.String>;
    readonly domain: Schema.optionalKey<Schema.String>;
    readonly path: Schema.optionalKey<Schema.String>;
    readonly secure: Schema.optionalKey<Schema.Boolean>;
    readonly session: Schema.optionalKey<Schema.Boolean>;
    readonly httpOnly: Schema.optionalKey<Schema.Boolean>;
}>;
type Filter = typeof Filter.Type;
```

#### `Cookies.native`

The cookie capability for main. Unlike the ambient surfaces, this one is scoped to a session, so
the Layer threads an acquired handle rather than a plain options bag: it resolves the handle in
main, then compiles the policy once over that session's store. The policy lives in this Layer,
not in a separate host, so `Capability.serve(Cookie.capability)` gives a document exactly the
rules a main-side call obeys.

```ts
const native: (session: Handle, policy: CookiePolicy) => Layer.Layer<typeof cookieCapability, SewedError, MainContext>;
```

#### `Cookies.Policy`

Origins this capability may read, write, and observe cookies for; nothing else is reachable.

```ts
const Policy: Schema.$Array<Schema.Struct<{
    readonly kind: Schema.Literal<"origin">;
    readonly origin: Schema.String;
}>>;
type Policy = typeof Policy.Type;
```

#### `Cookies.protocol`

```ts
const protocol: RpcGroup.RpcGroup<Rpc.Rpc<"changes", Schema.Void, RpcSchema.Stream<Schema.Struct<{
    readonly cookie: Schema.Struct<{
        readonly name: Schema.String;
        readonly value: Schema.String;
        readonly domain: Schema.optionalKey<Schema.String>;
        readonly hostOnly: Schema.optionalKey<Schema.Boolean>;
        readonly path: Schema.optionalKey<Schema.String>;
        readonly secure: Schema.optionalKey<Schema.Boolean>;
        readonly httpOnly: Schema.optionalKey<Schema.Boolean>;
        readonly session: Schema.optionalKey<Schema.Boolean>;
        readonly expirationDate: Schema.optionalKey<Schema.Finite>;
        readonly sameSite: Schema.Literals<readonly ["unspecified", "no_restriction", "lax", "strict"]>;
    }>;
    readonly cause: Schema.Literals<readonly ["inserted", "inserted-no-change-overwrite", "inserted-no-value-change-overwrite", "explicit", "overwrite", "expired", "evicted", "expired-overwrite"]>;
    readonly removed: Schema.Boolean;
}>, typeof SewedError>, Schema.Never, never, never> | Rpc.Rpc<"flush", Schema.Void, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"get", Schema.Struct<{
    filter: Schema.Struct<{
        readonly url: Schema.optionalKey<Schema.String>;
        readonly name: Schema.optionalKey<Schema.String>;
        readonly domain: Schema.optionalKey<Schema.String>;
        readonly path: Schema.optionalKey<Schema.String>;
        readonly secure: Schema.optionalKey<Schema.Boolean>;
        readonly session: Schema.optionalKey<Schema.Boolean>;
        readonly httpOnly: Schema.optionalKey<Schema.Boolean>;
    }>;
}>, Schema.$Array<Schema.Struct<{
    readonly name: Schema.String;
    readonly value: Schema.String;
    readonly domain: Schema.optionalKey<Schema.String>;
    readonly hostOnly: Schema.optionalKey<Schema.Boolean>;
    readonly path: Schema.optionalKey<Schema.String>;
    readonly secure: Schema.optionalKey<Schema.Boolean>;
    readonly httpOnly: Schema.optionalKey<Schema.Boolean>;
    readonly session: Schema.optionalKey<Schema.Boolean>;
    readonly expirationDate: Schema.optionalKey<Schema.Finite>;
    readonly sameSite: Schema.Literals<readonly ["unspecified", "no_restriction", "lax", "strict"]>;
}>>, typeof SewedError, never, never> | Rpc.Rpc<"remove", Schema.Struct<{
    url: Schema.String;
    name: Schema.String;
}>, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"set", Schema.Struct<{
    details: Schema.Struct<{
        readonly url: Schema.String;
        readonly name: Schema.String;
        readonly value: Schema.String;
        readonly domain: Schema.optionalKey<Schema.String>;
        readonly path: Schema.optionalKey<Schema.String>;
        readonly secure: Schema.optionalKey<Schema.Boolean>;
        readonly httpOnly: Schema.optionalKey<Schema.Boolean>;
        readonly expirationDate: Schema.optionalKey<Schema.Finite>;
        readonly sameSite: Schema.optionalKey<Schema.Literals<readonly ["unspecified", "no_restriction", "lax", "strict"]>>;
    }>;
}>, Schema.Void, typeof SewedError, never, never>>;
```

#### `Cookies.SameSite`

```ts
const SameSite: Schema.Literals<readonly ["unspecified", "no_restriction", "lax", "strict"]>;
type SameSite = typeof SameSite.Type;
```

### `Declaration`

#### `Declaration.Declaration`

An inert value `App.run` applies synchronously before Electron is ready. Making one runs
nothing, and it is not an Effect: a program cannot yield one after readiness.

```ts
interface Declaration {
  readonly [identity]: true;
}
```

#### `Declaration.Entry`

What `App.run`'s list holds: a declaration, or a synchronous thunk `App.run` calls for one.

```ts
type Entry = Declaration | (() => Declaration);
```

#### `Declaration.make`

Makes a declaration from a name and the synchronous step that applies it. Every `declare` in
Sewed is built on this, and a package with its own pre-readiness step (`@sewed/forge`'s crash
reporter) uses it directly. A throw from `apply` fails startup with code `Startup`, naming the
declaration.

```ts
const make: (name: string, apply: () => void) => Declaration;
```

### `DesktopCapturer`

#### `DesktopCapturer.Decision`

What a display media request receives: nothing, or one capture source with optional system audio.

```ts
const Decision: Schema.Union<readonly [Schema.Struct<{
    readonly kind: Schema.Literal<"deny">;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"source">;
    readonly id: Schema.String;
    readonly audio: Schema.optionalKey<Schema.Literals<readonly ["loopback", "loopbackWithMute"]>>;
}>]>;
type Decision = typeof Decision.Type;
```

#### `DesktopCapturer.Options`

```ts
const Options: Schema.Struct<{
    readonly types: Schema.NonEmptyArray<Schema.Literals<readonly ["screen", "window"]>>;
    readonly thumbnailSize: Schema.optionalKey<Schema.Struct<{
        readonly width: Schema.Int;
        readonly height: Schema.Int;
    }>>;
    readonly fetchWindowIcons: Schema.optionalKey<Schema.Boolean>;
}>;
type Options = typeof Options.Type;
```

#### `DesktopCapturer.Request`

`origin` is `null` when the requesting document's origin is opaque (`file:`, `data:`, an
unregistered scheme): `URL.origin` reports the literal string `"null"` for every such document,
which is Chromium's own spelling for "this document has no origin", not a real identity — the same
reasoning `Decidables.Session.Permission` gives for its `origin` field.

```ts
const Request: Schema.Struct<{
    readonly origin: Schema.NullOr<Schema.String>;
    readonly videoRequested: Schema.Boolean;
    readonly audioRequested: Schema.Boolean;
    readonly userGesture: Schema.Boolean;
}>;
type Request = typeof Request.Type;
```

#### `DesktopCapturer.Source`

A capturable screen or window; thumbnails and icons are PNG bytes, empty when not fetched.

```ts
const Source: Schema.Struct<{
    readonly id: Schema.String;
    readonly name: Schema.String;
    readonly displayId: Schema.String;
    readonly thumbnail: Bytes;
    readonly icon: Schema.NullOr<Bytes>;
}>;
type Source = typeof Source.Type;
```

#### `DesktopCapturer.sources`

Lists capturable screens and windows with PNG thumbnails; screen capture itself stays a session policy.

```ts
const sources: (options: DesktopCapturerOptions) => Effect.Effect<ReadonlyArray<DesktopCapturerSource>, SewedError, MainContext>;
```

#### `DesktopCapturer.SourceType`

```ts
const SourceType: Schema.Literals<readonly ["screen", "window"]>;
type SourceType = typeof SourceType.Type;
```

### `Download`

#### `Download.Handle`

```ts
interface Handle {
  readonly snapshot: Effect.Effect<State, SewedError, MainContext>;
  /** The file and response facts of the download; see {@link Details}. */
  readonly details: Effect.Effect<Details, SewedError, MainContext>;
  readonly progress: Stream.Stream<State, SewedError, MainContext>;
  readonly awaitDone: Effect.Effect<Outcome, SewedError, MainContext>;
  readonly pause: Effect.Effect<void, SewedError, MainContext>;
  readonly resume: Effect.Effect<void, SewedError, MainContext>;
  readonly cancel: Effect.Effect<void, SewedError, MainContext>;
}
```

#### `Download.Options`

```ts
const Options: Schema.Struct<{
    readonly url: Schema.String;
    readonly savePath: Schema.String;
    readonly headers: Schema.optionalKey<Schema.$Record<Schema.String, Schema.String>>;
}>;
type Options = typeof Options.Type;
```

#### `Download.Outcome`

```ts
const Outcome: Schema.Union<readonly [Schema.Struct<{
    readonly kind: Schema.Literal<"completed">;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"cancelled">;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"interrupted">;
}>]>;
type Outcome = typeof Outcome.Type;
```

#### `Download.start`

```ts
const start: (session: SessionHandle, options: DownloadOptions) => Effect.Effect<DownloadHandle, SewedError, MainContext | Scope.Scope>;
```

#### `Download.State`

```ts
const State: Schema.Union<readonly [Schema.Struct<{
    readonly receivedBytes: Schema.Finite;
    readonly totalBytes: Schema.Finite;
    readonly percent: Schema.Finite;
    readonly currentBytesPerSecond: Schema.Finite;
    readonly canResume: Schema.Boolean;
    readonly paused: Schema.Boolean;
    readonly status: Schema.Literal<"pending">;
}>, Schema.Struct<{
    readonly receivedBytes: Schema.Finite;
    readonly totalBytes: Schema.Finite;
    readonly percent: Schema.Finite;
    readonly currentBytesPerSecond: Schema.Finite;
    readonly canResume: Schema.Boolean;
    readonly paused: Schema.Boolean;
    readonly status: Schema.Literal<"active">;
    readonly phase: Schema.Literals<readonly ["progressing", "interrupted"]>;
}>, Schema.Struct<{
    readonly receivedBytes: Schema.Finite;
    readonly totalBytes: Schema.Finite;
    readonly percent: Schema.Finite;
    readonly currentBytesPerSecond: Schema.Finite;
    readonly canResume: Schema.Boolean;
    readonly paused: Schema.Boolean;
    readonly status: Schema.Literal<"terminal">;
    readonly outcome: Schema.Literals<readonly ["completed", "cancelled", "interrupted"]>;
}>]>;
type State = typeof State.Type;
```

### `GlobalShortcut`

#### `GlobalShortcut.Accelerator`

```ts
const Accelerator: Schema.String;
type Accelerator = typeof Accelerator.Type;
```

#### `GlobalShortcut.Handle`

```ts
interface Handle {
  readonly accelerator: string;
  readonly presses: Stream.Stream<void, SewedError, MainContext>;
}
```

#### `GlobalShortcut.register`

```ts
const register: (accelerator: string) => Effect.Effect<Handle, SewedError, MainContext | Scope.Scope>;
```

#### `GlobalShortcut.setSuspended`

Suspends or resumes every registered shortcut without unregistering any, for example while the
user records a new key combination.

```ts
const setSuspended: (flag: boolean) => Effect.Effect<void, SewedError, MainContext>;
```

#### `GlobalShortcut.suspended`

Whether every registered shortcut is currently suspended.

```ts
const suspended: Effect.Effect<boolean, SewedError, MainContext>;
```

### `Gpu`

#### `Gpu.declare`

Declares GPU settings that must precede readiness; `acceleration: false` disables the GPU.

```ts
const declare: (options: Options) => Declaration;
```

#### `Gpu.Options`

```ts
type Options = Gpu;
```

### `GuestView`

#### `GuestView.capability`

A guest's hosted tab as one capability. Like a window's controls, it belongs to an owner:
`GuestView.native(guest, policy)` in `@sewed/core/main` carries the host policy for one acquired view,
and `Capability.client` reaches it from a document. The policy still decides `navigate` and
`capture`; everything else on the protocol is always served.

```ts
const capability: Capability.Capability<Rpc.Rpc<"back", Schema.Void, Schema.Union<readonly [Schema.Struct<{
    readonly status: Schema.Literal<"ready">;
    readonly url: Schema.String;
    readonly processId: Schema.Finite;
    readonly httpStatus: Schema.Finite;
}>, Schema.Struct<{
    readonly status: Schema.Literal<"failed">;
    readonly url: Schema.String;
    readonly code: Schema.Finite;
    readonly description: Schema.String;
}>]>, typeof SewedError, never, never> | Rpc.Rpc<"capture", Schema.Struct<{
    readonly rect: Schema.optionalKey<Schema.Struct<{
        readonly x: Schema.Finite;
        readonly y: Schema.Finite;
        readonly width: Schema.Finite;
        readonly height: Schema.Finite;
    }>>;
    readonly stayHidden: Schema.optionalKey<Schema.Boolean>;
    readonly stayAwake: Schema.optionalKey<Schema.Boolean>;
}>, Schema.Struct<{
    readonly bytes: Binary.Bytes;
    readonly width: Schema.Finite;
    readonly height: Schema.Finite;
    readonly scaleFactor: Schema.Finite;
}>, typeof SewedError, never, never> | Rpc.Rpc<"find", Schema.Struct<{
    text: Schema.String;
    options: Schema.optionalKey<Schema.Struct<{
        readonly forward: Schema.optionalKey<Schema.Boolean>;
        readonly matchCase: Schema.optionalKey<Schema.Boolean>;
    }>>;
}>, RpcSchema.Stream<Schema.Struct<{
    readonly activeMatchOrdinal: Schema.Int;
    readonly matches: Schema.Int;
    readonly selectionArea: Schema.Struct<{
        readonly x: Schema.Finite;
        readonly y: Schema.Finite;
        readonly width: Schema.Finite;
        readonly height: Schema.Finite;
    }>;
    readonly finalUpdate: Schema.Boolean;
}>, typeof SewedError>, Schema.Never, never, never> | Rpc.Rpc<"findNext", Schema.Struct<{
    forward: Schema.Boolean;
}>, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"focus", Schema.Void, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"forward", Schema.Void, Schema.Union<readonly [Schema.Struct<{
    readonly status: Schema.Literal<"ready">;
    readonly url: Schema.String;
    readonly processId: Schema.Finite;
    readonly httpStatus: Schema.Finite;
}>, Schema.Struct<{
    readonly status: Schema.Literal<"failed">;
    readonly url: Schema.String;
    readonly code: Schema.Finite;
    readonly description: Schema.String;
}>]>, typeof SewedError, never, never> | Rpc.Rpc<"history", Schema.Void, RpcSchema.Stream<Schema.Struct<{
    readonly index: Schema.Int;
    readonly entries: Schema.$Array<Schema.Struct<{
        readonly url: Schema.String;
        readonly title: Schema.String;
    }>>;
    readonly canGoBack: Schema.Boolean;
    readonly canGoForward: Schema.Boolean;
}>, typeof SewedError>, Schema.Never, never, never> | Rpc.Rpc<"navigate", Schema.Struct<{
    url: Schema.String;
}>, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"setZoom", Schema.Struct<{
    factor: Schema.Finite;
}>, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"state", Schema.Void, RpcSchema.Stream<Schema.Union<readonly [Schema.Struct<{
    readonly status: Schema.Literal<"idle">;
}>, Schema.Struct<{
    readonly status: Schema.Literal<"loading">;
    readonly url: Schema.String;
}>, Schema.Struct<{
    readonly status: Schema.Literal<"ready">;
    readonly url: Schema.String;
    readonly processId: Schema.Finite;
    readonly httpStatus: Schema.Finite;
}>, Schema.Struct<{
    readonly status: Schema.Literal<"failed">;
    readonly url: Schema.String;
    readonly code: Schema.Finite;
    readonly description: Schema.String;
}>, Schema.Struct<{
    readonly status: Schema.Literal<"gone">;
    readonly reason: Schema.String;
    readonly exitCode: Schema.Finite;
}>]>, typeof SewedError>, Schema.Never, never, never> | Rpc.Rpc<"stopFind", Schema.Struct<{
    action: Schema.Literals<readonly ["clearSelection", "keepSelection", "activateSelection"]>;
}>, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"zoom", Schema.Void, RpcSchema.Stream<Schema.Struct<{
    readonly factor: Schema.Finite;
}>, typeof SewedError>, Schema.Never, never, never>, "sewed/binding/guest-tab">;
```

#### `GuestView.Handle`

A guest view handle whose web contents is the shared core; see the root `Handle`.

```ts
type Handle<A extends Declaration = NoDeclaration> = PublicHandle<A, Core, ContentsPopupsHandle>;
```

#### `GuestView.HostPolicy`

What this capability serves beyond state, focus, zoom, find, and history.

```ts
const HostPolicy: Schema.Struct<{
    readonly navigate: Schema.Boolean;
    readonly capture: Schema.Boolean;
}>;
type HostPolicy = typeof HostPolicy.Type;
```

#### `GuestView.InputPolicy`

Whether keyboard and mouse input reaches the guest page.

```ts
const InputPolicy: Schema.Literals<readonly ["allow", "block"]>;
type InputPolicy = typeof InputPolicy.Type;
```

#### `GuestView.make`

Acquires a view for a page the application does not own: no preload, no bridge, a navigation
policy fixed at creation (`Navigation.Rules`: URL rules or match patterns), denied webviews,
decider-gated popups and downloads, and the automation declared here. The view lives until the
scope closes or `close` runs; it is never recreated.

```ts
const make: <const A extends Declaration = NoDeclaration>(options: PublicOptions<A>) => Effect.Effect<Handle<A>, SewedError, MainContext | Scope.Scope>;
```

#### `GuestView.native`

A guest's hosted tab for main. Like a window's controls, this capability belongs to an owner, so
the Layer threads an acquired guest rather than a plain options bag, and compiles the host
policy once over that guest. The policy lives in this Layer, not in a separate host, so
`Capability.serve(GuestView.capability)` gives a document exactly the rules a main-side call obeys.

```ts
const native: (guest: Guest, policy: HostPolicy) => Layer.Layer<typeof capability, SewedError, MainContext>;
```

#### `GuestView.Options`

```ts
interface Options<A extends AutomationDeclaration> extends Omit<Settings, "automation"> {
  readonly session?: SessionHandle;
  readonly automation?: A;
}
```

#### `GuestView.protocol`

```ts
const protocol: RpcGroup.RpcGroup<Rpc.Rpc<"back", Schema.Void, Schema.Union<readonly [Schema.Struct<{
    readonly status: Schema.Literal<"ready">;
    readonly url: Schema.String;
    readonly processId: Schema.Finite;
    readonly httpStatus: Schema.Finite;
}>, Schema.Struct<{
    readonly status: Schema.Literal<"failed">;
    readonly url: Schema.String;
    readonly code: Schema.Finite;
    readonly description: Schema.String;
}>]>, typeof SewedError, never, never> | Rpc.Rpc<"capture", Schema.Struct<{
    readonly rect: Schema.optionalKey<Schema.Struct<{
        readonly x: Schema.Finite;
        readonly y: Schema.Finite;
        readonly width: Schema.Finite;
        readonly height: Schema.Finite;
    }>>;
    readonly stayHidden: Schema.optionalKey<Schema.Boolean>;
    readonly stayAwake: Schema.optionalKey<Schema.Boolean>;
}>, Schema.Struct<{
    readonly bytes: Binary.Bytes;
    readonly width: Schema.Finite;
    readonly height: Schema.Finite;
    readonly scaleFactor: Schema.Finite;
}>, typeof SewedError, never, never> | Rpc.Rpc<"find", Schema.Struct<{
    text: Schema.String;
    options: Schema.optionalKey<Schema.Struct<{
        readonly forward: Schema.optionalKey<Schema.Boolean>;
        readonly matchCase: Schema.optionalKey<Schema.Boolean>;
    }>>;
}>, RpcSchema.Stream<Schema.Struct<{
    readonly activeMatchOrdinal: Schema.Int;
    readonly matches: Schema.Int;
    readonly selectionArea: Schema.Struct<{
        readonly x: Schema.Finite;
        readonly y: Schema.Finite;
        readonly width: Schema.Finite;
        readonly height: Schema.Finite;
    }>;
    readonly finalUpdate: Schema.Boolean;
}>, typeof SewedError>, Schema.Never, never, never> | Rpc.Rpc<"findNext", Schema.Struct<{
    forward: Schema.Boolean;
}>, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"focus", Schema.Void, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"forward", Schema.Void, Schema.Union<readonly [Schema.Struct<{
    readonly status: Schema.Literal<"ready">;
    readonly url: Schema.String;
    readonly processId: Schema.Finite;
    readonly httpStatus: Schema.Finite;
}>, Schema.Struct<{
    readonly status: Schema.Literal<"failed">;
    readonly url: Schema.String;
    readonly code: Schema.Finite;
    readonly description: Schema.String;
}>]>, typeof SewedError, never, never> | Rpc.Rpc<"history", Schema.Void, RpcSchema.Stream<Schema.Struct<{
    readonly index: Schema.Int;
    readonly entries: Schema.$Array<Schema.Struct<{
        readonly url: Schema.String;
        readonly title: Schema.String;
    }>>;
    readonly canGoBack: Schema.Boolean;
    readonly canGoForward: Schema.Boolean;
}>, typeof SewedError>, Schema.Never, never, never> | Rpc.Rpc<"navigate", Schema.Struct<{
    url: Schema.String;
}>, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"setZoom", Schema.Struct<{
    factor: Schema.Finite;
}>, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"state", Schema.Void, RpcSchema.Stream<Schema.Union<readonly [Schema.Struct<{
    readonly status: Schema.Literal<"idle">;
}>, Schema.Struct<{
    readonly status: Schema.Literal<"loading">;
    readonly url: Schema.String;
}>, Schema.Struct<{
    readonly status: Schema.Literal<"ready">;
    readonly url: Schema.String;
    readonly processId: Schema.Finite;
    readonly httpStatus: Schema.Finite;
}>, Schema.Struct<{
    readonly status: Schema.Literal<"failed">;
    readonly url: Schema.String;
    readonly code: Schema.Finite;
    readonly description: Schema.String;
}>, Schema.Struct<{
    readonly status: Schema.Literal<"gone">;
    readonly reason: Schema.String;
    readonly exitCode: Schema.Finite;
}>]>, typeof SewedError>, Schema.Never, never, never> | Rpc.Rpc<"stopFind", Schema.Struct<{
    action: Schema.Literals<readonly ["clearSelection", "keepSelection", "activateSelection"]>;
}>, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"zoom", Schema.Void, RpcSchema.Stream<Schema.Struct<{
    readonly factor: Schema.Finite;
}>, typeof SewedError>, Schema.Never, never, never>>;
```

#### `GuestView.Settings`

```ts
const Settings: Schema.Struct<{
    readonly navigation: Schema.$Array<Schema.Union<readonly [Schema.Union<readonly [Schema.Struct<{
        readonly kind: Schema.Literal<"origin">;
        readonly origin: Schema.String;
    }>, Schema.Struct<{
        readonly kind: Schema.Literal<"document">;
        readonly url: Schema.String;
    }>]>, Schema.String]>>;
    readonly webRtc: Schema.optionalKey<Schema.Literals<readonly ["default", "publicInterfaceOnly", "disableNonProxiedUdp"]>>;
    readonly input: Schema.optionalKey<Schema.Literals<readonly ["allow", "block"]>>;
    readonly backgroundThrottling: Schema.optionalKey<Schema.Boolean>;
    readonly automation: Schema.optionalKey<Schema.Struct<{
        readonly evaluate: Schema.optionalKey<Schema.Literal<true>>;
        readonly devtools: Schema.optionalKey<Schema.NonEmptyArray<Schema.String>>;
        readonly input: Schema.optionalKey<Schema.Literal<true>>;
    }>>;
}>;
type Settings = typeof Settings.Type;
```

#### `GuestView.WebRtcPolicy`

```ts
const WebRtcPolicy: Schema.Literals<readonly ["default", "publicInterfaceOnly", "disableNonProxiedUdp"]>;
type WebRtcPolicy = typeof WebRtcPolicy.Type;
```

### `host`

```ts
const host: <Rpcs extends Rpc.Any, E, R>(protocol: RpcGroup.RpcGroup<Rpcs>, handlers: HandlerLayer<Rpcs, E, R>) => Effect.Effect<Binding.Owner<Rpcs>, E, R | MainContext | Scope.Scope>;
```

### `Image`

#### `Image.aspectRatio`

A bitmap's width over its height.

```ts
const aspectRatio: (bitmap: Bitmap) => number;
```

#### `Image.Bitmap`

A decoded bitmap: BGRA, 4 bytes per pixel, row-major, premultiplied by alpha, exactly as
Electron's `nativeImage.toBitmap` lays them out — a color channel above a pixel's own alpha
comes back clamped down to it (a hand-built `[200, 100, 50, 128]` BGRA pixel round-trips
through `toBitmap`/`createFromBitmap` as `[128, 100, 50, 128]`). `compose` only ever copies
bytes, never blends them, so this bites a consumer who hand-builds a translucent bitmap and
later decodes it back through `nativeImage`, not `compose` itself. `bytes.byteLength` must
equal `width * height * 4`; nothing else about the pixel format is checked here, and nothing
here touches Electron — a `Bitmap` is inert data a test can build by hand.

```ts
const Bitmap: Schema.Struct<{
    readonly width: Schema.Int;
    readonly height: Schema.Int;
    readonly bytes: Bytes;
}>;
type Bitmap = typeof Bitmap.Type;
```

#### `Image.compose`

Copies each layer's pixels onto a copy of `base` at its pixel offset, clipping whatever falls
outside the base's own edges; layers apply in order, so a later one overwrites an earlier one
where they overlap. Pure arithmetic over BGRA bytes: no Electron, no blend modes, no rotation,
no crop — the consumer's need is a composite screenshot, one capture laid over another.

`base` and every layer's `bitmap` are validated against `Bitmap` first, so a wrong byte length
fails `Protocol` naming it rather than reading past the end of a buffer. An empty layer list
still returns a copy of `base`, never the same object.

```ts
const compose: (base: Bitmap, layers: ReadonlyArray<Layer>) => Bitmap;
```

#### `Image.crop`

The part of `bitmap` inside `area`, as a new bitmap. An area that reaches past an edge fails
`Protocol`: a crop that silently came back smaller than asked would misplace everything laid
out against it.

```ts
const crop: (bitmap: Bitmap, area: {
    readonly x: number;
    readonly y: number;
    readonly width: number;
    readonly height: number;
}) => Bitmap;
```

#### `Image.decode`

Decodes an `Image.Source` — a path or already-encoded bytes (PNG, JPEG, and the other formats
`nativeImage` reads), the same shape and the same `nativeImageOf` resolution every icon door
takes — into a `Bitmap`. Fails `Protocol`, naming the path, for a path or bytes no decoder
accepts, `Native` for any other Electron failure.

```ts
const decode: (source: Source) => Effect.Effect<Bitmap, SewedError, MainContext>;
```

#### `Image.encode`

Encodes a bitmap to PNG or JPEG bytes; `quality` (0-100) applies to JPEG only and defaults to 100. Fails `Protocol` for an invalid bitmap or options, `Native` for an Electron failure.

```ts
const encode: (bitmap: Bitmap, options: EncodeOptions) => Effect.Effect<Uint8Array, SewedError, MainContext>;
```

#### `Image.EncodeOptions`

```ts
const EncodeOptions: Schema.Struct<{
    readonly format: Schema.Literals<readonly ["png", "jpeg"]>;
    readonly quality: Schema.optionalKey<Schema.Finite>;
}>;
type EncodeOptions = typeof EncodeOptions.Type;
```

#### `Image.fromDataUrl`

Decodes a `data:` URL holding a PNG or JPEG image into a bitmap.

```ts
const fromDataUrl: (url: string) => Effect.Effect<Bitmap, SewedError, MainContext>;
```

#### `Image.Layer`

One bitmap placed at a pixel offset onto a base; `compose` clips it at the base's own edges.

```ts
const Layer: Schema.Struct<{
    readonly bitmap: Schema.Struct<{
        readonly width: Schema.Int;
        readonly height: Schema.Int;
        readonly bytes: Bytes;
    }>;
    readonly x: Schema.Int;
    readonly y: Schema.Int;
}>;
type Layer = typeof Layer.Type;
```

#### `Image.menuSymbol`

A macOS SF Symbol sized for a menu item, by symbol name.

```ts
const menuSymbol: (name: string) => Effect.Effect<Bitmap, SewedError, MainContext>;
```

#### `Image.named`

A macOS system image by its `NSImageName`, such as `NSImageNameAddTemplate`.

```ts
const named: (name: string) => Effect.Effect<Bitmap, SewedError, MainContext>;
```

#### `Image.resize`

Resizes a bitmap; omitting a dimension keeps the image's own. Fails `Protocol` for an invalid
bitmap or options, `Native` for an Electron failure.

```ts
const resize: (bitmap: Bitmap, options?: ResizeOptions) => Effect.Effect<Bitmap, SewedError, MainContext>;
```

#### `Image.ResizeOptions`

```ts
const ResizeOptions: Schema.Struct<{
    readonly width: Schema.optionalKey<Schema.Int>;
    readonly height: Schema.optionalKey<Schema.Int>;
}>;
type ResizeOptions = typeof ResizeOptions.Type;
```

#### `Image.Scaled`

One image given as several encodings of itself, one per display scale factor, so a display at
2x gets the sharp one. `bytes` is an encoded image (PNG or JPEG). A path needs none of this:
Electron already reads `icon@2x.png` beside `icon.png`.

```ts
const Scaled: Schema.Struct<{
    readonly representations: Schema.NonEmptyArray<Schema.Struct<{
        readonly scaleFactor: Schema.Finite;
        readonly bytes: Bytes;
    }>>;
}>;
type Scaled = typeof Scaled.Type;
```

#### `Image.Source`

```ts
const Source: Schema.Union<readonly [Schema.String, Bytes, Schema.Struct<{
    readonly representations: Schema.NonEmptyArray<Schema.Struct<{
        readonly scaleFactor: Schema.Finite;
        readonly bytes: Bytes;
    }>>;
}>]>;
type Source = typeof Source.Type;
```

#### `Image.thumbnail`

The operating system's preview thumbnail for a file, by absolute path, on macOS and Windows.
Fails `Protocol` for a relative path or an invalid size, `Native` elsewhere and when the system
has no thumbnail for the file.

```ts
const thumbnail: (target: string, size: {
    readonly width: number;
    readonly height: number;
}) => Effect.Effect<Bitmap, SewedError, MainContext>;
```

#### `Image.toDataUrl`

A bitmap as a PNG `data:` URL, for an `img` element or a stylesheet.

```ts
const toDataUrl: (bitmap: Bitmap) => Effect.Effect<string, SewedError, MainContext>;
```

### `ImageView`

#### `ImageView.Handle`

A view that displays one image; attach it to a window or container view.

```ts
interface Handle extends Attachable {
  readonly setImage: (image: string | Uint8Array) => Effect.Effect<void, SewedError, MainContext>;
  readonly close: Effect.Effect<void, SewedError, MainContext>;
  readonly awaitClosed: Effect.Effect<void, never, MainContext>;
}
```

#### `ImageView.make`

```ts
const make: (options?: Options) => Effect.Effect<Handle, SewedError, MainContext | Scope.Scope>;
```

#### `ImageView.Options`

```ts
interface Options {
  /** A file path or encoded image bytes such as PNG; either must decode to a non-empty image. */
  readonly image?: string | Uint8Array;
}
```

### `InAppPurchase`

#### `InAppPurchase.canMakePayments`

```ts
const canMakePayments: Effect.Effect<boolean, SewedError, MainContext>;
```

#### `InAppPurchase.finish`

```ts
const finish: (date: string) => Effect.Effect<void, SewedError, MainContext>;
```

#### `InAppPurchase.finishAll`

```ts
const finishAll: Effect.Effect<void, SewedError, MainContext>;
```

#### `InAppPurchase.Product`

```ts
const Product: Schema.Struct<{
    readonly productIdentifier: Schema.String;
    readonly localizedTitle: Schema.String;
    readonly localizedDescription: Schema.String;
    readonly price: Schema.Finite;
    readonly formattedPrice: Schema.String;
    readonly currencyCode: Schema.String;
    readonly isDownloadable: Schema.Boolean;
}>;
type Product = typeof Product.Type;
```

#### `InAppPurchase.products`

```ts
const products: (ids: ReadonlyArray<string>) => Effect.Effect<ReadonlyArray<InAppPurchaseProduct>, SewedError, MainContext>;
```

#### `InAppPurchase.purchase`

```ts
const purchase: (id: string, quantity?: number) => Effect.Effect<boolean, SewedError, MainContext>;
```

#### `InAppPurchase.Quantity`

```ts
const Quantity: Schema.Int;
```

#### `InAppPurchase.receiptUrl`

```ts
const receiptUrl: Effect.Effect<string, SewedError, MainContext>;
```

#### `InAppPurchase.restore`

```ts
const restore: Effect.Effect<void, SewedError, MainContext>;
```

#### `InAppPurchase.Transaction`

```ts
const Transaction: Schema.Struct<{
    readonly transactionIdentifier: Schema.String;
    readonly originalTransactionIdentifier: Schema.String;
    readonly transactionDate: Schema.String;
    readonly transactionState: Schema.Literals<readonly ["purchasing", "purchased", "failed", "restored", "deferred"]>;
    readonly errorCode: Schema.Finite;
    readonly errorMessage: Schema.String;
    readonly productIdentifier: Schema.String;
    readonly quantity: Schema.Finite;
}>;
type Transaction = typeof Transaction.Type;
```

#### `InAppPurchase.transactions`

```ts
const transactions: Stream.Stream<ReadonlyArray<InAppPurchaseTransaction>, SewedError, MainContext>;
```

#### `InAppPurchase.TransactionState`

```ts
const TransactionState: Schema.Literals<readonly ["purchasing", "purchased", "failed", "restored", "deferred"]>;
type TransactionState = typeof TransactionState.Type;
```

### `NativeTheme`

#### `NativeTheme.capability`

The whole theme surface as one capability: `NativeTheme.native` in `@sewed/core/main` carries the
options, `Capability.client` reaches it from a document, and `Testing.NativeTheme.memory`
stands in for tests.

```ts
const capability: Capability.Capability<Rpc.Rpc<"setSource", Schema.Struct<{
    source: Schema.Literals<readonly ["system", "light", "dark"]>;
}>, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"state", Schema.Void, RpcSchema.Stream<Schema.Struct<{
    readonly source: Schema.Literals<readonly ["system", "light", "dark"]>;
    readonly shouldUseDarkColors: Schema.Boolean;
    readonly shouldUseHighContrastColors: Schema.Boolean;
    readonly shouldUseInvertedColorScheme: Schema.Boolean;
    readonly inForcedColorsMode: Schema.Boolean;
    readonly prefersReducedTransparency: Schema.Boolean;
    /** Present on macOS: the user asked for shapes or text beside color differences. */
    readonly shouldDifferentiateWithoutColor: Schema.optionalKey<Schema.Boolean>;
    /** Present on macOS and Windows: whether the taskbar, menu bar and tray are dark. */
    readonly shouldUseDarkColorsForSystemIntegratedUI: Schema.optionalKey<Schema.Boolean>;
}>, typeof SewedError>, Schema.Never, never, never>, "sewed/binding/native-theme">;
```

#### `NativeTheme.current`

```ts
const current: Effect.Effect<NativeThemeState, SewedError, MainContext>;
```

#### `NativeTheme.native`

The theme capability for main. The options live in this Layer, not in a separate host, so
`Capability.serve(NativeTheme.capability)` gives a document exactly the rules a main-side call
obeys.

```ts
const native: (options?: NativeThemeOptions) => Layer.Layer<typeof nativeThemeCapability, SewedError, MainContext>;
```

#### `NativeTheme.Options`

What a theme capability may do. Every Layer that carries these options checks before the
platform runs, so a served renderer call meets the same rules a main-side call does.

```ts
interface Options {
  /** Whether callers may change the theme source; observing is always allowed. */
  readonly allowSetSource?: boolean;
}
```

#### `NativeTheme.protocol`

```ts
const protocol: RpcGroup.RpcGroup<Rpc.Rpc<"setSource", Schema.Struct<{
    source: Schema.Literals<readonly ["system", "light", "dark"]>;
}>, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"state", Schema.Void, RpcSchema.Stream<Schema.Struct<{
    readonly source: Schema.Literals<readonly ["system", "light", "dark"]>;
    readonly shouldUseDarkColors: Schema.Boolean;
    readonly shouldUseHighContrastColors: Schema.Boolean;
    readonly shouldUseInvertedColorScheme: Schema.Boolean;
    readonly inForcedColorsMode: Schema.Boolean;
    readonly prefersReducedTransparency: Schema.Boolean;
    /** Present on macOS: the user asked for shapes or text beside color differences. */
    readonly shouldDifferentiateWithoutColor: Schema.optionalKey<Schema.Boolean>;
    /** Present on macOS and Windows: whether the taskbar, menu bar and tray are dark. */
    readonly shouldUseDarkColorsForSystemIntegratedUI: Schema.optionalKey<Schema.Boolean>;
}>, typeof SewedError>, Schema.Never, never, never>>;
```

#### `NativeTheme.setSource`

```ts
const setSource: (source: NativeThemeSource) => Effect.Effect<void, SewedError, MainContext>;
```

#### `NativeTheme.Source`

```ts
const Source: Schema.Literals<readonly ["system", "light", "dark"]>;
type Source = typeof Source.Type;
```

#### `NativeTheme.state`

Replays the current theme and follows native updates; slow observers skip superseded states.

```ts
const state: Stream.Stream<NativeThemeState, SewedError, MainContext>;
```

#### `NativeTheme.State`

```ts
const State: Schema.Struct<{
    readonly source: Schema.Literals<readonly ["system", "light", "dark"]>;
    readonly shouldUseDarkColors: Schema.Boolean;
    readonly shouldUseHighContrastColors: Schema.Boolean;
    readonly shouldUseInvertedColorScheme: Schema.Boolean;
    readonly inForcedColorsMode: Schema.Boolean;
    readonly prefersReducedTransparency: Schema.Boolean;
    /** Present on macOS: the user asked for shapes or text beside color differences. */
    readonly shouldDifferentiateWithoutColor: Schema.optionalKey<Schema.Boolean>;
    /** Present on macOS and Windows: whether the taskbar, menu bar and tray are dark. */
    readonly shouldUseDarkColorsForSystemIntegratedUI: Schema.optionalKey<Schema.Boolean>;
}>;
type State = typeof State.Type;
```

### `Net`

#### `Net.Endpoint`

```ts
const Endpoint: Schema.Struct<{
    readonly address: Schema.String;
    readonly family: Schema.Literals<readonly ["ipv4", "ipv6", "unspec"]>;
}>;
type Endpoint = typeof Endpoint.Type;
```

#### `Net.layer`

Provides `HttpClient` backed by `net.fetch`, or a session's `fetch` when one is given.

```ts
const layer: (options?: Options) => Layer.Layer<HttpClient.HttpClient, SewedError, MainContext>;
```

#### `Net.online`

```ts
const online: Effect.Effect<boolean, SewedError, MainContext>;
```

#### `Net.Options`

```ts
interface Options {
  /** Route requests through this session's cookies, cache, proxy, and interception. */
  readonly session?: SessionHandle;
  /** Skip handlers registered with `Protocol.handle` for this client. */
  readonly bypassCustomProtocolHandlers?: boolean;
}
```

#### `Net.ResolvedHost`

```ts
const ResolvedHost: Schema.Struct<{
    readonly endpoints: Schema.$Array<Schema.Struct<{
        readonly address: Schema.String;
        readonly family: Schema.Literals<readonly ["ipv4", "ipv6", "unspec"]>;
    }>>;
}>;
type ResolvedHost = typeof ResolvedHost.Type;
```

#### `Net.resolveHost`

```ts
const resolveHost: (host: string) => Effect.Effect<NetResolvedHost, SewedError, MainContext>;
```

#### `Net.webSocket`

Opens a WebSocket from the main process through Chromium's network stack, so it follows the
session's proxy, certificates and cookies, where Node's own socket follows none of them. It
resolves once the socket is open and fails `Native` if it cannot open; closing the scope
closes the socket.

```ts
const webSocket: (url: string, options?: WebSocketOptions, session?: SessionHandle) => Effect.Effect<WebSocketHandle, SewedError, MainContext | Scope.Scope>;
```

#### `Net.WebSocketHandle`

An open WebSocket made through Chromium's network stack, owned by the scope that made it.

```ts
interface WebSocketHandle {
  /** Messages as they arrive: text as a string, binary as bytes. Ends when the socket closes. */
  readonly messages: Stream.Stream<string | Uint8Array, SewedError, MainContext>;
  readonly send: (data: string | Uint8Array) => Effect.Effect<void, SewedError, MainContext>;
  /** Resolves with the close code and reason once the socket has closed, by either side. */
  readonly closed: Effect.Effect<WebSocketClose, SewedError, MainContext>;
}
```

### `NetLog`

#### `NetLog.CaptureMode`

```ts
const CaptureMode: Schema.Literals<readonly ["default", "includeSensitive", "everything"]>;
type CaptureMode = typeof CaptureMode.Type;
```

#### `NetLog.Handle`

```ts
interface Handle {
  readonly path: string;
  /** Whether Electron is still writing; false once the scope stopped the log. */
  readonly active: Effect.Effect<boolean, SewedError, MainContext>;
}
```

#### `NetLog.Options`

```ts
const Options: Schema.Struct<{
    readonly captureMode: Schema.optionalKey<Schema.Literals<readonly ["default", "includeSensitive", "everything"]>>;
    readonly maxFileSize: Schema.optionalKey<Schema.Int>;
}>;
type Options = typeof Options.Type;
```

#### `NetLog.record`

Records Chromium's network log to an absolute path for the scope's lifetime. Electron keeps
one log at a time, so a second recording fails with `Limit` until the first scope closes.

```ts
const record: (file: string, options?: NetLogOptions) => Effect.Effect<Handle, SewedError, MainContext | Scope.Scope>;
```

### `Notification`

#### `Notification.Action`

```ts
const Action: Schema.Struct<{
    readonly id: Schema.String;
    readonly text: Schema.String;
}>;
type Action = typeof Action.Type;
```

#### `Notification.Activation`

A Windows toast the user acted on, including one that launched the application: the toast's own
`arguments` string, the action's index when a button was pressed, and what the user typed.

```ts
const Activation: Schema.Struct<{
    readonly type: Schema.String;
    readonly arguments: Schema.String;
    readonly actionIndex: Schema.optionalKey<Schema.Finite>;
    readonly reply: Schema.optionalKey<Schema.String>;
    readonly userInputs: Schema.optionalKey<Schema.$Record<Schema.String, Schema.String>>;
}>;
type Activation = typeof Activation.Type;
```

#### `Notification.activations`

Windows toasts the user acted on, wherever the notification object is: after a restart, after
it was collected, and for the toast that launched the application. Electron keeps one handler,
so one observer at a time receives them.

```ts
const activations: Stream.Stream<NotificationActivation, SewedError, MainContext>;
```

#### `Notification.capability`

The whole notification surface as one capability: `Notification.native` in `@sewed/core/main` provides
it, `Capability.client` reaches it from a document, and `Testing.Notification.memory` stands in
for tests. The surface carries no policy; the options are checked on every call.

```ts
const capability: Capability.Capability<Rpc.Rpc<"show", Schema.Struct<{
    readonly title: Schema.String;
    readonly body: Schema.optionalKey<Schema.String>;
    readonly subtitle: Schema.optionalKey<Schema.String>;
    readonly silent: Schema.optionalKey<Schema.Boolean>;
    readonly urgency: Schema.optionalKey<Schema.Literals<readonly ["normal", "critical", "low"]>>;
    readonly timeout: Schema.optionalKey<Schema.Literals<readonly ["default", "never"]>>;
    readonly icon: Schema.optionalKey<Schema.String>;
    readonly actions: Schema.optionalKey<Schema.NonEmptyArray<Schema.Struct<{
        readonly id: Schema.String;
        readonly text: Schema.String;
    }>>>;
    readonly reply: Schema.optionalKey<Schema.Struct<{
        readonly placeholder: Schema.String;
    }>>;
    readonly closeButtonText: Schema.optionalKey<Schema.String>;
    /** An identifier that survives the notification object, on macOS and Windows. */
    readonly id: Schema.optionalKey<Schema.String>;
    /** Groups notifications in Notification Center and the Action Center. */
    readonly groupId: Schema.optionalKey<Schema.String>;
    /** The header a Windows group is shown under. */
    readonly groupTitle: Schema.optionalKey<Schema.String>;
    /** The name of a sound to play, on macOS. */
    readonly sound: Schema.optionalKey<Schema.String>;
    /** A whole Windows toast as XML, replacing the fields above. */
    readonly toastXml: Schema.optionalKey<Schema.String>;
}>, RpcSchema.Stream<Schema.Union<readonly [Schema.Struct<{
    readonly kind: Schema.Literal<"shown">;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"clicked">;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"action">;
    readonly id: Schema.String;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"replied">;
    readonly text: Schema.String;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"closed">;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"failed">;
    readonly message: Schema.String;
}>]>, typeof SewedError>, Schema.Never, never, never>, "sewed/binding/notification">;
```

#### `Notification.delivered`

The application's notifications still in the macOS Notification Center. An unsigned build is
delivered none, so this answers an empty list there.

```ts
const delivered: Effect.Effect<ReadonlyArray<NotificationDelivered>, SewedError, MainContext>;
```

#### `Notification.Delivered`

A notification still delivered in the macOS Notification Center.

```ts
const Delivered: Schema.Struct<{
    readonly id: Schema.String;
    readonly groupId: Schema.String;
    readonly title: Schema.String;
    readonly subtitle: Schema.String;
    readonly body: Schema.String;
}>;
type Delivered = typeof Delivered.Type;
```

#### `Notification.Event`

```ts
const Event: Schema.Union<readonly [Schema.Struct<{
    readonly kind: Schema.Literal<"shown">;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"clicked">;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"action">;
    readonly id: Schema.String;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"replied">;
    readonly text: Schema.String;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"closed">;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"failed">;
    readonly message: Schema.String;
}>]>;
type Event = typeof Event.Type;
```

#### `Notification.Handle`

```ts
interface Handle {
  /** Finishes when the notification closes or fails; late observers fail with `Closed`. */
  readonly events: Stream.Stream<NotificationEvent, SewedError, MainContext>;
  readonly close: Effect.Effect<void, SewedError, MainContext>;
}
```

#### `Notification.native`

The notification capability for main. The rules live in this Layer, not in a separate host, so
`Capability.serve(Notification.capability)` gives a document exactly the checks a main-side call
obeys.

```ts
const native: () => Layer.Layer<typeof notificationCapability, SewedError, MainContext>;
```

#### `Notification.Options`

```ts
const Options: Schema.Struct<{
    readonly title: Schema.String;
    readonly body: Schema.optionalKey<Schema.String>;
    readonly subtitle: Schema.optionalKey<Schema.String>;
    readonly silent: Schema.optionalKey<Schema.Boolean>;
    readonly urgency: Schema.optionalKey<Schema.Literals<readonly ["normal", "critical", "low"]>>;
    readonly timeout: Schema.optionalKey<Schema.Literals<readonly ["default", "never"]>>;
    readonly icon: Schema.optionalKey<Schema.String>;
    readonly actions: Schema.optionalKey<Schema.NonEmptyArray<Schema.Struct<{
        readonly id: Schema.String;
        readonly text: Schema.String;
    }>>>;
    readonly reply: Schema.optionalKey<Schema.Struct<{
        readonly placeholder: Schema.String;
    }>>;
    readonly closeButtonText: Schema.optionalKey<Schema.String>;
    /** An identifier that survives the notification object, on macOS and Windows. */
    readonly id: Schema.optionalKey<Schema.String>;
    /** Groups notifications in Notification Center and the Action Center. */
    readonly groupId: Schema.optionalKey<Schema.String>;
    /** The header a Windows group is shown under. */
    readonly groupTitle: Schema.optionalKey<Schema.String>;
    /** The name of a sound to play, on macOS. */
    readonly sound: Schema.optionalKey<Schema.String>;
    /** A whole Windows toast as XML, replacing the fields above. */
    readonly toastXml: Schema.optionalKey<Schema.String>;
}>;
type Options = typeof Options.Type;
```

#### `Notification.protocol`

One request is one notification: its stream ends when the notification closes, and interrupting the request closes it.

```ts
const protocol: RpcGroup.RpcGroup<Rpc.Rpc<"show", Schema.Struct<{
    readonly title: Schema.String;
    readonly body: Schema.optionalKey<Schema.String>;
    readonly subtitle: Schema.optionalKey<Schema.String>;
    readonly silent: Schema.optionalKey<Schema.Boolean>;
    readonly urgency: Schema.optionalKey<Schema.Literals<readonly ["normal", "critical", "low"]>>;
    readonly timeout: Schema.optionalKey<Schema.Literals<readonly ["default", "never"]>>;
    readonly icon: Schema.optionalKey<Schema.String>;
    readonly actions: Schema.optionalKey<Schema.NonEmptyArray<Schema.Struct<{
        readonly id: Schema.String;
        readonly text: Schema.String;
    }>>>;
    readonly reply: Schema.optionalKey<Schema.Struct<{
        readonly placeholder: Schema.String;
    }>>;
    readonly closeButtonText: Schema.optionalKey<Schema.String>;
    /** An identifier that survives the notification object, on macOS and Windows. */
    readonly id: Schema.optionalKey<Schema.String>;
    /** Groups notifications in Notification Center and the Action Center. */
    readonly groupId: Schema.optionalKey<Schema.String>;
    /** The header a Windows group is shown under. */
    readonly groupTitle: Schema.optionalKey<Schema.String>;
    /** The name of a sound to play, on macOS. */
    readonly sound: Schema.optionalKey<Schema.String>;
    /** A whole Windows toast as XML, replacing the fields above. */
    readonly toastXml: Schema.optionalKey<Schema.String>;
}>, RpcSchema.Stream<Schema.Union<readonly [Schema.Struct<{
    readonly kind: Schema.Literal<"shown">;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"clicked">;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"action">;
    readonly id: Schema.String;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"replied">;
    readonly text: Schema.String;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"closed">;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"failed">;
    readonly message: Schema.String;
}>]>, typeof SewedError>, Schema.Never, never, never>>;
```

#### `Notification.remove`

Removes delivered notifications from the macOS Notification Center by id.

```ts
const remove: (ids: ReadonlyArray<string>) => Effect.Effect<void, SewedError, MainContext>;
```

#### `Notification.removeAll`

Removes every delivered notification of the application from the macOS Notification Center.

```ts
const removeAll: Effect.Effect<void, SewedError, MainContext>;
```

#### `Notification.removeGroup`

Removes one group's delivered notifications from the macOS Notification Center.

```ts
const removeGroup: (groupId: string) => Effect.Effect<void, SewedError, MainContext>;
```

#### `Notification.show`

Shows a notification for the acquiring scope; closing the scope closes it.

```ts
const show: (options: NotificationOptions) => Effect.Effect<Handle, SewedError, MainContext | Scope.Scope>;
```

#### `Notification.supported`

```ts
const supported: Effect.Effect<boolean, SewedError, MainContext>;
```

#### `Notification.Timeout`

```ts
const Timeout: Schema.Literals<readonly ["default", "never"]>;
type Timeout = typeof Timeout.Type;
```

#### `Notification.Urgency`

```ts
const Urgency: Schema.Literals<readonly ["normal", "critical", "low"]>;
type Urgency = typeof Urgency.Type;
```

### `Paths`

#### `Paths.declare`

Declares absolute application paths set before readiness: every entry is checked, then every declared
directory is created (recursively) before any path is set — `exe` and `module` name files and
are never created — so a declared directory exists once the program starts.

```ts
const declare: (table: Table) => Declaration;
```

#### `Paths.Table`

```ts
type Table = PathTable;
```

### `PowerMonitor`

#### `PowerMonitor.capability`

The whole power surface as one capability: `PowerMonitor.native` in `@sewed/core/main` provides it,
`Capability.client` reaches it from a document, and `Testing.PowerMonitor.memory` stands in for
tests. The surface carries no policy; the idle threshold is checked on every call.

```ts
const capability: Capability.Capability<Rpc.Rpc<"events", Schema.Void, RpcSchema.Stream<Schema.Union<readonly [Schema.Struct<{
    readonly kind: Schema.Literal<"suspend">;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"resume">;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"power-source">;
    readonly onBattery: Schema.Boolean;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"screen">;
    readonly locked: Schema.Boolean;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"user">;
    readonly active: Schema.Boolean;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"shutdown">;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"thermal">;
    readonly state: Schema.Literals<readonly ["unknown", "nominal", "fair", "serious", "critical"]>;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"speed-limit">;
    readonly limit: Schema.Finite;
}>]>, typeof SewedError>, Schema.Never, never, never> | Rpc.Rpc<"state", Schema.Struct<{
    idleThresholdSeconds: Schema.Int;
}>, Schema.Struct<{
    readonly onBattery: Schema.Boolean;
    readonly idleSeconds: Schema.Finite;
    readonly idleState: Schema.Literals<readonly ["active", "idle", "locked", "unknown"]>;
    readonly thermal: Schema.Literals<readonly ["unknown", "nominal", "fair", "serious", "critical"]>;
}>, typeof SewedError, never, never>, "sewed/binding/power-monitor">;
```

#### `PowerMonitor.Event`

```ts
const Event: Schema.Union<readonly [Schema.Struct<{
    readonly kind: Schema.Literal<"suspend">;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"resume">;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"power-source">;
    readonly onBattery: Schema.Boolean;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"screen">;
    readonly locked: Schema.Boolean;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"user">;
    readonly active: Schema.Boolean;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"shutdown">;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"thermal">;
    readonly state: Schema.Literals<readonly ["unknown", "nominal", "fair", "serious", "critical"]>;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"speed-limit">;
    readonly limit: Schema.Finite;
}>]>;
type Event = typeof Event.Type;
```

#### `PowerMonitor.events`

Every observer owns its listeners and a bounded queue; overflow fails that observer with `Limit`.

```ts
const events: Stream.Stream<PowerMonitorEvent, SewedError, MainContext>;
```

#### `PowerMonitor.IdleState`

```ts
const IdleState: Schema.Literals<readonly ["active", "idle", "locked", "unknown"]>;
type IdleState = typeof IdleState.Type;
```

#### `PowerMonitor.IdleThreshold`

```ts
const IdleThreshold: Schema.Int;
```

#### `PowerMonitor.native`

The power capability for main. The rules live in this Layer, not in a separate host, so
`Capability.serve(PowerMonitor.capability)` gives a document exactly the checks a main-side call
obeys.

```ts
const native: () => Layer.Layer<typeof powerMonitorCapability, SewedError, MainContext>;
```

#### `PowerMonitor.protocol`

```ts
const protocol: RpcGroup.RpcGroup<Rpc.Rpc<"events", Schema.Void, RpcSchema.Stream<Schema.Union<readonly [Schema.Struct<{
    readonly kind: Schema.Literal<"suspend">;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"resume">;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"power-source">;
    readonly onBattery: Schema.Boolean;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"screen">;
    readonly locked: Schema.Boolean;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"user">;
    readonly active: Schema.Boolean;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"shutdown">;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"thermal">;
    readonly state: Schema.Literals<readonly ["unknown", "nominal", "fair", "serious", "critical"]>;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"speed-limit">;
    readonly limit: Schema.Finite;
}>]>, typeof SewedError>, Schema.Never, never, never> | Rpc.Rpc<"state", Schema.Struct<{
    idleThresholdSeconds: Schema.Int;
}>, Schema.Struct<{
    readonly onBattery: Schema.Boolean;
    readonly idleSeconds: Schema.Finite;
    readonly idleState: Schema.Literals<readonly ["active", "idle", "locked", "unknown"]>;
    readonly thermal: Schema.Literals<readonly ["unknown", "nominal", "fair", "serious", "critical"]>;
}>, typeof SewedError, never, never>>;
```

#### `PowerMonitor.state`

```ts
const state: (idleThresholdSeconds: number) => Effect.Effect<PowerMonitorState, SewedError, MainContext>;
```

#### `PowerMonitor.State`

```ts
const State: Schema.Struct<{
    readonly onBattery: Schema.Boolean;
    readonly idleSeconds: Schema.Finite;
    readonly idleState: Schema.Literals<readonly ["active", "idle", "locked", "unknown"]>;
    readonly thermal: Schema.Literals<readonly ["unknown", "nominal", "fair", "serious", "critical"]>;
}>;
type State = typeof State.Type;
```

#### `PowerMonitor.ThermalState`

```ts
const ThermalState: Schema.Literals<readonly ["unknown", "nominal", "fair", "serious", "critical"]>;
type ThermalState = typeof ThermalState.Type;
```

### `PowerSaveBlocker`

#### `PowerSaveBlocker.Handle`

```ts
interface Handle {
  readonly kind: PowerSaveBlockerKind;
  /** Whether Electron still holds the block; false once the scope released it. */
  readonly active: Effect.Effect<boolean, SewedError, MainContext>;
}
```

#### `PowerSaveBlocker.hold`

Holds a power save block for the scope's lifetime; closing the scope releases it.

```ts
const hold: (kind: PowerSaveBlockerKind) => Effect.Effect<Handle, SewedError, MainContext | Scope.Scope>;
```

#### `PowerSaveBlocker.Kind`

```ts
const Kind: Schema.Literals<readonly ["prevent-app-suspension", "prevent-display-sleep"]>;
type Kind = typeof Kind.Type;
```

### `Protocol`

#### `Protocol.declare`

Declares privileged schemes, registered in one call before readiness. Electron accepts that
call once per process, so one declaration carries every scheme and a second in the same list
fails `Startup`.

```ts
const declare: (...schemes: ReadonlyArray<Scheme>) => Declaration;
```

#### `Protocol.handle`

```ts
const handle: <E, R>(session: SessionHandle, value: ProtocolScheme, handler: ProtocolHandler<E, R>) => Effect.Effect<void, SewedError, MainContext | R | Scope.Scope>;
```

#### `Protocol.Handler`

```ts
type Handler<E = never, R = never> = (
  request: HttpServerRequest.HttpServerRequest,
) => Effect.Effect<HttpServerResponse.HttpServerResponse, E, R | Scope.Scope>;
```

#### `Protocol.handleWeb`

```ts
const handleWeb: (session: SessionHandle, value: ProtocolScheme, handler: ProtocolWebHandler) => Effect.Effect<void, SewedError, MainContext | Scope.Scope>;
```

#### `Protocol.Privileges`

```ts
const Privileges: Schema.Struct<{
    readonly standard: Schema.optionalKey<Schema.Boolean>;
    readonly secure: Schema.optionalKey<Schema.Boolean>;
    readonly supportFetchAPI: Schema.optionalKey<Schema.Boolean>;
    readonly corsEnabled: Schema.optionalKey<Schema.Boolean>;
    readonly stream: Schema.optionalKey<Schema.Boolean>;
    readonly serviceWorkers: Schema.optionalKey<Schema.Boolean>;
    readonly codeCache: Schema.optionalKey<Schema.Boolean>;
}>;
type Privileges = typeof Privileges.Type;
```

#### `Protocol.Request`

```ts
type Request = HttpServerRequest.HttpServerRequest;
```

#### `Protocol.Response`

```ts
type Response = HttpServerResponse.HttpServerResponse;
```

#### `Protocol.Route`

One route of a file-served scheme: URLs matching `host` and the `path` prefix are served from
the directory `root`, with `index` for a path ending in a slash and `headers` on every response.

```ts
const Route: Schema.Struct<{
    readonly host: Schema.optionalKey<Schema.String>;
    readonly path: Schema.optionalKey<Schema.String>;
    readonly root: Schema.String;
    readonly index: Schema.optionalKey<Schema.String>;
    readonly headers: Schema.optionalKey<Schema.$Record<Schema.String, Schema.String>>;
}>;
type Route = typeof Route.Type;
export type { Route as Route };
```

#### `Protocol.scheme`

Creates an inert protocol definition. Native registration happens in `App.run`.

```ts
const scheme: (name: string, privileges?: Privileges) => Scheme;
```

#### `Protocol.Scheme`

```ts
interface Scheme {
  readonly [schemeIdentity]: true;
}
```

#### `Protocol.SchemeDefinition`

```ts
interface SchemeDefinition {
  readonly name: string;
  readonly privileges: Privileges;
}
```

#### `Protocol.serveFiles`

Serves a scheme from directories on disk with no handler: Chromium streams the files itself,
so no request waits on the main process. A route with a `host` wins over one without, then the
longest `path` prefix; a path outside its route's `root`, a missing file, and any method but
`GET` and `HEAD` fail as a missing file. Scoped: closing the scope stops serving. A scheme has
a handler or routes, not both. Electron marks this experimental.

```ts
const serveFiles: (session: SessionHandle, value: ProtocolScheme, routes: ReadonlyArray<Route>) => Effect.Effect<void, SewedError, MainContext | Scope.Scope>;
```

#### `Protocol.WebHandler`

The web's own request/response shape `handleWeb` takes: no `HttpServerRequest`/
`HttpServerResponse` wrapping, `signal` aborts the same way a registration's teardown or the
native request's own cancellation would tell any other cancellable call, and a thrown or
rejected answer fails the request the way a `Handler`'s own failure does.

```ts
type WebHandler = (
  request: globalThis.Request,
) => globalThis.Response | Promise<globalThis.Response>;
```

### `PushNotifications`

#### `PushNotifications.notifications`

Received APNS payloads as JSON; each observer owns its listener and a queue of 128 payloads.

```ts
const notifications: Stream.Stream<Schema.Json, SewedError, MainContext>;
```

#### `PushNotifications.register`

Registers with APNS and returns the device token; macOS only, `Native` elsewhere.

```ts
const register: Effect.Effect<string, SewedError, MainContext>;
```

#### `PushNotifications.unregister`

```ts
const unregister: Effect.Effect<void, SewedError, MainContext>;
```

### `SafeStorage`

#### `SafeStorage.allowPlainText`

Linux only: lets the in-memory `basic_text` backend serve encryption when no OS keyring exists; a no-op elsewhere.

```ts
const allowPlainText: Effect.Effect<void, SewedError, MainContext>;
```

#### `SafeStorage.asyncAvailable`

Whether the asynchronous operations can encrypt. They reach the operating system's keystore
without blocking the main process, which the synchronous ones do while a keychain prompt is up.

```ts
const asyncAvailable: Effect.Effect<boolean, SewedError, MainContext>;
```

#### `SafeStorage.availability`

```ts
const availability: Effect.Effect<SafeStorageAvailability, SewedError, MainContext>;
```

#### `SafeStorage.Availability`

```ts
const Availability: Schema.Struct<{
    readonly available: Schema.Boolean;
    readonly backend: Schema.String;
}>;
type Availability = typeof Availability.Type;
```

#### `SafeStorage.decrypt`

```ts
const decrypt: (sealed: SafeStorageSealed) => Effect.Effect<Redacted.Redacted<string>, SewedError, MainContext>;
```

#### `SafeStorage.decryptAsync`

`decrypt` without blocking the main process. `shouldReEncrypt` says the keystore's key has
rotated and the value should be sealed again.

```ts
const decryptAsync: (sealed: SafeStorageSealed) => Effect.Effect<{
    readonly value: Redacted.Redacted<string>;
    readonly shouldReEncrypt: boolean;
}, SewedError, MainContext>;
```

#### `SafeStorage.encrypt`

Encrypts with the OS keystore; the plaintext never leaves its `Redacted` wrapper except here.

```ts
const encrypt: (value: Redacted.Redacted<string>) => Effect.Effect<SafeStorageSealed, SewedError, MainContext>;
```

#### `SafeStorage.encryptAsync`

`encrypt` without blocking the main process.

```ts
const encryptAsync: (value: Redacted.Redacted<string>) => Effect.Effect<SafeStorageSealed, SewedError, MainContext>;
```

#### `SafeStorage.Sealed`

Ciphertext with the backend that produced it, so stored secrets stay attributable across OS changes.

```ts
const Sealed: Schema.Struct<{
    readonly version: Schema.Literal<1>;
    readonly backend: Schema.String;
    readonly bytes: Bytes;
}>;
type Sealed = typeof Sealed.Type;
```

### `Screen`

#### `Screen.Bounds`

```ts
const Bounds: Schema.Struct<{
    readonly x: Schema.Finite;
    readonly y: Schema.Finite;
    readonly width: Schema.Finite;
    readonly height: Schema.Finite;
}>;
type Bounds = typeof Bounds.Type;
```

#### `Screen.Change`

```ts
const Change: Schema.Union<readonly [Schema.Struct<{
    readonly kind: Schema.Literal<"added">;
    readonly display: Schema.Struct<{
        readonly id: Schema.Finite;
        readonly label: Schema.String;
        readonly bounds: Schema.Struct<{
            readonly x: Schema.Finite;
            readonly y: Schema.Finite;
            readonly width: Schema.Finite;
            readonly height: Schema.Finite;
        }>;
        readonly workArea: Schema.Struct<{
            readonly x: Schema.Finite;
            readonly y: Schema.Finite;
            readonly width: Schema.Finite;
            readonly height: Schema.Finite;
        }>;
        readonly scaleFactor: Schema.Finite;
        readonly rotation: Schema.Finite;
        readonly internal: Schema.Boolean;
    }>;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"removed">;
    readonly display: Schema.Struct<{
        readonly id: Schema.Finite;
        readonly label: Schema.String;
        readonly bounds: Schema.Struct<{
            readonly x: Schema.Finite;
            readonly y: Schema.Finite;
            readonly width: Schema.Finite;
            readonly height: Schema.Finite;
        }>;
        readonly workArea: Schema.Struct<{
            readonly x: Schema.Finite;
            readonly y: Schema.Finite;
            readonly width: Schema.Finite;
            readonly height: Schema.Finite;
        }>;
        readonly scaleFactor: Schema.Finite;
        readonly rotation: Schema.Finite;
        readonly internal: Schema.Boolean;
    }>;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"metrics">;
    readonly display: Schema.Struct<{
        readonly id: Schema.Finite;
        readonly label: Schema.String;
        readonly bounds: Schema.Struct<{
            readonly x: Schema.Finite;
            readonly y: Schema.Finite;
            readonly width: Schema.Finite;
            readonly height: Schema.Finite;
        }>;
        readonly workArea: Schema.Struct<{
            readonly x: Schema.Finite;
            readonly y: Schema.Finite;
            readonly width: Schema.Finite;
            readonly height: Schema.Finite;
        }>;
        readonly scaleFactor: Schema.Finite;
        readonly rotation: Schema.Finite;
        readonly internal: Schema.Boolean;
    }>;
    readonly metrics: Schema.$Array<Schema.String>;
}>]>;
type Change = typeof Change.Type;
```

#### `Screen.changes`

```ts
const changes: Stream.Stream<ScreenChange, SewedError, MainContext>;
```

#### `Screen.cursor`

```ts
const cursor: Effect.Effect<ScreenPoint, SewedError, MainContext>;
```

#### `Screen.dipToScreenPoint`

Converts a point in device-independent pixels to the screen's physical pixels, on Linux and
Windows, where the two differ on a scaled display.

```ts
const dipToScreenPoint: (point: ScreenPoint) => Effect.Effect<{
    readonly x: number;
    readonly y: number;
}, SewedError, MainContext>;
```

#### `Screen.dipToScreenRect`

Converts a rectangle in device-independent pixels to the screen's physical pixels, on Windows.

```ts
const dipToScreenRect: (bounds: ScreenBounds) => Effect.Effect<{
    readonly x: number;
    readonly y: number;
    readonly width: number;
    readonly height: number;
}, SewedError, MainContext>;
```

#### `Screen.Display`

```ts
const Display: Schema.Struct<{
    readonly id: Schema.Finite;
    readonly label: Schema.String;
    readonly bounds: Schema.Struct<{
        readonly x: Schema.Finite;
        readonly y: Schema.Finite;
        readonly width: Schema.Finite;
        readonly height: Schema.Finite;
    }>;
    readonly workArea: Schema.Struct<{
        readonly x: Schema.Finite;
        readonly y: Schema.Finite;
        readonly width: Schema.Finite;
        readonly height: Schema.Finite;
    }>;
    readonly scaleFactor: Schema.Finite;
    readonly rotation: Schema.Finite;
    readonly internal: Schema.Boolean;
}>;
type Display = typeof Display.Type;
```

#### `Screen.displays`

```ts
const displays: Effect.Effect<ReadonlyArray<ScreenDisplay>, SewedError, MainContext>;
```

#### `Screen.matching`

```ts
const matching: (bounds: ScreenBounds) => Effect.Effect<{
    readonly id: number;
    readonly label: string;
    readonly bounds: {
        readonly x: number;
        readonly y: number;
        readonly width: number;
        readonly height: number;
    };
    readonly workArea: {
        readonly x: number;
        readonly y: number;
        readonly width: number;
        readonly height: number;
    };
    readonly scaleFactor: number;
    readonly rotation: number;
    readonly internal: boolean;
}, SewedError, MainContext>;
```

#### `Screen.nearest`

```ts
const nearest: (point: ScreenPoint) => Effect.Effect<{
    readonly id: number;
    readonly label: string;
    readonly bounds: {
        readonly x: number;
        readonly y: number;
        readonly width: number;
        readonly height: number;
    };
    readonly workArea: {
        readonly x: number;
        readonly y: number;
        readonly width: number;
        readonly height: number;
    };
    readonly scaleFactor: number;
    readonly rotation: number;
    readonly internal: boolean;
}, SewedError, MainContext>;
```

#### `Screen.Point`

```ts
const Point: Schema.Struct<{
    readonly x: Schema.Finite;
    readonly y: Schema.Finite;
}>;
type Point = typeof Point.Type;
```

#### `Screen.primary`

```ts
const primary: Effect.Effect<{
    readonly id: number;
    readonly label: string;
    readonly bounds: {
        readonly x: number;
        readonly y: number;
        readonly width: number;
        readonly height: number;
    };
    readonly workArea: {
        readonly x: number;
        readonly y: number;
        readonly width: number;
        readonly height: number;
    };
    readonly scaleFactor: number;
    readonly rotation: number;
    readonly internal: boolean;
}, SewedError, MainContext>;
```

#### `Screen.screenToDipPoint`

Converts a point in the screen's physical pixels to device-independent pixels.

```ts
const screenToDipPoint: (point: ScreenPoint) => Effect.Effect<{
    readonly x: number;
    readonly y: number;
}, SewedError, MainContext>;
```

#### `Screen.screenToDipRect`

Converts a rectangle in the screen's physical pixels to device-independent pixels, on Windows.

```ts
const screenToDipRect: (bounds: ScreenBounds) => Effect.Effect<{
    readonly x: number;
    readonly y: number;
    readonly width: number;
    readonly height: number;
}, SewedError, MainContext>;
```

### `Session`

Choose a partition before opening the window. Windows in the same partition share browsing state. Use different partitions when accounts need separate cookies.

#### `Session.Cookies`

```ts
interface Handle {
  readonly get: (filter?: Filter) => Effect.Effect<ReadonlyArray<Cookie>, SewedError, MainContext>;
  readonly set: (details: Details) => Effect.Effect<void, SewedError, MainContext>;
  readonly remove: (url: string, name: string) => Effect.Effect<void, SewedError, MainContext>;
  readonly flush: Effect.Effect<void, SewedError, MainContext>;
  /** Every observer owns its listener and a queue of 128 changes; overflow fails it with `Limit`. */
  readonly changes: Stream.Stream<Change, SewedError, MainContext>;
}
export type { Handle as Cookies };
```

#### `Session.defaultSession`

```ts
const defaultSession: Effect.Effect<Handle, SewedError, MainContext>;
```

#### `Session.fromPartition`

Selects a native browser session by kind and name. Every session query, setting, observer, and
policy door lives on the returned handle.

```ts
const fromPartition: (partition: NativePartition) => Effect.Effect<Handle, SewedError, MainContext>;
```

#### `Session.fromPath`

A persistent session stored at an absolute directory of the application's choosing, instead of
under the user data directory by partition name. `cache: false` keeps its HTTP cache off disk.

```ts
const fromPath: (directory: string, options?: {
    readonly cache?: boolean;
}) => Effect.Effect<Handle, SewedError, MainContext>;
```

#### `Session.Handle`

A selected browser session. The identity brand prevents structural fabrication; every session
operation lives on this handle, matching windows and web contents.

```ts
interface Handle extends SessionIdentity {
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
```

#### `Session.Partition`

A browser partition selected by a Sewed caller.

```ts
const Partition: Schema.Struct<{
    readonly kind: Schema.Literals<readonly ["memory", "persistent"]>;
    readonly name: Schema.String;
    /**
     * `raw` hands the native runtime `name` unchanged (`persist:`-prefixed for a persistent
     * partition), for an application that already has users under a native partition name. Omitted
     * or `"hashed"` keeps the default `sewed-v1-<sha256>` mapping.
     */
    readonly mapping: Schema.optionalKey<Schema.Literals<readonly ["hashed", "raw"]>>;
}>;
type Partition = typeof Partition.Type;
export type { Partition as Partition };
```

#### `Session.ServiceWorkers`

```ts
interface ServiceWorkers {
  readonly running: Effect.Effect<ReadonlyArray<Info>, SewedError, MainContext>;
  /** One worker by its version id, or `null` when no worker has it. */
  readonly info: (versionId: number) => Effect.Effect<Info | null, SewedError, MainContext>;
  /**
   * Starts the worker registered for a scope, or answers the one already running, as its version
   * id, scope and script. Electron marks this experimental.
   */
  readonly start: (scope: string) => Effect.Effect<Started, SewedError, MainContext>;
  /**
   * Keeps a running worker from being stopped for idleness, for the scope's lifetime. Fails
   * `Protocol` for a version id no running worker has. Electron marks this experimental.
   */
  readonly keepAlive: (
    versionId: number,
  ) => Effect.Effect<void, SewedError, MainContext | Scope.Scope>;
  /** Every observer owns its listeners and a queue of 128 events; overflow fails it with `Limit`. */
  readonly events: Stream.Stream<Event, SewedError, MainContext>;
}
```

#### `Session.SpellChecker`

```ts
interface SpellChecker {
  readonly enabled: boolean;
  readonly languages: ReadonlyArray<string>;
  readonly available: ReadonlyArray<string>;
}
```

### `Shell`

#### `Shell.capability`

The whole shell surface as one capability: `Shell.native` in `@sewed/core/main` carries the policy,
`Capability.client` reaches it from a document, and `Testing.Shell.memory` stands in for tests.

```ts
const capability: Capability.Capability<Rpc.Rpc<"beep", Schema.Struct<{}>, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"openExternal", Schema.Struct<{
    url: Schema.String;
}>, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"openPath", Schema.Struct<{
    path: Schema.String;
}>, Schema.Struct<{
    readonly opened: Schema.Boolean;
    readonly message: Schema.String;
}>, typeof SewedError, never, never> | Rpc.Rpc<"showItemInFolder", Schema.Struct<{
    path: Schema.String;
}>, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"trashItem", Schema.Struct<{
    path: Schema.String;
}>, Schema.Void, typeof SewedError, never, never>, "sewed/binding/shell">;
```

#### `Shell.Grants`

The path a scope has admitted, on top of whatever roots `Shell.native` was configured with.
`allow` grants one absolute path — a file, or a directory and everything under it — under the
same containment rule a configured root already uses, for as long as the caller's scope stays
open; closing the scope withdraws it, unless another open scope granted the same path too.

This is a plain, inert service declaration: it carries no Electron and no `node:` import, so it
is fine to declare here alongside {@link capability}, in a module every runtime can import. What
is privileged is a Layer that can ever produce a live instance of it — only `Shell.native` (in
`@sewed/core/main`) and `Testing.Shell.memory` build one, each from the very `operations` call that
checks every shell operation, so a grant is never a second, drifting copy of the containment
rule. `Grants` is a separate service from {@link capability}: `Capability.serve` only ever serves
a capability's own protocol, so a document bound to the shell has no route to widen its own
policy — only main code holding this service can.

```ts
class Grants extends Grants_base {}
```

#### `Shell.native`

The shell capability for main, and the scoped grant beside it. The policy lives in this Layer,
not in a separate host, so `Capability.serve(Shell.capability)` gives a document exactly the
rules a main-side call obeys — `Shell.Grants` carries no RPC of its own, so a served document has
no route to it. Both services come from the one `ShellPolicy.operations` call below, so a path
`Shell.Grants["allow"]` admits is the very root `allowedPath` already consults, not a second copy
of the containment rule.

```ts
const native: (options: ShellOptions) => Layer.Layer<typeof shellCapability | ShellGrants, SewedError, MainContext>;
```

#### `Shell.OpenResult`

```ts
const OpenResult: Schema.Struct<{
    readonly opened: Schema.Boolean;
    readonly message: Schema.String;
}>;
type OpenResult = typeof OpenResult.Type;
```

#### `Shell.Options`

What a shell capability may reach. Every Layer that carries these options checks both before
the platform runs, so a served renderer call meets the same rules a main-side call does.

```ts
interface Options {
  /** Origins, documents, mail recipients, and match patterns `openExternal` may open. */
  readonly policy: Policy;
  /** Absolute directories whose contents `openPath`, `showItemInFolder`, and `trashItem` may touch. */
  readonly paths?: ReadonlyArray<string>;
}
```

#### `Shell.Policy`

Origins, documents, exact mail recipients, and match patterns that `openExternal` may reach;
nothing else opens. A pattern is the same `WebRequest.Pattern` navigation rules use: a wildcard
scheme, host, and path — `*`, `*`, `/*` — matches every http or https URL. Because
`openExternal` hands the URL straight to the operating system, a pattern's scheme is checked
again on top of its own syntax: the shell refuses `<all_urls>` and any scheme other than `*`,
`http`, `https`, or one `App.run` registers as standard. `file` is not a pattern scheme: a
pattern's path is matched against the URL as written, so a percent-encoded separator reaches it
undecoded and could grant a traversal a real path check would refuse. A local file goes through
`openPath` or `showItemInFolder` with a configured root instead, or an exact `document` rule
that compares one whole URL rather than matching a wildcard against it.

```ts
const Policy: Schema.$Array<Schema.Union<readonly [Schema.Struct<{
    readonly kind: Schema.Literal<"origin">;
    readonly origin: Schema.String;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"document">;
    readonly url: Schema.String;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"mailto">;
    readonly address: Schema.String;
}>, Schema.String]>>;
type Policy = typeof Policy.Type;
```

#### `Shell.protocol`

```ts
const protocol: RpcGroup.RpcGroup<Rpc.Rpc<"beep", Schema.Struct<{}>, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"openExternal", Schema.Struct<{
    url: Schema.String;
}>, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"openPath", Schema.Struct<{
    path: Schema.String;
}>, Schema.Struct<{
    readonly opened: Schema.Boolean;
    readonly message: Schema.String;
}>, typeof SewedError, never, never> | Rpc.Rpc<"showItemInFolder", Schema.Struct<{
    path: Schema.String;
}>, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"trashItem", Schema.Struct<{
    path: Schema.String;
}>, Schema.Void, typeof SewedError, never, never>>;
```

#### `Shell.readShortcutLink`

Reads a Windows shortcut. Main-only and outside the shell policy, which governs what a document
may ask for: main names the path itself.

```ts
const readShortcutLink: (target: string) => Effect.Effect<ShellShortcut, SewedError, MainContext>;
```

#### `Shell.Shortcut`

A Windows `.lnk` shortcut.

```ts
const Shortcut: Schema.Struct<{
    readonly target: Schema.String;
    readonly cwd: Schema.optionalKey<Schema.String>;
    readonly args: Schema.optionalKey<Schema.String>;
    readonly description: Schema.optionalKey<Schema.String>;
    readonly icon: Schema.optionalKey<Schema.String>;
    readonly iconIndex: Schema.optionalKey<Schema.Int>;
    readonly appUserModelId: Schema.optionalKey<Schema.String>;
    readonly toastActivatorClsid: Schema.optionalKey<Schema.String>;
}>;
type Shortcut = typeof Shortcut.Type;
```

#### `Shell.writeShortcutLink`

Creates, updates or replaces a Windows shortcut; `create` is the default.

```ts
const writeShortcutLink: (target: string, shortcut: ShellShortcut, mode?: "create" | "update" | "replace") => Effect.Effect<void, SewedError, MainContext>;
```

### `SystemPreferences`

#### `SystemPreferences.accentColor`

```ts
const accentColor: Effect.Effect<string, SewedError, MainContext>;
```

#### `SystemPreferences.animation`

```ts
const animation: Effect.Effect<SystemPreferencesAnimation, SewedError, MainContext>;
```

#### `SystemPreferences.Animation`

```ts
const Animation: Schema.Struct<{
    readonly shouldRenderRichAnimation: Schema.Boolean;
    readonly scrollAnimationsEnabledBySystem: Schema.Boolean;
    readonly prefersReducedMotion: Schema.Boolean;
}>;
type Animation = typeof Animation.Type;
```

#### `SystemPreferences.appearance`

```ts
const appearance: Effect.Effect<SystemPreferencesAppearance, SewedError, MainContext>;
```

#### `SystemPreferences.Appearance`

```ts
const Appearance: Schema.Literals<readonly ["dark", "light", "unknown"]>;
type Appearance = typeof Appearance.Type;
```

#### `SystemPreferences.askForMediaAccess`

```ts
const askForMediaAccess: (kind: Exclude<SystemPreferencesMediaKind, "screen">) => Effect.Effect<boolean, SewedError, MainContext>;
```

#### `SystemPreferences.canPromptTouchId`

Whether this Mac can ask for Touch ID.

```ts
const canPromptTouchId: Effect.Effect<boolean, SewedError, MainContext>;
```

#### `SystemPreferences.CenterNotification`

A macOS notification center message; `userInfo` is `null` when it is not JSON.

```ts
const CenterNotification: Schema.Struct<{
    readonly event: Schema.String;
    readonly userInfo: Schema.Codec<Schema.Json, Schema.Json, never, never>;
    readonly object: Schema.String;
}>;
type CenterNotification = typeof CenterNotification.Type;
```

#### `SystemPreferences.Change`

```ts
const Change: Schema.Union<readonly [Schema.Struct<{
    readonly kind: Schema.Literal<"accent-color">;
    readonly color: Schema.String;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"color">;
}>]>;
type Change = typeof Change.Type;
```

#### `SystemPreferences.changes`

Accent and theme color changes; each observer owns its listeners and a queue of 128 changes.

```ts
const changes: Stream.Stream<SystemPreferencesChange, SewedError, MainContext>;
```

#### `SystemPreferences.color`

```ts
const color: (name: string) => Effect.Effect<string, SewedError, MainContext>;
```

#### `SystemPreferences.ColorName`

A Windows or macOS system color name; Electron validates the name itself.

```ts
const ColorName: Schema.String;
```

#### `SystemPreferences.Defaults`

Values registered as defaults in the macOS user defaults.

```ts
const Defaults: Schema.$Record<Schema.String, Schema.Union<readonly [Schema.String, Schema.Boolean, Schema.Finite]>>;
type Defaults = typeof Defaults.Type;
```

#### `SystemPreferences.mediaAccess`

```ts
const mediaAccess: (kind: SystemPreferencesMediaKind) => Effect.Effect<SystemPreferencesMediaAccess, SewedError, MainContext>;
```

#### `SystemPreferences.MediaAccess`

```ts
const MediaAccess: Schema.Literals<readonly ["not-determined", "granted", "denied", "restricted", "unknown"]>;
type MediaAccess = typeof MediaAccess.Type;
```

#### `SystemPreferences.MediaKind`

```ts
const MediaKind: Schema.Literals<readonly ["microphone", "camera", "screen"]>;
type MediaKind = typeof MediaKind.Type;
```

#### `SystemPreferences.NotificationCenter`

Which macOS notification center: between applications, inside this one, or the workspace's.

```ts
const NotificationCenter: Schema.Literals<readonly ["distributed", "local", "workspace"]>;
type NotificationCenter = typeof NotificationCenter.Type;
```

#### `SystemPreferences.notifications`

Messages posted to a macOS notification center under one name, or under every name with
`null`. Each observer holds its own subscription.

```ts
const notifications: (center: SystemPreferencesNotificationCenter, event: string | null) => Stream.Stream<SystemPreferencesCenterNotification, SewedError, MainContext>;
```

#### `SystemPreferences.postNotification`

Posts a message to a macOS notification center. `deliverImmediately` applies to the distributed
center, which otherwise waits for the receiving application to be active.

```ts
const postNotification: (center: SystemPreferencesNotificationCenter, event: string, userInfo?: Record<string, Schema.Json>, deliverImmediately?: boolean) => Effect.Effect<void, SewedError, MainContext>;
```

#### `SystemPreferences.promptTouchId`

Asks the user to authenticate with Touch ID, showing `reason`. Succeeds when they do and fails
`Native` when they cancel or cannot.

```ts
const promptTouchId: (reason: string) => Effect.Effect<void, SewedError, MainContext>;
```

#### `SystemPreferences.registerDefaults`

Registers fallback values in the macOS user defaults, used until a key is set.

```ts
const registerDefaults: (defaults: SystemPreferencesDefaults) => Effect.Effect<void, SewedError, MainContext>;
```

#### `SystemPreferences.removeUserDefault`

Removes a key from the macOS user defaults, restoring its registered or global value.

```ts
const removeUserDefault: (key: string) => Effect.Effect<void, SewedError, MainContext>;
```

#### `SystemPreferences.setUserDefault`

Sets a key of the macOS user defaults to a value of a stated type.

```ts
const setUserDefault: (key: string, entry: UserDefault) => Effect.Effect<void, SewedError, MainContext>;
```

#### `SystemPreferences.swipeTrackingFromScrollEvents`

Whether the user enabled swiping between pages with a scroll gesture, on macOS.

```ts
const swipeTrackingFromScrollEvents: Effect.Effect<boolean, SewedError, MainContext>;
```

#### `SystemPreferences.systemColor`

```ts
const systemColor: (name: SystemPreferencesSystemColor) => Effect.Effect<string, SewedError, MainContext>;
```

#### `SystemPreferences.SystemColor`

```ts
const SystemColor: Schema.Literals<readonly ["blue", "brown", "gray", "green", "orange", "pink", "purple", "red", "yellow"]>;
type SystemColor = typeof SystemColor.Type;
```

#### `SystemPreferences.trustedAccessibilityClient`

Whether the application is trusted to use the macOS accessibility API; with `prompt`, macOS
asks the user to grant it when it is not.

```ts
const trustedAccessibilityClient: (prompt?: boolean) => Effect.Effect<boolean, SewedError, MainContext>;
```

#### `SystemPreferences.userDefault`

Reads a key of the macOS user defaults as the given type. What comes back is checked against
that type, so a key stored as something else fails `Protocol` and is never a mistyped value.

```ts
const userDefault: (key: string, type: UserDefaultType) => Effect.Effect<UserDefault, SewedError, MainContext>;
```

### `TouchBar`

#### `TouchBar.Handle`

```ts
interface Handle {
  /** Replaces the window's touch bar; macOS only, `Native` elsewhere. */
  readonly set: (options: TouchBarOptions) => Effect.Effect<void, SewedError, MainContext>;
  readonly clear: Effect.Effect<void, SewedError, MainContext>;
  /** Interactions with the current bar; each observer owns a queue of 128 events. */
  readonly interactions: Stream.Stream<TouchBarInteraction, SewedError, MainContext>;
}
```

#### `TouchBar.Interaction`

```ts
const Interaction: Schema.Union<readonly [Schema.Struct<{
    readonly kind: Schema.Literal<"click">;
    readonly id: Schema.String;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"slider">;
    readonly id: Schema.String;
    readonly value: Schema.Finite;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"segment">;
    readonly id: Schema.String;
    readonly index: Schema.Int;
    readonly selected: Schema.Boolean;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"color">;
    readonly id: Schema.String;
    readonly color: Schema.String;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"scrubber">;
    readonly id: Schema.String;
    readonly index: Schema.Int;
    readonly change: Schema.Literals<readonly ["select", "highlight"]>;
}>]>;
type Interaction = typeof Interaction.Type;
```

#### `TouchBar.Item`

```ts
type Item = Button | Label | Spacer | Slider | SegmentedControl | ColorPicker | Popover | Group | Scrubber | OtherItemsProxy;
const ItemSchema: Schema.Codec<Item>;
export { ItemSchema as Item };
```

#### `TouchBar.make`

```ts
const make: (native: BaseWindow, isClosed: () => boolean, closed: Deferred.Deferred<void>) => Handle;
```

#### `TouchBar.Options`

A whole touch bar: item ids are unique across nested popovers and groups.

```ts
const Options: Schema.Struct<{
    readonly items: Schema.$Array<Schema.Codec<Item, Item, never, never>>;
    readonly escapeItem: Schema.optionalKey<Schema.Codec<Item, Item, never, never>>;
}>;
type Options = typeof Options.Type;
```

### `Tray`

#### `Tray.Balloon`

A Windows notification balloon attached to the tray icon.

```ts
const Balloon: Schema.Struct<{
    readonly title: Schema.String;
    readonly content: Schema.String;
    readonly icon: Schema.optionalKey<Schema.Union<readonly [Schema.String, Binary.Bytes, Schema.Struct<{
        readonly representations: Schema.NonEmptyArray<Schema.Struct<{
            readonly scaleFactor: Schema.Finite;
            readonly bytes: Binary.Bytes;
        }>>;
    }>]>>;
    readonly iconType: Schema.optionalKey<Schema.Literals<readonly ["none", "info", "warning", "error", "custom"]>>;
    readonly largeIcon: Schema.optionalKey<Schema.Boolean>;
    readonly noSound: Schema.optionalKey<Schema.Boolean>;
    readonly respectQuietTime: Schema.optionalKey<Schema.Boolean>;
}>;
type Balloon = typeof Balloon.Type;
```

#### `Tray.Event`

```ts
const Event: Schema.Union<readonly [Schema.Struct<{
    readonly kind: Schema.Literal<"click">;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"right-click">;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"double-click">;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"menu-selection">;
    readonly selection: Schema.Union<readonly [Schema.Struct<{
        readonly kind: Schema.Literal<"command">;
        readonly id: Schema.String;
    }>, Schema.Struct<{
        readonly kind: Schema.Literal<"checkbox">;
        readonly id: Schema.String;
        readonly checked: Schema.Boolean;
    }>, Schema.Struct<{
        readonly kind: Schema.Literal<"radio">;
        readonly id: Schema.String;
    }>]>;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"middle-click">;
}>, Schema.Struct<{
    readonly kind: Schema.Literals<readonly ["mouse-enter", "mouse-leave", "mouse-move", "mouse-down", "mouse-up"]>;
    readonly x: Schema.Finite;
    readonly y: Schema.Finite;
}>, Schema.Struct<{
    readonly kind: Schema.Literals<readonly ["balloon-show", "balloon-click", "balloon-closed"]>;
}>, Schema.Struct<{
    readonly kind: Schema.Literals<readonly ["drag-enter", "drag-leave", "drag-end", "drop"]>;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"drop-files">;
    readonly files: Schema.$Array<Schema.String>;
}>, Schema.Struct<{
    readonly kind: Schema.Literal<"drop-text">;
    readonly text: Schema.String;
}>]>;
type Event = typeof Event.Type;
```

#### `Tray.Handle`

```ts
interface Handle {
  readonly id: string;
  readonly events: Stream.Stream<TrayEvent, SewedError, MainContext>;
  readonly setToolTip: (tooltip: string) => Effect.Effect<void, SewedError, MainContext>;
  /** A path, encoded bytes, or multi-resolution `Image.Source`; `template` mirrors `Options`. */
  readonly setImage: (
    icon: ImageSource,
    options?: {
      readonly template?: boolean;
    },
  ) => Effect.Effect<void, SewedError, MainContext>;
  readonly setMenu: (menu: TrayMenuOptions) => Effect.Effect<void, SewedError, MainContext>;
  /** Shows a Windows balloon on the icon; `Native` elsewhere. */
  readonly displayBalloon: (balloon: TrayBalloon) => Effect.Effect<void, SewedError, MainContext>;
  readonly removeBalloon: Effect.Effect<void, SewedError, MainContext>;
  /** Pops the tray's menu up now, on macOS and Windows; `position` applies on Windows. */
  readonly popUpMenu: (position?: {
    readonly x: number;
    readonly y: number;
  }) => Effect.Effect<void, SewedError, MainContext>;
  readonly closeMenu: Effect.Effect<void, SewedError, MainContext>;
  /** The icon's stable identifier where the platform has one, on macOS and Windows. */
  readonly guid: Effect.Effect<string | null, SewedError, MainContext>;
  /** Makes every click report at once instead of waiting to see if it is a double click, on macOS. */
  readonly setIgnoreDoubleClickEvents: (
    ignore: boolean,
  ) => Effect.Effect<void, SewedError, MainContext>;
  readonly ignoreDoubleClickEvents: Effect.Effect<boolean, SewedError, MainContext>;
  /** The image shown while the icon is pressed, on macOS. */
  readonly setPressedImage: (icon: ImageSource) => Effect.Effect<void, SewedError, MainContext>;
}
```

#### `Tray.make`

```ts
const make: (options: TrayOptions) => Effect.Effect<Handle, SewedError, MainContext | Scope.Scope>;
```

#### `Tray.MenuOptions`

```ts
const MenuOptions: Schema.Codec<MenuOptionsValue>;
type MenuOptions = MenuOptionsValue;
```

#### `Tray.Options`

```ts
const Options: Schema.Struct<{
    /** A path, encoded bytes, or multi-resolution `Image.Source`. */
    readonly icon: Schema.Union<readonly [Schema.String, Binary.Bytes, Schema.Struct<{
        readonly representations: Schema.NonEmptyArray<Schema.Struct<{
            readonly scaleFactor: Schema.Finite;
            readonly bytes: Binary.Bytes;
        }>>;
    }>]>;
    /**
     * Calls the native image's own `setTemplateImage(true)` — macOS semantics (a monochrome image
     * the system tints for light and dark menu bars) and a probed no-op elsewhere: `isTemplateImage`
     * stays `false` on Linux.
     */
    readonly template: Schema.optionalKey<Schema.Boolean>;
    readonly tooltip: Schema.optionalKey<Schema.String>;
    readonly menu: Schema.optionalKey<Schema.Codec<MenuOptionsValue, MenuOptionsValue, never, never>>;
}>;
type Options = typeof Options.Type;
```

### `Utility`

#### `Utility.Definition`

```ts
interface Definition<Rpcs extends Rpc.Any, Keys extends string = never> {
  readonly protocol: RpcGroup.RpcGroup<Rpcs>;
  readonly [definitionType]: {
    readonly rpcs: (rpc: Rpcs) => Rpcs;
    readonly keys: Keys;
  };
}
```

#### `Utility.entry`

Types the entry from the utility module without importing it into main.

```ts
function entry<Rpcs extends Rpc.Any>(
  url: URL,
  protocol: RpcGroup.RpcGroup<Rpcs>,
): Entry<Rpcs, never>;
function entry<Rpcs extends Rpc.Any, Keys extends string>(
  url: URL,
  protocol: RpcGroup.RpcGroup<Rpcs>,
  options: {
    readonly bindings: ReadonlyArray<Declaration<Keys>>;
  },
): Entry<Rpcs, Keys>;
function entry<
  Module extends {
    readonly default: unknown;
  },
>(
  url: URL,
  protocol: RpcGroup.RpcGroup<DefinitionRpcs<Module["default"]>>,
): Entry<DefinitionRpcs<Module["default"]>, DefinitionKeys<Module["default"]>>;
```

#### `Utility.Entry`

The entry's declared dependency keys. Defaults to `never` (no dependencies), so `Utility.spawn`
checks bindings at compile time by default.

```ts
interface Entry<Rpcs extends Rpc.Any, Keys extends string = never> {
  readonly url: URL;
  readonly protocol: RpcGroup.RpcGroup<Rpcs>;
  readonly bindings: ReadonlyArray<Declaration<Keys>>;
}
```

#### `Utility.Handle`

```ts
interface Handle<Rpcs extends Rpc.Any> extends Owner<Rpcs> {
  readonly processId: number;
  readonly shutdown: Effect.Effect<void, SewedError, MainContext>;
  readonly terminate: Effect.Effect<void, SewedError, MainContext>;
  readonly awaitExit: Effect.Effect<number, never, MainContext>;
}
```

#### `Utility.spawn`

```ts
const spawn: <Rpcs extends Rpc.Any, Keys extends string, const B extends ReadonlyArray<Bound<Keys>> = []>(entry: Entry<Rpcs, Keys> & Complete<Keys, B>, options?: {
    readonly bindings: B;
}) => Effect.Effect<Handle<Rpcs>, SewedError, MainContext | Scope.Scope>;
```

### `View`

#### `View.Attachable`

Any Sewed view handle; windows and container views attach these.

```ts
interface Attachable {
  readonly [viewIdentity]: true;
  readonly id: string;
}
```

#### `View.Attachment`

```ts
interface Attachment {
  /** Fresh read of the native view's current bounds and visibility. */
  readonly current: Effect.Effect<AttachmentSnapshot, SewedError, MainContext>;
  readonly setBounds: (bounds: Bounds) => Effect.Effect<void, SewedError, MainContext>;
  readonly setVisible: (visible: boolean) => Effect.Effect<void, SewedError, MainContext>;
  /** The view's bounds each time they change, whoever changed them. */
  readonly boundsChanges: Stream.Stream<Bounds, SewedError, MainContext>;
  /** Blurs what is behind the view by a radius in pixels; zero removes the blur. */
  readonly setBackgroundBlur: (radius: number) => Effect.Effect<void, SewedError, MainContext>;
  /** Draws this attachment above its siblings by reordering it to the topmost position. */
  readonly raise: Effect.Effect<void, SewedError, MainContext>;
  readonly detach: Effect.Effect<void, SewedError, MainContext>;
}
```

#### `View.AttachmentSnapshot`

One-shot: `attachment.current`'s own answer, read fresh from the native view at the callback.

```ts
interface AttachmentSnapshot {
  readonly bounds: Bounds;
  readonly visible: boolean;
}
```

#### `View.AttachOptions`

```ts
interface AttachOptions {
  readonly bounds: Bounds;
  readonly visible?: boolean;
}
```

#### `View.Handle`

A container view: it attaches child views and is itself attachable.

```ts
interface Handle extends Attachable {
  readonly attach: (
    view: Attachable,
    options: AttachOptions,
  ) => Effect.Effect<Attachment, SewedError, MainContext | Scope.Scope>;
  readonly setBackgroundColor: (color: string) => Effect.Effect<void, SewedError, MainContext>;
  readonly setBorderRadius: (radius: number) => Effect.Effect<void, SewedError, MainContext>;
  readonly setVisible: (visible: boolean) => Effect.Effect<void, SewedError, MainContext>;
  readonly close: Effect.Effect<void, SewedError, MainContext>;
  readonly awaitClosed: Effect.Effect<void, never, MainContext>;
}
```

#### `View.make`

Acquires a native container view for the caller's scope.

```ts
const make: (options?: NativeOptions) => Effect.Effect<NativeHandle, SewedError, MainContext | Scope.Scope>;
```

#### `View.Options`

```ts
interface Options {
  readonly backgroundColor?: string;
  readonly borderRadius?: number;
  readonly visible?: boolean;
}
```

### `WebContentsView`

#### `WebContentsView.Handle`

```ts
interface Handle extends Attachable {
  readonly webContents: Contents;
  readonly close: Effect.Effect<void, SewedError, MainContext>;
  readonly awaitClosed: Effect.Effect<void, never, MainContext>;
}
```

#### `WebContentsView.make`

```ts
const make: (options?: Options) => Effect.Effect<Handle, SewedError, MainContext | Scope.Scope>;
```

#### `WebContentsView.Options`

```ts
interface Options {
  readonly session?: SessionHandle;
  /** Whether Chromium throttles timers and animations while the view is hidden or occluded. */
  readonly backgroundThrottling?: boolean;
  /**
   * Makes the view over a clone of another view's web contents: the same render process, storage
   * and navigation history, with no page loaded until the program navigates it, and a lifetime of
   * its own. The clone takes its session and preferences from its original, so neither option
   * above may be given with it.
   */
  readonly cloneOf?: NativeHandle;
}
```

### `WindowControls`

#### `WindowControls.AlwaysOnTopLevel`

```ts
const AlwaysOnTopLevel: Schema.Literals<readonly ["normal", "floating", "torn-off-menu", "modal-panel", "main-menu", "status", "pop-up-menu", "screen-saver"]>;
type AlwaysOnTopLevel = typeof AlwaysOnTopLevel.Type;
```

#### `WindowControls.Bounds`

```ts
const Bounds: Schema.Struct<{
    readonly x: Schema.Finite;
    readonly y: Schema.Finite;
    readonly width: Schema.Finite;
    readonly height: Schema.Finite;
}>;
type Bounds = typeof Bounds.Type;
```

#### `WindowControls.BoundsUpdate`

```ts
const BoundsUpdate: Schema.Struct<{
    readonly x: Schema.optionalKey<Schema.Finite>;
    readonly y: Schema.optionalKey<Schema.Finite>;
    readonly width: Schema.optionalKey<Schema.Finite>;
    readonly height: Schema.optionalKey<Schema.Finite>;
}>;
type BoundsUpdate = typeof BoundsUpdate.Type;
```

#### `WindowControls.capability`

One window's controls as one capability. Unlike the ambient surfaces, this one belongs to an
owner: `WindowControls.native(window)` in `@sewed/core/main` carries the window it was built for, so
every operation reaches that window and no other. `Capability.client` reaches it from a
document, and serving it twice for two windows gives two owners over this one protocol.

```ts
const capability: Capability.Capability<Rpc.Rpc<"audio", Schema.Void, RpcSchema.Stream<Schema.Struct<{
    readonly muted: Schema.Boolean;
    readonly audible: Schema.Boolean;
}>, typeof SewedError>, Schema.Never, never, never> | Rpc.Rpc<"back", Schema.Void, Schema.Union<readonly [Schema.Struct<{
    readonly status: Schema.Literal<"ready">;
    readonly url: Schema.String;
    readonly processId: Schema.Finite;
    readonly httpStatus: Schema.Finite;
}>, Schema.Struct<{
    readonly status: Schema.Literal<"failed">;
    readonly url: Schema.String;
    readonly code: Schema.Finite;
    readonly description: Schema.String;
}>]>, typeof SewedError, never, never> | Rpc.Rpc<"close", Schema.Void, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"current", Schema.Void, Schema.Struct<{
    readonly bounds: Schema.Struct<{
        readonly x: Schema.Finite;
        readonly y: Schema.Finite;
        readonly width: Schema.Finite;
        readonly height: Schema.Finite;
    }>;
    readonly normalBounds: Schema.Struct<{
        readonly x: Schema.Finite;
        readonly y: Schema.Finite;
        readonly width: Schema.Finite;
        readonly height: Schema.Finite;
    }>;
    /** The content area, excluding the frame; attached views are positioned within it. */
    readonly contentBounds: Schema.Struct<{
        readonly x: Schema.Finite;
        readonly y: Schema.Finite;
        readonly width: Schema.Finite;
        readonly height: Schema.Finite;
    }>;
    readonly visible: Schema.Boolean;
    readonly focused: Schema.Boolean;
    readonly minimized: Schema.Boolean;
    readonly maximized: Schema.Boolean;
    readonly fullScreen: Schema.Boolean;
    /**
     * macOS's pre-Lion fullscreen: it does not create a Space, which is why a window minimizing to
     * the tray leaves it first. Probed on Linux: `setSimpleFullScreen` is honoured there too — both
     * this and `fullScreen` answer true afterwards — so the field is not macOS-only, even though its
     * distinct behavior (no Space) is.
     */
    readonly simpleFullScreen: Schema.Boolean;
    readonly title: Schema.String;
    readonly alwaysOnTop: Schema.Boolean;
    readonly opacity: Schema.Finite;
    readonly resizable: Schema.Boolean;
    readonly movable: Schema.Boolean;
    readonly minimizable: Schema.Boolean;
    readonly maximizable: Schema.Boolean;
    readonly closable: Schema.Boolean;
    readonly fullScreenable: Schema.Boolean;
    readonly menuBarVisible: Schema.Boolean;
    readonly kiosk: Schema.Boolean;
}>, typeof SewedError, never, never> | Rpc.Rpc<"find", Schema.Struct<{
    text: Schema.String;
    options: Schema.optionalKey<Schema.Struct<{
        readonly forward: Schema.optionalKey<Schema.Boolean>;
        readonly matchCase: Schema.optionalKey<Schema.Boolean>;
    }>>;
}>, RpcSchema.Stream<Schema.Struct<{
    readonly activeMatchOrdinal: Schema.Int;
    readonly matches: Schema.Int;
    readonly selectionArea: Schema.Struct<{
        readonly x: Schema.Finite;
        readonly y: Schema.Finite;
        readonly width: Schema.Finite;
        readonly height: Schema.Finite;
    }>;
    readonly finalUpdate: Schema.Boolean;
}>, typeof SewedError>, Schema.Never, never, never> | Rpc.Rpc<"findNext", Schema.Struct<{
    forward: Schema.Boolean;
}>, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"flash", Schema.Struct<{
    flash: Schema.Boolean;
}>, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"focus", Schema.Void, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"forward", Schema.Void, Schema.Union<readonly [Schema.Struct<{
    readonly status: Schema.Literal<"ready">;
    readonly url: Schema.String;
    readonly processId: Schema.Finite;
    readonly httpStatus: Schema.Finite;
}>, Schema.Struct<{
    readonly status: Schema.Literal<"failed">;
    readonly url: Schema.String;
    readonly code: Schema.Finite;
    readonly description: Schema.String;
}>]>, typeof SewedError, never, never> | Rpc.Rpc<"hide", Schema.Void, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"history", Schema.Void, RpcSchema.Stream<Schema.Struct<{
    readonly index: Schema.Int;
    readonly entries: Schema.$Array<Schema.Struct<{
        readonly url: Schema.String;
        readonly title: Schema.String;
    }>>;
    readonly canGoBack: Schema.Boolean;
    readonly canGoForward: Schema.Boolean;
}>, typeof SewedError>, Schema.Never, never, never> | Rpc.Rpc<"maximize", Schema.Void, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"minimize", Schema.Void, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"restore", Schema.Void, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"setAlwaysOnTop", Schema.Struct<{
    alwaysOnTop: Schema.Boolean;
    level: Schema.optionalKey<Schema.Literals<readonly ["normal", "floating", "torn-off-menu", "modal-panel", "main-menu", "status", "pop-up-menu", "screen-saver"]>>;
}>, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"setAudioMuted", Schema.Struct<{
    muted: Schema.Boolean;
}>, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"setBounds", Schema.Struct<{
    readonly x: Schema.optionalKey<Schema.Finite>;
    readonly y: Schema.optionalKey<Schema.Finite>;
    readonly width: Schema.optionalKey<Schema.Finite>;
    readonly height: Schema.optionalKey<Schema.Finite>;
}>, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"setFullScreen", Schema.Struct<{
    fullScreen: Schema.Boolean;
}>, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"setOpacity", Schema.Struct<{
    opacity: Schema.Finite;
}>, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"setProgress", Schema.Struct<{
    progress: Schema.Finite;
    mode: Schema.optionalKey<Schema.Literals<readonly ["none", "normal", "indeterminate", "error", "paused"]>>;
}>, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"setSimpleFullScreen", Schema.Struct<{
    simpleFullScreen: Schema.Boolean;
}>, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"setTitle", Schema.Struct<{
    title: Schema.String;
}>, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"setZoom", Schema.Struct<{
    factor: Schema.Finite;
}>, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"show", Schema.Void, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"showInactive", Schema.Void, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"state", Schema.Void, RpcSchema.Stream<Schema.Struct<{
    readonly bounds: Schema.Struct<{
        readonly x: Schema.Finite;
        readonly y: Schema.Finite;
        readonly width: Schema.Finite;
        readonly height: Schema.Finite;
    }>;
    readonly normalBounds: Schema.Struct<{
        readonly x: Schema.Finite;
        readonly y: Schema.Finite;
        readonly width: Schema.Finite;
        readonly height: Schema.Finite;
    }>;
    /** The content area, excluding the frame; attached views are positioned within it. */
    readonly contentBounds: Schema.Struct<{
        readonly x: Schema.Finite;
        readonly y: Schema.Finite;
        readonly width: Schema.Finite;
        readonly height: Schema.Finite;
    }>;
    readonly visible: Schema.Boolean;
    readonly focused: Schema.Boolean;
    readonly minimized: Schema.Boolean;
    readonly maximized: Schema.Boolean;
    readonly fullScreen: Schema.Boolean;
    /**
     * macOS's pre-Lion fullscreen: it does not create a Space, which is why a window minimizing to
     * the tray leaves it first. Probed on Linux: `setSimpleFullScreen` is honoured there too — both
     * this and `fullScreen` answer true afterwards — so the field is not macOS-only, even though its
     * distinct behavior (no Space) is.
     */
    readonly simpleFullScreen: Schema.Boolean;
    readonly title: Schema.String;
    readonly alwaysOnTop: Schema.Boolean;
    readonly opacity: Schema.Finite;
    readonly resizable: Schema.Boolean;
    readonly movable: Schema.Boolean;
    readonly minimizable: Schema.Boolean;
    readonly maximizable: Schema.Boolean;
    readonly closable: Schema.Boolean;
    readonly fullScreenable: Schema.Boolean;
    readonly menuBarVisible: Schema.Boolean;
    readonly kiosk: Schema.Boolean;
}>, typeof SewedError>, Schema.Never, never, never> | Rpc.Rpc<"stopFind", Schema.Struct<{
    action: Schema.Literals<readonly ["clearSelection", "keepSelection", "activateSelection"]>;
}>, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"zoom", Schema.Void, RpcSchema.Stream<Schema.Struct<{
    readonly factor: Schema.Finite;
}>, typeof SewedError>, Schema.Never, never, never>, "sewed/binding/window-controls">;
```

#### `WindowControls.native`

One window's controls for main. Unlike the ambient surfaces, this one is scoped to an owner, so
the Layer threads an acquired window rather than a plain options bag: it resolves that window's
page while the Layer builds, and every call after that reaches exactly that window. The window
lives in this Layer, not in a separate host, so `Capability.serve(WindowControls.capability)`
gives a document exactly the window a main-side call drives.

```ts
const native: (window: Core<MainContext>) => Layer.Layer<typeof windowControlsCapability, SewedError, MainContext>;
```

#### `WindowControls.Opacity`

```ts
const Opacity: Schema.Finite;
```

#### `WindowControls.Progress`

Taskbar progress from 0 to 1; a negative value removes the indicator.

```ts
const Progress: Schema.Finite;
```

#### `WindowControls.ProgressMode`

```ts
const ProgressMode: Schema.Literals<readonly ["none", "normal", "indeterminate", "error", "paused"]>;
type ProgressMode = typeof ProgressMode.Type;
```

#### `WindowControls.protocol`

```ts
const protocol: RpcGroup.RpcGroup<Rpc.Rpc<"audio", Schema.Void, RpcSchema.Stream<Schema.Struct<{
    readonly muted: Schema.Boolean;
    readonly audible: Schema.Boolean;
}>, typeof SewedError>, Schema.Never, never, never> | Rpc.Rpc<"back", Schema.Void, Schema.Union<readonly [Schema.Struct<{
    readonly status: Schema.Literal<"ready">;
    readonly url: Schema.String;
    readonly processId: Schema.Finite;
    readonly httpStatus: Schema.Finite;
}>, Schema.Struct<{
    readonly status: Schema.Literal<"failed">;
    readonly url: Schema.String;
    readonly code: Schema.Finite;
    readonly description: Schema.String;
}>]>, typeof SewedError, never, never> | Rpc.Rpc<"close", Schema.Void, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"current", Schema.Void, Schema.Struct<{
    readonly bounds: Schema.Struct<{
        readonly x: Schema.Finite;
        readonly y: Schema.Finite;
        readonly width: Schema.Finite;
        readonly height: Schema.Finite;
    }>;
    readonly normalBounds: Schema.Struct<{
        readonly x: Schema.Finite;
        readonly y: Schema.Finite;
        readonly width: Schema.Finite;
        readonly height: Schema.Finite;
    }>;
    /** The content area, excluding the frame; attached views are positioned within it. */
    readonly contentBounds: Schema.Struct<{
        readonly x: Schema.Finite;
        readonly y: Schema.Finite;
        readonly width: Schema.Finite;
        readonly height: Schema.Finite;
    }>;
    readonly visible: Schema.Boolean;
    readonly focused: Schema.Boolean;
    readonly minimized: Schema.Boolean;
    readonly maximized: Schema.Boolean;
    readonly fullScreen: Schema.Boolean;
    /**
     * macOS's pre-Lion fullscreen: it does not create a Space, which is why a window minimizing to
     * the tray leaves it first. Probed on Linux: `setSimpleFullScreen` is honoured there too — both
     * this and `fullScreen` answer true afterwards — so the field is not macOS-only, even though its
     * distinct behavior (no Space) is.
     */
    readonly simpleFullScreen: Schema.Boolean;
    readonly title: Schema.String;
    readonly alwaysOnTop: Schema.Boolean;
    readonly opacity: Schema.Finite;
    readonly resizable: Schema.Boolean;
    readonly movable: Schema.Boolean;
    readonly minimizable: Schema.Boolean;
    readonly maximizable: Schema.Boolean;
    readonly closable: Schema.Boolean;
    readonly fullScreenable: Schema.Boolean;
    readonly menuBarVisible: Schema.Boolean;
    readonly kiosk: Schema.Boolean;
}>, typeof SewedError, never, never> | Rpc.Rpc<"find", Schema.Struct<{
    text: Schema.String;
    options: Schema.optionalKey<Schema.Struct<{
        readonly forward: Schema.optionalKey<Schema.Boolean>;
        readonly matchCase: Schema.optionalKey<Schema.Boolean>;
    }>>;
}>, RpcSchema.Stream<Schema.Struct<{
    readonly activeMatchOrdinal: Schema.Int;
    readonly matches: Schema.Int;
    readonly selectionArea: Schema.Struct<{
        readonly x: Schema.Finite;
        readonly y: Schema.Finite;
        readonly width: Schema.Finite;
        readonly height: Schema.Finite;
    }>;
    readonly finalUpdate: Schema.Boolean;
}>, typeof SewedError>, Schema.Never, never, never> | Rpc.Rpc<"findNext", Schema.Struct<{
    forward: Schema.Boolean;
}>, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"flash", Schema.Struct<{
    flash: Schema.Boolean;
}>, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"focus", Schema.Void, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"forward", Schema.Void, Schema.Union<readonly [Schema.Struct<{
    readonly status: Schema.Literal<"ready">;
    readonly url: Schema.String;
    readonly processId: Schema.Finite;
    readonly httpStatus: Schema.Finite;
}>, Schema.Struct<{
    readonly status: Schema.Literal<"failed">;
    readonly url: Schema.String;
    readonly code: Schema.Finite;
    readonly description: Schema.String;
}>]>, typeof SewedError, never, never> | Rpc.Rpc<"hide", Schema.Void, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"history", Schema.Void, RpcSchema.Stream<Schema.Struct<{
    readonly index: Schema.Int;
    readonly entries: Schema.$Array<Schema.Struct<{
        readonly url: Schema.String;
        readonly title: Schema.String;
    }>>;
    readonly canGoBack: Schema.Boolean;
    readonly canGoForward: Schema.Boolean;
}>, typeof SewedError>, Schema.Never, never, never> | Rpc.Rpc<"maximize", Schema.Void, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"minimize", Schema.Void, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"restore", Schema.Void, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"setAlwaysOnTop", Schema.Struct<{
    alwaysOnTop: Schema.Boolean;
    level: Schema.optionalKey<Schema.Literals<readonly ["normal", "floating", "torn-off-menu", "modal-panel", "main-menu", "status", "pop-up-menu", "screen-saver"]>>;
}>, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"setAudioMuted", Schema.Struct<{
    muted: Schema.Boolean;
}>, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"setBounds", Schema.Struct<{
    readonly x: Schema.optionalKey<Schema.Finite>;
    readonly y: Schema.optionalKey<Schema.Finite>;
    readonly width: Schema.optionalKey<Schema.Finite>;
    readonly height: Schema.optionalKey<Schema.Finite>;
}>, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"setFullScreen", Schema.Struct<{
    fullScreen: Schema.Boolean;
}>, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"setOpacity", Schema.Struct<{
    opacity: Schema.Finite;
}>, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"setProgress", Schema.Struct<{
    progress: Schema.Finite;
    mode: Schema.optionalKey<Schema.Literals<readonly ["none", "normal", "indeterminate", "error", "paused"]>>;
}>, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"setSimpleFullScreen", Schema.Struct<{
    simpleFullScreen: Schema.Boolean;
}>, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"setTitle", Schema.Struct<{
    title: Schema.String;
}>, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"setZoom", Schema.Struct<{
    factor: Schema.Finite;
}>, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"show", Schema.Void, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"showInactive", Schema.Void, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"state", Schema.Void, RpcSchema.Stream<Schema.Struct<{
    readonly bounds: Schema.Struct<{
        readonly x: Schema.Finite;
        readonly y: Schema.Finite;
        readonly width: Schema.Finite;
        readonly height: Schema.Finite;
    }>;
    readonly normalBounds: Schema.Struct<{
        readonly x: Schema.Finite;
        readonly y: Schema.Finite;
        readonly width: Schema.Finite;
        readonly height: Schema.Finite;
    }>;
    /** The content area, excluding the frame; attached views are positioned within it. */
    readonly contentBounds: Schema.Struct<{
        readonly x: Schema.Finite;
        readonly y: Schema.Finite;
        readonly width: Schema.Finite;
        readonly height: Schema.Finite;
    }>;
    readonly visible: Schema.Boolean;
    readonly focused: Schema.Boolean;
    readonly minimized: Schema.Boolean;
    readonly maximized: Schema.Boolean;
    readonly fullScreen: Schema.Boolean;
    /**
     * macOS's pre-Lion fullscreen: it does not create a Space, which is why a window minimizing to
     * the tray leaves it first. Probed on Linux: `setSimpleFullScreen` is honoured there too — both
     * this and `fullScreen` answer true afterwards — so the field is not macOS-only, even though its
     * distinct behavior (no Space) is.
     */
    readonly simpleFullScreen: Schema.Boolean;
    readonly title: Schema.String;
    readonly alwaysOnTop: Schema.Boolean;
    readonly opacity: Schema.Finite;
    readonly resizable: Schema.Boolean;
    readonly movable: Schema.Boolean;
    readonly minimizable: Schema.Boolean;
    readonly maximizable: Schema.Boolean;
    readonly closable: Schema.Boolean;
    readonly fullScreenable: Schema.Boolean;
    readonly menuBarVisible: Schema.Boolean;
    readonly kiosk: Schema.Boolean;
}>, typeof SewedError>, Schema.Never, never, never> | Rpc.Rpc<"stopFind", Schema.Struct<{
    action: Schema.Literals<readonly ["clearSelection", "keepSelection", "activateSelection"]>;
}>, Schema.Void, typeof SewedError, never, never> | Rpc.Rpc<"zoom", Schema.Void, RpcSchema.Stream<Schema.Struct<{
    readonly factor: Schema.Finite;
}>, typeof SewedError>, Schema.Never, never, never>>;
```

#### `WindowControls.State`

```ts
const State: Schema.Struct<{
    readonly bounds: Schema.Struct<{
        readonly x: Schema.Finite;
        readonly y: Schema.Finite;
        readonly width: Schema.Finite;
        readonly height: Schema.Finite;
    }>;
    readonly normalBounds: Schema.Struct<{
        readonly x: Schema.Finite;
        readonly y: Schema.Finite;
        readonly width: Schema.Finite;
        readonly height: Schema.Finite;
    }>;
    /** The content area, excluding the frame; attached views are positioned within it. */
    readonly contentBounds: Schema.Struct<{
        readonly x: Schema.Finite;
        readonly y: Schema.Finite;
        readonly width: Schema.Finite;
        readonly height: Schema.Finite;
    }>;
    readonly visible: Schema.Boolean;
    readonly focused: Schema.Boolean;
    readonly minimized: Schema.Boolean;
    readonly maximized: Schema.Boolean;
    readonly fullScreen: Schema.Boolean;
    /**
     * macOS's pre-Lion fullscreen: it does not create a Space, which is why a window minimizing to
     * the tray leaves it first. Probed on Linux: `setSimpleFullScreen` is honoured there too — both
     * this and `fullScreen` answer true afterwards — so the field is not macOS-only, even though its
     * distinct behavior (no Space) is.
     */
    readonly simpleFullScreen: Schema.Boolean;
    readonly title: Schema.String;
    readonly alwaysOnTop: Schema.Boolean;
    readonly opacity: Schema.Finite;
    readonly resizable: Schema.Boolean;
    readonly movable: Schema.Boolean;
    readonly minimizable: Schema.Boolean;
    readonly maximizable: Schema.Boolean;
    readonly closable: Schema.Boolean;
    readonly fullScreenable: Schema.Boolean;
    readonly menuBarVisible: Schema.Boolean;
    readonly kiosk: Schema.Boolean;
}>;
type State = typeof State.Type;
```

### `Worker`

Spawn workers in main. Two windows can share one worker by binding the same owner to both documents. Spawning the entry twice creates independent instances.

#### `Worker.Definition`

```ts
interface Definition<Rpcs extends Rpc.Any, Keys extends string = never> {
  readonly protocol: RpcGroup.RpcGroup<Rpcs>;
  readonly [definitionType]: {
    readonly rpcs: (rpc: Rpcs) => Rpcs;
    readonly keys: Keys;
  };
}
```

#### `Worker.entry`

Types the entry from the worker module without importing it into main.

```ts
function entry<Rpcs extends Rpc.Any>(
  url: URL,
  protocol: RpcGroup.RpcGroup<Rpcs>,
): Entry<Rpcs, never>;
function entry<Rpcs extends Rpc.Any, Keys extends string>(
  url: URL,
  protocol: RpcGroup.RpcGroup<Rpcs>,
  options: {
    readonly bindings: ReadonlyArray<Declaration<Keys>>;
  },
): Entry<Rpcs, Keys>;
function entry<
  Module extends {
    readonly default: unknown;
  },
>(
  url: URL,
  protocol: RpcGroup.RpcGroup<DefinitionRpcs<Module["default"]>>,
): Entry<DefinitionRpcs<Module["default"]>, DefinitionKeys<Module["default"]>>;
```

#### `Worker.Entry`

The entry's declared dependency keys. Defaults to `never` (no dependencies), so `Worker.spawn`
checks bindings at compile time by default.

```ts
interface Entry<Rpcs extends Rpc.Any, Keys extends string = never> {
  readonly url: URL;
  readonly protocol: RpcGroup.RpcGroup<Rpcs>;
  readonly bindings: ReadonlyArray<Declaration<Keys>>;
}
```

#### `Worker.Handle`

```ts
interface Handle<Rpcs extends Rpc.Any> extends Owner<Rpcs> {
  readonly shutdown: Effect.Effect<void, SewedError, MainContext>;
  readonly terminate: Effect.Effect<void, SewedError, MainContext>;
  readonly awaitExit: Effect.Effect<number, never, MainContext>;
}
```

#### `Worker.spawn`

```ts
const spawn: <Rpcs extends Rpc.Any, Keys extends string, const B extends ReadonlyArray<Bound<Keys>> = []>(entry: Entry<Rpcs, Keys> & Complete<Keys, B>, options?: {
    readonly bindings: B;
}) => Effect.Effect<Handle<Rpcs>, SewedError, MainContext | Scope.Scope>;
```

## `@sewed/core/worker`

### `define`

Default-export the definition from the worker entry file. The handlers start when main spawns the entry. Importing the definition alone starts no thread.

```ts
function define<Rpcs extends Rpc.Any, E>(
  protocol: RpcGroup.RpcGroup<Rpcs>,
  handlers: HandlerLayer<Rpcs, E, WorkerContext>,
): Definition<Rpcs, never>;
function define<Rpcs extends Rpc.Any, E, Keys extends string>(
  protocol: RpcGroup.RpcGroup<Rpcs>,
  handlers: HandlerLayer<Rpcs, E, WorkerContext | ClientContext>,
  options: {
    readonly bindings: ReadonlyArray<Declaration<Keys>>;
  },
): Definition<Rpcs, Keys>;
```

### `Definition`

```ts
interface Definition<Rpcs extends Rpc.Any, Keys extends string = never> {
  readonly protocol: RpcGroup.RpcGroup<Rpcs>;
  readonly [definitionType]: {
    readonly rpcs: (rpc: Rpcs) => Rpcs;
    readonly keys: Keys;
  };
}
```

### `entry`

Types the entry from the worker module without importing it into main.

```ts
function entry<Rpcs extends Rpc.Any>(
  url: URL,
  protocol: RpcGroup.RpcGroup<Rpcs>,
): Entry<Rpcs, never>;
function entry<Rpcs extends Rpc.Any, Keys extends string>(
  url: URL,
  protocol: RpcGroup.RpcGroup<Rpcs>,
  options: {
    readonly bindings: ReadonlyArray<Declaration<Keys>>;
  },
): Entry<Rpcs, Keys>;
function entry<
  Module extends {
    readonly default: unknown;
  },
>(
  url: URL,
  protocol: RpcGroup.RpcGroup<DefinitionRpcs<Module["default"]>>,
): Entry<DefinitionRpcs<Module["default"]>, DefinitionKeys<Module["default"]>>;
```

### `Entry`

The entry's declared dependency keys. Defaults to `never` (no dependencies), so `Worker.spawn`
checks bindings at compile time by default.

```ts
interface Entry<Rpcs extends Rpc.Any, Keys extends string = never> {
  readonly url: URL;
  readonly protocol: RpcGroup.RpcGroup<Rpcs>;
  readonly bindings: ReadonlyArray<Declaration<Keys>>;
}
```

### `threadId`

```ts
const threadId: Effect.Effect<number, never, WorkerContext>;
```

## `@sewed/core/utility`

### `define`

Default-export this definition from the utility entry. Main starts the process and binds the resulting owner to the clients that need it.

```ts
function define<Rpcs extends Rpc.Any, E>(
  protocol: RpcGroup.RpcGroup<Rpcs>,
  handlers: HandlerLayer<Rpcs, E, UtilityContext>,
): Definition<Rpcs, never>;
function define<Rpcs extends Rpc.Any, E, Keys extends string>(
  protocol: RpcGroup.RpcGroup<Rpcs>,
  handlers: HandlerLayer<Rpcs, E, UtilityContext | ClientContext>,
  options: {
    readonly bindings: ReadonlyArray<Declaration<Keys>>;
  },
): Definition<Rpcs, Keys>;
```

### `Definition`

```ts
interface Definition<Rpcs extends Rpc.Any, Keys extends string = never> {
  readonly protocol: RpcGroup.RpcGroup<Rpcs>;
  readonly [definitionType]: {
    readonly rpcs: (rpc: Rpcs) => Rpcs;
    readonly keys: Keys;
  };
}
```

### `entry`

Types the entry from the utility module without importing it into main.

```ts
function entry<Rpcs extends Rpc.Any>(
  url: URL,
  protocol: RpcGroup.RpcGroup<Rpcs>,
): Entry<Rpcs, never>;
function entry<Rpcs extends Rpc.Any, Keys extends string>(
  url: URL,
  protocol: RpcGroup.RpcGroup<Rpcs>,
  options: {
    readonly bindings: ReadonlyArray<Declaration<Keys>>;
  },
): Entry<Rpcs, Keys>;
function entry<
  Module extends {
    readonly default: unknown;
  },
>(
  url: URL,
  protocol: RpcGroup.RpcGroup<DefinitionRpcs<Module["default"]>>,
): Entry<DefinitionRpcs<Module["default"]>, DefinitionKeys<Module["default"]>>;
```

### `Entry`

The entry's declared dependency keys. Defaults to `never` (no dependencies), so `Utility.spawn`
checks bindings at compile time by default.

```ts
interface Entry<Rpcs extends Rpc.Any, Keys extends string = never> {
  readonly url: URL;
  readonly protocol: RpcGroup.RpcGroup<Rpcs>;
  readonly bindings: ReadonlyArray<Declaration<Keys>>;
}
```

### `processId`

```ts
const processId: Effect.Effect<number, never, UtilityContext>;
```

## `@sewed/core/testing`

### `Call`

One operation a memory capability was asked for, in the order the calls were made.

```ts
interface Call {
  readonly tag: string;
  readonly payload: unknown;
}
```

### `client`

Serves a capability over the real wire for a test: the capability's client Layer over an
in-process host of `handlers`. This is the composition that proves a host's own values encode;
`Capability.fromHandlers` dispatches in process and proves behaviour only.

```ts
const client: <Rpcs extends Rpc.Any, Key extends string, E, R>(capability: Capability<Rpcs, Key>, handlers: Handlers<Rpcs, E, R>, options?: Options) => Layer.Layer<Capability<Rpcs, Key>, E | SewedError, R>;
```

### `Clipboard`

#### `Clipboard.memory`

The clipboard capability for tests: the same policy `Clipboard.native` carries, no Electron, and
a recorder listing the calls. An invalid policy still fails as the Layer builds.

```ts
const memory: (policy: Policy) => Layer.Layer<typeof capability | Recorder, SewedError>;
```

### `contents`

The stand-in for a web contents, which is the one owner kind with no posture-free form: a
window's own contents falls back to `prompt` for a download and a guest's to `deny`, and a guest
built with `input: "block"` blocks input until a decider allows it. Saying whose contents this
stands for is therefore not a convenience — a decider that passes on a miss answers the fallback,
so a download test written against the wrong posture asserts the wrong thing while looking right.

The two postures share the same fallback definitions used by real window web contents and guest
views, so stand-ins always match production defaults.

```ts
const contents: (of: {
    readonly of: "window";
} | {
    readonly of: "guest";
    readonly input?: InputPolicy;
}) => DecisionOwner<"contents">;
```

### `Cookies`

#### `Cookies.memory`

The cookie capability for tests: the same policy `Cookies.native` carries, no session and no
Electron, and a recorder listing the calls. An invalid policy still fails as the Layer builds.

```ts
const memory: (policy: Policy) => Layer.Layer<typeof capability | Recorder, SewedError>;
```

### `DecisionOwner`

A stand-in for one owner: the scoped install a real owner publishes ({@link Decision.Owner}) and
the resolution a native callback performs, over the production decision registry, with no
Electron.

A stand-in carries the posture of the owner it names, and exactly the doors its production owner
has. That is what {@link contents} exists for: both real web contents build their registry with a
construction-time fallback of their own, and a decider that passes on a miss — the spelling the
guides teach — delegates to exactly that fallback, so a test's assertion _is_ the fallback's. The
application, a window and a session build a bare registry in production, so for those three the
decidable's own catalog fallback is faithful and {@link owner} is the whole stand-in.

Neither `intercept` nor `resolveChain` is here. The first is the session's request-stage door and
the second folds a `chain` decidable, and both chain decidables in the catalog are request stages,
so on any other owner each would be a member nothing fits. They live on {@link RequestsOwner}
alone.

```ts
interface DecisionOwner<O extends OwnerKind> extends Owner<O> {
  /** What the real owner would answer for `event`, given the deciders installed on this stand-in. */
  readonly resolve: <Event, Answer, Timing extends "sync" | "async">(
    decidable: Decidable<Event, Answer, Timing, "first" | "restrictive", O>,
    event: NoInfer<Event>,
  ) => Effect.Effect<Answer>;
}
```

### `desktop`

Complete in-memory `DesktopDriver` for testing portable `@sewed/core/desktop` programs in Node
or Bun without starting Electron or Electrobun.

```ts
const makeDesktop: (options?: MemoryDesktopOptions) => {
    driver: DesktopDriver;
    layer: Layer.Layer<DesktopHost | MainContext, never, never>;
    quitDeferred: Deferred.Deferred<number | undefined, never>;
    shellCalls: ({
        readonly kind: "openExternal";
        readonly url: string;
    } | {
        readonly kind: "openPath";
        readonly path: string;
    } | {
        readonly kind: "showItemInFolder";
        readonly path: string;
    } | {
        readonly kind: "trashItem";
        readonly path: string;
    } | {
        readonly kind: "beep";
    })[];
    notifications: {
        readonly title: string;
        readonly body?: string;
        readonly subtitle?: string;
        readonly silent?: boolean;
        readonly urgency?: "critical" | "low" | "normal";
        readonly timeout?: "default" | "never";
        readonly icon?: string;
        readonly actions?: readonly [{
            readonly id: string;
            readonly text: string;
        }, ...{
            readonly id: string;
            readonly text: string;
        }[]];
        readonly reply?: {
            readonly placeholder: string;
        };
        readonly closeButtonText?: string;
        readonly id?: string;
        readonly groupId?: string;
        readonly groupTitle?: string;
        readonly sound?: string;
        readonly toastXml?: string;
    }[];
    bridgeOf: (windowId: string) => SessionBridge | undefined;
    stateOf: (windowId: string) => {
        readonly bounds: {
            readonly x: number;
            readonly y: number;
            readonly width: number;
            readonly height: number;
        };
        readonly normalBounds: {
            readonly x: number;
            readonly y: number;
            readonly width: number;
            readonly height: number;
        };
        readonly contentBounds: {
            readonly x: number;
            readonly y: number;
            readonly width: number;
            readonly height: number;
        };
        readonly visible: boolean;
        readonly focused: boolean;
        readonly minimized: boolean;
        readonly maximized: boolean;
        readonly fullScreen: boolean;
        readonly simpleFullScreen: boolean;
        readonly title: string;
        readonly alwaysOnTop: boolean;
        readonly opacity: number;
        readonly resizable: boolean;
        readonly movable: boolean;
        readonly minimizable: boolean;
        readonly maximizable: boolean;
        readonly closable: boolean;
        readonly fullScreenable: boolean;
        readonly menuBarVisible: boolean;
        readonly kiosk: boolean;
    } | undefined;
    dockState: () => {
        badge: string;
        progress: number | null;
        visible: boolean;
    };
    triggerShortcut: (accelerator: string) => void;
    emitLaunch: (request: Parameters<(value: unknown) => void>[0]) => void;
    emitActivation: (hasVisibleWindows: boolean) => void;
    setNativeTheme: (patch: Partial<State>) => void;
    updater: {
        readonly checkCalls: number;
        readonly downloadCalls: number;
        readonly installCalls: number;
        setSupported: (supported: boolean, reason?: string) => void;
        setNextCheck: (plan: {
            readonly available: boolean;
            readonly version?: string;
            readonly releaseNotes?: string;
            readonly error?: string;
        } | undefined) => void;
        setNextDownload: (plan: {
            readonly percentSteps?: ReadonlyArray<number>;
            readonly error?: string;
        } | undefined) => void;
        emit: (event: UpdaterBackendEvent) => void;
    };
};
export { makeDesktop as desktop };
```

### `host`

```ts
const host: <Rpcs extends Rpc.Any, E, R>(protocol: RpcGroup.RpcGroup<Rpcs>, handlers: HandlerLayer<Rpcs, E, R>) => Effect.Effect<Binding.Owner<Rpcs>, E, R | MainContext | Scope.Scope>;
```

### `layer`

```ts
const layer: <Rpcs extends Rpc.Any, E, R>(slot: Slot<Rpcs>, handlers: Handlers<Rpcs, E, R>, options?: Options) => Layer.Layer<ClientContext, E | SewedError, R>;
```

### `main`

```ts
const main: Layer.Layer<MainContext, never, never>;
```

### `memory`

The in-memory Layer for a capability: the same dispatch the native Layer uses, over handlers a
test supplies, with every call recorded when it runs. The recorder observes the operation the
caller asked for, before the handler decides it, so a denial is recorded exactly like a call
that succeeds. The record happens inside the returned Effect or Stream rather than when the
operation is merely built, so building a call without running it records nothing, and running
a built call twice records it twice.

By default (`validate: true`), payloads and handler answers are validated against the protocol's
schemas so tests catch schema drift early; pass `{ validate: false }` to opt out.

```ts
const memory: <Rpcs extends Rpc.Any, Key extends string, E, R>(capability: Capability<Rpcs, Key>, handlers: HandlerLayer<Rpcs, E, R>, options?: MemoryOptions) => Layer.Layer<Capability<Rpcs, Key> | Recorder, E, R>;
```

### `MemoryDesktopOptions`

```ts
interface MemoryDesktopOptions {
  readonly appName?: string;
  readonly appVersion?: string;
  readonly paths?: Partial<Record<PathName, string>>;
  readonly renderers?: Readonly<Record<string, URL | string>>;
  readonly assetsDir?: string;
  readonly openDialogResult?: OpenResult;
  readonly saveDialogResult?: SaveResult;
  readonly messageDialogResult?: MessageResult;
  readonly display?: Display;
  readonly darkColors?: boolean;
  readonly updaterSupported?: boolean;
  readonly updaterUnsupportedReason?: string;
}
```

### `MemoryOptions`

Options for {@link memory}.

```ts
interface MemoryOptions {
  /**
   * Validates call payloads and handler answers against the capability's protocol schemas.
   * Enabled by default so tests catch schema drift that in-process native dispatch skips.
   */
  readonly validate?: boolean;
}
```

### `NativeTheme`

#### `NativeTheme.memory`

The theme capability for tests: the same options `NativeTheme.native` carries, no Electron, and
a recorder listing the calls. Invalid options still fail as the Layer builds.

```ts
const memory: (options?: Options) => Layer.Layer<typeof capability | Recorder, SewedError>;
```

### `Notification`

#### `Notification.memory`

The notification capability for tests: the same options check `Notification.native` carries, no
Electron, and a recorder listing the calls.

```ts
const memory: () => Layer.Layer<typeof capability | Recorder, SewedError>;
```

### `Options`

What {@link layer} and {@link client} take beside the handlers. `onConnect` runs as each
connection opens. `tamper` is a test door only: it corrupts the messages it selects so that a
test can make one call fail as an undecodable message does, with no hand-built transport.

```ts
interface Options {
  readonly onConnect?: () => void;
  readonly tamper?: Tamper;
}
```

### `owner`

An owner stand-in for `kind`, to exercise a decider with no Electron and no native object.

Nothing here is a fake. The registry, the scoped install, the composition, the decode of every
answer, the declared `failure` a broken decider contributes, and the removal a closing scope
performs are the production ones, so a feature is tested exactly as it is used: write it against
the minimal interface — `(window: Decision.Owner<"window">) => window.decide(…)` — and a real
window and `Testing.owner("window")` are interchangeable at that signature. The application's own
door is a free function rather than a handle, so a feature written against
`Decision.Owner<"app">` is handed `{ decide: App.decide }` in production and this stand-in in a
test.

These three kinds and no more: their real owners build a bare registry, so the decidable's own
catalog fallback is what they answer with nobody installed. A web contents does not — see
{@link contents} — and a session's request stages have a different door — see {@link requests}.

The one thing a stand-in adds is a way to ask what the owner would answer, which in production is
a native callback's job. `resolve` is that, and it is all of it here: every decidable these three
kinds own ranks its answers rather than folding them.

Each of the three constructors builds a fresh registry on every call, so the deciders one test
installs are invisible to every other test and there is nothing to reset between them. A stand-in
has no closed state, so an install never fails the way a closed window's does.

```ts
const owner: <O extends Exclude<OwnerKind, "contents" | "requests">>(kind: O) => DecisionOwner<O>;
```

### `PowerMonitor`

#### `PowerMonitor.memory`

The power capability for tests: the same threshold check `PowerMonitor.native` carries, no
Electron, and a recorder listing the calls.

```ts
const memory: () => Layer.Layer<typeof capability | Recorder, SewedError>;
```

### `Recorder`

What a memory capability recorded. `calls` is a snapshot, so a test can read it repeatedly.

```ts
class Recorder extends Recorder_base {}
```

### `renderer`

```ts
const renderer: Layer.Layer<RendererContext, never, never>;
```

### `requests`

The stand-in for a session's three request stages. `intercept` is its only install door, as it is
a real session's, and it applies a feature's filter with the same code that door does — the stage
lookup, the filter decode, the refusal of a `body` option on a stage that carries none, and the
wrapper that answers `Decision.Pass` for a request the filter does not select. Upload assembly is
the one part that stays native, so a test event carries the `body` it wants its decider to see.

`resolve` answers `Session.Request`, which ranks; `resolveChain` folds the two header stages.
`observe` and `emit` cover the observation stages deciders never see, delivering each emitted
event synchronously to every open `observe` stream whose compiled filter selects it.

```ts
const requests: () => RequestsOwner;
```

### `RequestsOwner`

The stand-in for a session's three request stages, and the one that is not a
{@link DecisionOwner}: in production the `"requests"` kind has exactly one install door,
`session.intercept`, and `session.decide` refuses a request stage at compile time and at run time.
So this publishes {@link Decision.Requests} and no `decide` — a stage decider installed without a
filter is a shape production cannot produce, and a test that wants every request says so with
`{ urls: ["<all_urls>"] }`.

It carries both resolutions because its three decidables need both: `Session.Request` ranks its
answers and the two header stages fold theirs.

```ts
interface RequestsOwner extends Requests {
  /** What the session would answer for `event`, given the deciders installed on this stand-in. */
  readonly resolve: <Event, Answer>(
    decidable: Decidable<Event, Answer, "async", "first" | "restrictive", "requests">,
    event: NoInfer<Event>,
  ) => Effect.Effect<Answer>;
  /** The same, for a chain decidable: the stopping answer, or the event every decider folded into. */
  readonly resolveChain: <Event, Answer>(
    decidable: Decidable<Event, Answer, "async", "chain", "requests">,
    event: NoInfer<Event>,
  ) => Effect.Effect<ChainOutcome<Event, Answer>>;
  /**
   * Subscribes to what {@link emit} pushes, selected by the same filter vocabulary and the same
   * selection `session.requests` applies — `urls` match patterns, an optional `types` list — over
   * the production `WebRequest.Event` schema (`sent | response | redirect | completed | error`).
   * A decider a test installs through `intercept` never sees these: this is the stand-in for the
   * stages deciders never see either, the same split a real session draws between `decide`/
   * `intercept` and `requests`.
   *
   * Unlike a plain `Stream`-returning subscription, this Effect has already registered its tap —
   * subscribed — by the time it succeeds: the very next synchronous {@link emit} is never lost to
   * the asynchronous-registration race a native tap's own subscription has too, so a caller never
   * needs a retry loop or a clock advance to "wait until subscribed." An invalid filter fails this
   * Effect directly rather than the Stream it would have answered. The subscription lives for the
   * `Scope` it acquired against; closing that scope removes its tap, the same way a native one's
   * registration scope closing does.
   */
  readonly observe: (
    filter: Filter,
  ) => Effect.Effect<
    Stream.Stream<WebRequestDataEvent, SewedError>,
    SewedError,
    MainContext | Scope.Scope
  >;
  /**
   * Pushes one event to every still-open {@link observe} stream whose own filter selects it, the
   * way a native request would have reached it. Synchronous and effect-free, so a test calls it
   * plainly: `requests.emit({ stage: "completed", … })`. Throws a `Protocol` `SewedError` for a
   * `url` that does not parse so typos in test events fail immediately rather than silently dropping.
   */
  readonly emit: (event: WebRequestDataEvent) => void;
}
```

### `Shell`

#### `Shell.Grants`

The path a scope has admitted, on top of whatever roots `Shell.native` was configured with.
`allow` grants one absolute path — a file, or a directory and everything under it — under the
same containment rule a configured root already uses, for as long as the caller's scope stays
open; closing the scope withdraws it, unless another open scope granted the same path too.

This is a plain, inert service declaration: it carries no Electron and no `node:` import, so it
is fine to declare here alongside {@link capability}, in a module every runtime can import. What
is privileged is a Layer that can ever produce a live instance of it — only `Shell.native` (in
`@sewed/core/main`) and `Testing.Shell.memory` build one, each from the very `operations` call that
checks every shell operation, so a grant is never a second, drifting copy of the containment
rule. `Grants` is a separate service from {@link capability}: `Capability.serve` only ever serves
a capability's own protocol, so a document bound to the shell has no route to widen its own
policy — only main code holding this service can.

```ts
class Grants extends Grants_base {}
```

#### `Shell.memory`

The shell capability for tests, and the scoped grant beside it: the same policy `Shell.native`
carries, no Electron, and a recorder listing the calls. Both services come from the one
`ShellPolicy.operations` call below, so a grant admitted here is honoured by the very operations
a bound test client calls, exactly as it is in production. An invalid policy or a relative root
still fails as the Layer builds.

```ts
const memory: (options: Options) => Layer.Layer<typeof capability | ShellGrants | Recorder, SewedError>;
```

### `Tamper`

Which messages a test corrupts on purpose, by the operation's tag. A corrupted message still
parses and still names its request, so the call fails exactly as a genuinely undecodable one
does and every other call on the connection continues.

```ts
interface Tamper {
  /**
   * Corrupts the answer to each request on an operation this selects, owner to client: its `Exit`,
   * its first stream value, or its first bulk-answer part. The handler ran; the call fails
   * `Protocol` with `reason: "transport/undecodable-answer"`.
   */
  readonly answer?: (tag: string) => boolean;
  /**
   * Corrupts each request on an operation this selects, client to owner, or a bulk request's
   * first part. The handler does not run; the call fails `Protocol` with
   * `reason: "transport/undecodable-request"`.
   */
  readonly request?: (tag: string) => boolean;
}
```

### `Worker`

#### `Worker.Definition`

```ts
interface Definition<Rpcs extends Rpc.Any, Keys extends string = never> {
  readonly protocol: RpcGroup.RpcGroup<Rpcs>;
  readonly [definitionType]: {
    readonly rpcs: (rpc: Rpcs) => Rpcs;
    readonly keys: Keys;
  };
}
```

#### `Worker.entry`

Types the entry from the worker module without importing it into main.

```ts
function entry<Rpcs extends Rpc.Any>(
  url: URL,
  protocol: RpcGroup.RpcGroup<Rpcs>,
): Entry<Rpcs, never>;
function entry<Rpcs extends Rpc.Any, Keys extends string>(
  url: URL,
  protocol: RpcGroup.RpcGroup<Rpcs>,
  options: {
    readonly bindings: ReadonlyArray<Declaration<Keys>>;
  },
): Entry<Rpcs, Keys>;
function entry<
  Module extends {
    readonly default: unknown;
  },
>(
  url: URL,
  protocol: RpcGroup.RpcGroup<DefinitionRpcs<Module["default"]>>,
): Entry<DefinitionRpcs<Module["default"]>, DefinitionKeys<Module["default"]>>;
```

#### `Worker.Entry`

The entry's declared dependency keys. Defaults to `never` (no dependencies), so `Worker.spawn`
checks bindings at compile time by default.

```ts
interface Entry<Rpcs extends Rpc.Any, Keys extends string = never> {
  readonly url: URL;
  readonly protocol: RpcGroup.RpcGroup<Rpcs>;
  readonly bindings: ReadonlyArray<Declaration<Keys>>;
}
```

#### `Worker.Handle`

```ts
interface Handle<Rpcs extends Rpc.Any> extends Owner<Rpcs> {
  readonly shutdown: Effect.Effect<void, SewedError, MainContext>;
  readonly terminate: Effect.Effect<void, SewedError, MainContext>;
  readonly awaitExit: Effect.Effect<number, never, MainContext>;
}
```

#### `Worker.spawn`

```ts
const spawn: <Rpcs extends Rpc.Any, Keys extends string, const B extends ReadonlyArray<Bound<Keys>> = []>(entry: Entry<Rpcs, Keys> & Complete<Keys, B>, options?: {
    readonly bindings: B;
}) => Effect.Effect<Handle<Rpcs>, SewedError, MainContext | Scope.Scope>;
```

## `@sewed/electron`

### `App`

Electron-specific application operations that require `ElectronContext`.

```ts
const App: {
    declare: (options: {
        readonly userModelId?: string;
        readonly name?: string;
        readonly desktopName?: string;
        readonly sandbox?: boolean;
    }) => MainDeclaration.Declaration;
    declareWillFinishLaunching: (run: () => void) => MainDeclaration.Declaration;
    claimInstance: (options?: MainApp.ClaimOptions) => Effect.Effect<MainApp.Instance, MainApp.SecondaryInstance | SewedError, ElectronContext | MainContext | Scope.Scope>;
    gpu: (kind?: Parameters<typeof MainApp.gpu>[0]) => Effect.Effect<Schema.Json, SewedError, ElectronContext | MainContext>;
    gpuFeatures: Effect.Effect<Record<string, string>, SewedError, ElectronContext | MainContext>;
    metrics: Effect.Effect<readonly {
        readonly pid: number;
        readonly type: string;
        readonly name?: string;
        readonly serviceName?: string;
        readonly creationTime: number;
        readonly sandboxed?: boolean;
        readonly cpu: {
            readonly percentCPUUsage: number;
            readonly cumulativeCPUUsage?: number;
            readonly idleWakeupsPerSecond: number;
        };
        readonly memory: {
            readonly workingSetSize: number;
            readonly peakWorkingSetSize: number;
            readonly privateBytes?: number;
        };
    }[], SewedError, ElectronContext | MainContext>;
    relaunch: (options?: Parameters<typeof MainApp.relaunch>[0]) => Effect.Effect<void, SewedError, ElectronContext | MainContext>;
    loginItems: Effect.Effect<{
        readonly openAtLogin: boolean;
        readonly wasOpenedAtLogin: boolean;
        readonly status: "enabled" | "not-found" | "not-registered" | "requires-approval";
    }, SewedError, ElectronContext | MainContext>;
    setLoginItems: (settings: Parameters<typeof MainApp.setLoginItems>[0]) => Effect.Effect<void, SewedError, ElectronContext | MainContext>;
    setBadge: (count: number) => Effect.Effect<void, SewedError, ElectronContext | MainContext>;
    badge: Effect.Effect<number, SewedError, ElectronContext | MainContext>;
    configureHostResolver: (options: Parameters<typeof MainApp.configureHostResolver>[0]) => Effect.Effect<void, SewedError, ElectronContext | MainContext>;
    fileIcon: (path: string, size?: Parameters<typeof MainApp.fileIcon>[1]) => Effect.Effect<Uint8Array<ArrayBufferLike>, SewedError, ElectronContext | MainContext>;
    taskbar: {
        jumpListSettings: Effect.Effect<{
            readonly minItems: number;
            readonly removedItems: readonly {
                readonly type?: "file" | "separator" | "task";
                readonly path?: string;
                readonly program?: string;
                readonly args?: string;
                readonly title?: string;
                readonly description?: string;
                readonly iconPath?: string;
                readonly iconIndex?: number;
                readonly workingDirectory?: string;
            }[];
        }, SewedError, ElectronContext | MainContext>;
        setUserTasks: (tasks: Parameters<typeof MainApp.taskbar.setUserTasks>[0]) => Effect.Effect<void, SewedError, ElectronContext | MainContext>;
        setJumpList: (categories: Parameters<typeof MainApp.taskbar.setJumpList>[0]) => Effect.Effect<void, SewedError, ElectronContext | MainContext>;
    };
};
```

### `BaseWindow`

Electron-only BaseWindow (without an embedded WebContents).

```ts
const BaseWindow: {
    make: (options?: Parameters<typeof MainBaseWindow.make>[0]) => Effect.Effect<MainBaseWindow.Handle, SewedError, ElectronContext | MainContext | Scope.Scope>;
};
```

### `BrowserWindow`

Electron-only Chromium BrowserWindow with offscreen, webviewTag, and fenced automation.

```ts
const BrowserWindow: {
    make: <const A extends Parameters<typeof MainBrowserWindow.make>[0]>(options?: A) => Effect.Effect<MainBrowserWindow.Handle<{
        readonly evaluate?: true;
        readonly devtools?: readonly [string, ...string[]];
        readonly input?: true;
    }>, SewedError, ElectronContext | MainContext | Scope.Scope>;
};
```

### `CommandLine`

```ts
const CommandLine: ElectronScopedModule<typeof MainCommandLine>;
```

### `ContentTracing`

```ts
const ContentTracing: ElectronScopedModule<typeof MainContentTracing>;
```

### `Declaration`

#### `Declaration.Declaration`

An inert value `App.run` applies synchronously before Electron is ready. Making one runs
nothing, and it is not an Effect: a program cannot yield one after readiness.

```ts
interface Declaration {
  readonly [identity]: true;
}
```

#### `Declaration.Entry`

What `App.run`'s list holds: a declaration, or a synchronous thunk `App.run` calls for one.

```ts
type Entry = Declaration | (() => Declaration);
```

#### `Declaration.make`

Makes a declaration from a name and the synchronous step that applies it. Every `declare` in
Sewed is built on this, and a package with its own pre-readiness step (`@sewed/forge`'s crash
reporter) uses it directly. A throw from `apply` fails startup with code `Startup`, naming the
declaration.

```ts
const make: (name: string, apply: () => void) => Declaration;
```

### `DesktopCapturer`

```ts
const DesktopCapturer: ElectronScopedModule<typeof MainDesktopCapturer>;
```

### `Download`

```ts
const Download: ElectronScopedModule<typeof MainDownload>;
```

### `ElectronContext`

```ts
class ElectronContext extends ElectronContext_base {}
```

### `Gpu`

#### `Gpu.declare`

Declares GPU settings that must precede readiness; `acceleration: false` disables the GPU.

```ts
const declare: (options: Options) => Declaration;
```

#### `Gpu.Options`

```ts
type Options = Gpu;
```

### `GuestView`

Electron-only Chromium guest views (`ElectronContext`-scoped, preserving automation typing).

```ts
const GuestView: {
    readonly HostPolicy: typeof GuestViewTypes.HostPolicy;
    readonly InputPolicy: typeof GuestViewTypes.InputPolicy;
    readonly Settings: typeof GuestViewTypes.Settings;
    readonly WebRtcPolicy: typeof GuestViewTypes.WebRtcPolicy;
    readonly capability: typeof GuestViewTypes.capability;
    readonly protocol: typeof GuestViewTypes.protocol;
    readonly make: <const A extends Automation.Declaration = Record<string, never>>(options: GuestViewTypes.Options<A>) => Effect.Effect<MainGuestView.Handle<A>, SewedError, MainContext | ElectronContext | Scope.Scope>;
    readonly native: (guest: MainGuestView.Handle, policy: GuestViewTypes.HostPolicy) => Layer.Layer<typeof GuestViewTypes.capability, SewedError, MainContext | ElectronContext>;
};
```

### `Image`

```ts
const Image: ElectronScopedModule<typeof MainImage>;
```

### `ImageView`

```ts
const ImageView: ElectronScopedModule<typeof MainImageView>;
```

### `InAppPurchase`

```ts
const InAppPurchase: ElectronScopedModule<typeof MainInAppPurchase>;
```

### `layerWithElectron`

Marks a Layer as requiring `ElectronContext` so non-Electron hosts reject it at compile time.

```ts
const layerWithElectron: <ROut, E, RIn>(layer: Layer.Layer<ROut, E, RIn>) => Layer.Layer<ROut, E, RIn | ElectronContext>;
```

### `MainContext`

```ts
class MainContext extends MainContext_base {}
export type { MainContext as MainContext };
```

### `NativeTheme`

```ts
const NativeTheme: ElectronScopedModule<typeof MainNativeTheme>;
```

### `Net`

```ts
const Net: ElectronScopedModule<typeof MainNet>;
```

### `NetLog`

```ts
const NetLog: ElectronScopedModule<typeof MainNetLog>;
```

### `Paths`

#### `Paths.declare`

Declares absolute application paths set before readiness: every entry is checked, then every declared
directory is created (recursively) before any path is set — `exe` and `module` name files and
are never created — so a declared directory exists once the program starts.

```ts
const declare: (table: Table) => Declaration;
```

#### `Paths.Table`

```ts
type Table = PathTable;
```

### `PowerMonitor`

```ts
const PowerMonitor: ElectronScopedModule<typeof MainPowerMonitor>;
```

### `PowerSaveBlocker`

```ts
const PowerSaveBlocker: ElectronScopedModule<typeof MainPowerSaveBlocker>;
```

### `Protocol`

Electron-only custom URI protocol registration (`ElectronContext`-scoped).

```ts
const Protocol: {
    Privileges: Schema.Struct<{
        readonly standard: Schema.optionalKey<Schema.Boolean>;
        readonly secure: Schema.optionalKey<Schema.Boolean>;
        readonly supportFetchAPI: Schema.optionalKey<Schema.Boolean>;
        readonly corsEnabled: Schema.optionalKey<Schema.Boolean>;
        readonly stream: Schema.optionalKey<Schema.Boolean>;
        readonly serviceWorkers: Schema.optionalKey<Schema.Boolean>;
        readonly codeCache: Schema.optionalKey<Schema.Boolean>;
    }>;
    scheme: (name: string, privileges?: MainProtocol.Privileges) => MainProtocol.Scheme;
    declare: (...schemes: ReadonlyArray<MainProtocol.Scheme>) => MainDeclaration.Declaration;
    handle: <E, R>(...args: Parameters<typeof MainProtocol.handle<E, R>>) => Effect.Effect<void, SewedError, MainContext | ElectronContext | Scope.Scope | R>;
    handleWeb: (...args: Parameters<typeof MainProtocol.handleWeb>) => Effect.Effect<void, SewedError, MainContext | ElectronContext | Scope.Scope>;
    serveFiles: (...args: Parameters<typeof MainProtocol.serveFiles>) => Effect.Effect<void, SewedError, MainContext | ElectronContext | Scope.Scope>;
};
```

### `PushNotifications`

```ts
const PushNotifications: ElectronScopedModule<typeof MainPushNotifications>;
```

### `run`

Open a window in Electron main and load the default renderer.

```ts
import { Effect } from "effect";
import { App, BrowserWindow } from "@sewed/core/desktop";
import { run } from "@sewed/electron";

const program = Effect.gen(function* () {
  const win = yield* BrowserWindow.make({ title: "Notes" });
  const page = yield* App.renderer();
  yield* win.webContents.load(page);
});

run(program);
```

Runs a portable Sewed desktop program (or an Electron-specific program requiring
`ElectronContext`) on the Electron host. Provides `MainContext`, `DesktopHost`, and
`ElectronContext` in a single application scope.

```ts
function run<E>(
  program: Effect.Effect<unknown, E, DesktopContext | ElectronContext | Scope.Scope>,
  options?: RunOptions,
): ReturnType<typeof MainApp.run>;
function run<E>(
  declarations: ReadonlyArray<MainDeclaration.Entry>,
  program: Effect.Effect<unknown, E, DesktopContext | ElectronContext | Scope.Scope>,
): ReturnType<typeof MainApp.run>;
```

### `RunOptions`

```ts
interface RunOptions extends MainApp.RunOptions {
  /** Pre-readiness Electron declarations (`App.declare`, `Paths.declare`, `CommandLine.declare`). */
  readonly declarations?: ReadonlyArray<MainDeclaration.Entry>;
}
```

### `SafeStorage`

Electron-only OS credential encryption (`safeStorage`).

```ts
const SafeStorage: {
    availability: Effect.Effect<{
        readonly available: boolean;
        readonly backend: string;
    }, SewedError, ElectronContext | MainContext>;
    allowPlainText: Effect.Effect<void, SewedError, ElectronContext | MainContext>;
    encrypt: (value: Parameters<typeof MainSafeStorage.encrypt>[0]) => Effect.Effect<{
        readonly version: 1;
        readonly backend: string;
        readonly bytes: Uint8Array<ArrayBufferLike>;
    }, SewedError, ElectronContext | MainContext>;
    decrypt: (value: Parameters<typeof MainSafeStorage.decrypt>[0]) => Effect.Effect<Redacted.Redacted<string>, SewedError, ElectronContext | MainContext>;
};
```

### `Session`

Electron-only full Chromium Session (`fromPath`, interception, protocols, permissions).

```ts
const Session: {
    defaultSession: Effect.Effect<MainSession.Handle, SewedError, ElectronContext | MainContext>;
    fromPartition: (partition: Parameters<typeof MainSession.fromPartition>[0]) => Effect.Effect<MainSession.Handle, SewedError, ElectronContext | MainContext>;
    fromPath: (directory: string, options?: Parameters<typeof MainSession.fromPath>[1]) => Effect.Effect<MainSession.Handle, SewedError, ElectronContext | MainContext>;
};
```

### `streamWithElectron`

Marks a Stream as requiring `ElectronContext` so non-Electron hosts reject it at compile time.

```ts
const streamWithElectron: <A, E, R>(stream: Stream.Stream<A, E, R>) => Stream.Stream<A, E, R | ElectronContext>;
```

### `SystemPreferences`

```ts
const SystemPreferences: ElectronScopedModule<typeof MainSystemPreferences>;
```

### `TouchBar`

```ts
const TouchBar: ElectronScopedModule<typeof MainTouchBar>;
```

### `View`

```ts
const View: ElectronScopedModule<typeof MainView>;
```

### `WebContentsView`

```ts
const WebContentsView: ElectronScopedModule<typeof MainWebContentsView>;
```

### `withElectron`

Marks an Effect as requiring `ElectronContext` so non-Electron hosts reject it at compile time.

```ts
const withElectron: <A, E, R>(effect: Effect.Effect<A, E, R>) => Effect.Effect<A, E, R | ElectronContext>;
```

## `@sewed/electrobun`

### `BrowserView`

Electrobun-specific standalone/child `BrowserView` (requires `ElectrobunContext`).

```ts
const BrowserView: {
    make: (options?: ElectrobunBrowserViewOptions) => Effect.Effect<BrowserViewHandle, SewedError, ElectrobunContext | Scope.Scope>;
};
```

### `BrowserViewHandle`

Scoped handle for a standalone or embedded Electrobun `BrowserView` (`ElectrobunContext`).

```ts
interface BrowserViewHandle {
  readonly id: number;
  readonly windowId: number;
  readonly loadURL: (url: string) => Effect.Effect<void, SewedError, ElectrobunContext>;
  readonly loadHTML: (html: string) => Effect.Effect<void, SewedError, ElectrobunContext>;
  readonly setNavigationRules: (
    rules: ReadonlyArray<string>,
  ) => Effect.Effect<void, SewedError, ElectrobunContext>;
  readonly findInPage: (
    text: string,
    options?: {
      readonly forward?: boolean;
      readonly matchCase?: boolean;
    },
  ) => Effect.Effect<void, SewedError, ElectrobunContext>;
  readonly stopFindInPage: Effect.Effect<void, SewedError, ElectrobunContext>;
  readonly setPageZoom: (zoom: number) => Effect.Effect<void, SewedError, ElectrobunContext>;
  readonly pageZoom: Effect.Effect<number, SewedError, ElectrobunContext>;
  readonly openDevTools: Effect.Effect<void, SewedError, ElectrobunContext>;
  readonly closeDevTools: Effect.Effect<void, SewedError, ElectrobunContext>;
  readonly remove: Effect.Effect<void, SewedError, ElectrobunContext>;
}
```

### `BuildConfig`

Electrobun-specific build metadata (requires `ElectrobunContext`).

```ts
const BuildConfig: {
    current: Effect.Effect<ElectrobunBuildConfig, SewedError, ElectrobunContext>;
};
```

### `bundleAssetUrl`

Resolves a bundled asset under Electrobun's `Resources/app/bun/` directory to a `file:` URL,
working uniformly in flat dev builds, AOT `.jsc` bytecode builds, and standalone `bun build --compile`
executables (where `import.meta.url` points into `/$bunfs`). Rejects parent-directory escapes.

```ts
const bundleAssetUrl: (assetPath: string) => URL;
```

### `CreatedElectrobunDriver`

```ts
interface CreatedElectrobunDriver {
  readonly driver: DesktopDriver;
  readonly serverPort: () => Promise<number>;
  readonly preloadForWindow: (windowId: string) => string | undefined;
  readonly tokenForWindow: (windowId: string) => string | undefined;
}
```

### `createWebSocketBridge`

Typed `ConnectionBridge` over Sewed's authenticated loopback WebSocket (`LoopbackServer`).
Runs in browser webviews (injected by `generatePreloadScript`) and directly in Node/Bun tests.

```ts
const createWebSocketBridge: (options: WebSocketBridgeOptions) => ConnectionBridge & {
    readonly closeSocket: () => void;
};
```

### `Dock`

Electrobun-specific Dock helpers (requires `ElectrobunContext`).

```ts
const Dock: {
    isSupported: Effect.Effect<boolean, SewedError, ElectrobunContext>;
    setBadge: (label: string) => Effect.Effect<boolean, SewedError, ElectrobunContext>;
    setProgress: (progress: number | null) => Effect.Effect<boolean, SewedError, ElectrobunContext>;
    setMenu: (items: Array<ElectrobunMenuItemConfig> | null) => Effect.Effect<boolean, SewedError, ElectrobunContext>;
};
```

### `ElectrobunBrowserView`

```ts
interface ElectrobunBrowserView {
  readonly id: number;
  readonly windowId: number;
  url: string | null;
  loadURL(url: string): void;
  loadHTML(html: string): void;
  setNavigationRules(rules: Array<string>): void;
  findInPage(
    searchText: string,
    options?: {
      forward?: boolean;
      matchCase?: boolean;
    },
  ): void;
  stopFindInPage(): void;
  openDevTools(): void;
  closeDevTools(): void;
  setPageZoom(zoomLevel: number): void;
  getPageZoom(): number;
  executeJavascript(js: string): void;
  remove(): void;
  on(
    name:
      | "will-navigate"
      | "did-navigate"
      | "did-navigate-in-page"
      | "did-commit-navigation"
      | "dom-ready"
      | "download-started"
      | "download-progress"
      | "download-completed"
      | "download-failed",
    handler: (event: unknown) => void,
  ): void;
}
```

### `ElectrobunBrowserViewOptions`

```ts
interface ElectrobunBrowserViewOptions {
  readonly url?: string | null;
  readonly html?: string | null;
  readonly preload?: string | null;
  readonly viewsRoot?: string | null;
  readonly allowedProtocols?: {
    readonly views?: boolean;
    readonly appData?: boolean;
  };
  readonly renderer?: "native" | "cef";
  readonly partition?: string | null;
  readonly frame?: ElectrobunRectangle;
  readonly hostWebviewId?: number;
  readonly autoResize?: boolean;
  readonly windowId?: number;
  readonly navigationRules?: string | null;
  readonly sandbox?: boolean;
  readonly startTransparent?: boolean;
  readonly startPassthrough?: boolean;
  readonly spellCheck?: boolean;
}
```

### `ElectrobunBrowserWindow`

```ts
interface ElectrobunBrowserWindow {
  readonly id: number;
  title: string;
  readonly webview: ElectrobunBrowserView;
  setTitle(title: string): void;
  close(): void;
  requestClose(): void;
  activate(): void;
  show(): void;
  showInactive(): void;
  hide(): void;
  isVisible(): boolean;
  minimize(): void;
  unminimize(): void;
  isMinimized(): boolean;
  maximize(): void;
  unmaximize(): void;
  isMaximized(): boolean;
  setFullScreen(fullScreen: boolean): void;
  isFullScreen(): boolean;
  setAlwaysOnTop(alwaysOnTop: boolean): void;
  isAlwaysOnTop(): boolean;
  setPosition(x: number, y: number): void;
  center(): void;
  setSize(width: number, height: number): void;
  setFrame(x: number, y: number, width: number, height: number): void;
  getFrame(): ElectrobunRectangle;
  setPageZoom(zoomLevel: number): void;
  getPageZoom(): number;
  on(name: string, handler: (event: unknown) => void): void;
}
```

### `ElectrobunBuildConfig`

```ts
interface ElectrobunBuildConfig {
  readonly defaultRenderer?: "native" | "cef";
  readonly isPackaged?: boolean;
  readonly runtime?: {
    readonly exitOnLastWindowClosed?: boolean;
  };
}
```

### `ElectrobunContext`

```ts
class ElectrobunContext extends ElectrobunContext_base {}
```

### `ElectrobunCookie`

```ts
interface ElectrobunCookie {
  readonly name: string;
  readonly value: string;
  readonly domain?: string;
  readonly path?: string;
  readonly secure?: boolean;
  readonly httpOnly?: boolean;
  readonly sameSite?: "no_restriction" | "lax" | "strict";
  readonly expirationDate?: number;
}
```

### `ElectrobunCookieFilter`

```ts
interface ElectrobunCookieFilter {
  readonly url?: string;
  readonly name?: string;
  readonly domain?: string;
  readonly path?: string;
  readonly secure?: boolean;
  readonly session?: boolean;
}
```

### `ElectrobunDisplay`

```ts
interface ElectrobunDisplay {
  readonly id: number;
  readonly bounds: ElectrobunRectangle;
  readonly workArea: ElectrobunRectangle;
  readonly scaleFactor: number;
  readonly isPrimary: boolean;
}
```

### `ElectrobunDriverOptions`

```ts
interface ElectrobunDriverOptions {
  /** Override `renderer` ("native" or "cef") passed to `new BrowserWindow(...)`. */
  readonly renderer?: "native" | "cef";
  /** Optional explicit renderer URL overrides keyed by surface name (e.g. `"main"`). */
  readonly renderers?: Readonly<Record<string, URL | string>>;
  /** Optional base directory for `App.asset(...)` worker/utility resolution (defaults to `Resources/app/bun/`). */
  readonly assetsDir?: string;
  /** Opt into structured-clone IPC for utilities carrying large binary messages. */
  readonly utilitySerialization?: "json" | "advanced";
  /** Optional custom `saveFileDialog` implementation when the Electrobun runtime omits one. */
  readonly dialogs?: {
    readonly save?: (options: Dialog.SaveOptions) => Promise<Dialog.SaveResult>;
  };
  /** Optional pre-configured application name/version metadata when `BuildConfig` does not report it. */
  readonly appInfo?: {
    readonly name?: string;
    readonly version?: string;
  };
  /** Internal callback invoked when shutdown is approved (used by `Electrobun.run`). */
  readonly onShutdownApproved?: (code?: number) => boolean;
}
```

### `ElectrobunEvent`

Structural TypeScript contracts matching the Electrobun 2.x `electrobun/main` SDK projected by
Hutch (`.hutch/devkit/api/sdks/main/index.ts`). Kept dependency-free so `@sewed/electrobun`
builds and tests cleanly in Node and Bun without requiring `.hutch/devkit` at library compile time.

```ts
interface ElectrobunEvent<Data = unknown, Response = unknown> {
  readonly name?: string;
  readonly data: Data;
  response?: Response;
  readonly responseWasSet?: boolean;
  clearResponse?: () => void;
}
```

### `ElectrobunEventEmitter`

```ts
interface ElectrobunEventEmitter {
  on(event: string, listener: (event: unknown) => void): void;
  off(event: string, listener: (event: unknown) => void): void;
  removeListener?(event: string, listener: (event: unknown) => void): void;
}
```

### `ElectrobunGpuWindow`

```ts
interface ElectrobunGpuWindow {
  readonly id: number;
  readonly wgpuViewId: number;
  readonly ptr: unknown;
  title: string;
  setTitle(title: string): void;
  close(): void;
  requestClose(): void;
  activate(): void;
  show(): void;
  showInactive(): void;
  hide(): void;
  isVisible(): boolean;
  minimize(): void;
  unminimize(): void;
  isMinimized(): boolean;
  maximize(): void;
  unmaximize(): void;
  isMaximized(): boolean;
  setFullScreen(fullScreen: boolean): void;
  isFullScreen(): boolean;
  setAlwaysOnTop(alwaysOnTop: boolean): void;
  isAlwaysOnTop(): boolean;
  setPosition(x: number, y: number): void;
  center?(): void;
  setSize?(width: number, height: number): void;
  setFrame?(x: number, y: number, width: number, height: number): void;
  getFrame?(): ElectrobunRectangle;
  on?(name: string, handler: (event: unknown) => void): void;
}
```

### `ElectrobunGpuWindowOptions`

```ts
interface ElectrobunGpuWindowOptions {
  readonly title?: string;
  readonly frame?: {
    readonly x?: number;
    readonly y?: number;
    readonly width: number;
    readonly height: number;
  };
  readonly styleMask?: Record<string, boolean>;
  readonly titleBarStyle?: "hidden" | "hiddenInset" | "default";
  readonly transparent?: boolean;
  readonly activate?: boolean;
  readonly trafficLightOffset?: ElectrobunPoint;
}
```

### `ElectrobunMenuItemConfig`

```ts
type ElectrobunMenuItemConfig =
  | {
      readonly type: "divider" | "separator";
    }
  | {
      readonly type?: "normal";
      readonly label?: string;
      readonly action?: string;
      readonly role?: string;
      readonly accelerator?: string;
      readonly data?: unknown;
      readonly enabled?: boolean;
      readonly checked?: boolean;
      readonly hidden?: boolean;
      readonly tooltip?: string;
      readonly submenu?: Array<ElectrobunMenuItemConfig>;
    };
```

### `ElectrobunModule`

Structural contract matching `import * as Electrobun from "electrobun/main"`.

```ts
interface ElectrobunModule {
  readonly BrowserWindow: new (options?: ElectrobunWindowOptions) => ElectrobunBrowserWindow;
  readonly BrowserView?: new (options?: ElectrobunBrowserViewOptions) => ElectrobunBrowserView;
  readonly GpuWindow?: new (options?: ElectrobunGpuWindowOptions) => ElectrobunGpuWindow;
  readonly WGPUView?: new (options?: ElectrobunWGPUViewOptions) => ElectrobunWGPUView;
  readonly Tray: new (options?: {
    readonly title?: string;
    readonly image?: string;
    readonly template?: boolean;
    readonly width?: number;
    readonly height?: number;
  }) => ElectrobunTray;
  readonly Utils: ElectrobunUtils;
  readonly ApplicationMenu: {
    setApplicationMenu(menu: Array<ElectrobunMenuItemConfig>): void;
    on(name: "application-menu-clicked", handler: (event: unknown) => void): void;
  };
  readonly ContextMenu: {
    showContextMenu(menu: Array<ElectrobunMenuItemConfig>): void;
    on(name: "context-menu-clicked", handler: (event: unknown) => void): void;
  };
  readonly Dock: {
    isSupported(): boolean;
    setMenu(menu: Array<ElectrobunMenuItemConfig> | null): boolean;
    setBadge(label: string): boolean;
    setProgress(progress: number | null): boolean;
    on(name: "dock-menu-clicked", handler: (event: unknown) => void): () => void;
  };
  readonly Screen: {
    getPrimaryDisplay(): ElectrobunDisplay;
    getAllDisplays(): Array<ElectrobunDisplay>;
    getCursorScreenPoint(): ElectrobunPoint;
    captureRegion(rectangle: ElectrobunRectangle): Uint8Array | null;
    getMouseButtons(): bigint;
  };
  readonly GlobalShortcut: {
    register(accelerator: string, callback: () => void): boolean;
    unregister(accelerator: string): boolean;
    unregisterAll(): void;
    isRegistered(accelerator: string): boolean;
  };
  readonly Session: {
    fromPartition(partition: string): ElectrobunSessionInstance;
    readonly defaultSession: ElectrobunSessionInstance;
  };
  readonly Updater?: ElectrobunUpdater;
  readonly BuildConfig?: {
    getSync(): ElectrobunBuildConfig;
  };
  readonly default?: {
    readonly events?: ElectrobunEventEmitter;
  };
  readonly events?: ElectrobunEventEmitter;
}
```

### `ElectrobunNativeHandle`

```ts
type ElectrobunNativeHandle = number | bigint | object | null;
```

### `ElectrobunPaths`

```ts
interface ElectrobunPaths {
  readonly home: string;
  readonly appData: string;
  readonly config: string;
  readonly cache: string;
  readonly temp: string;
  readonly logs: string;
  readonly documents: string;
  readonly downloads: string;
  readonly desktop: string;
  readonly pictures: string;
  readonly music: string;
  readonly videos: string;
  readonly userData: string;
  readonly userCache: string;
  readonly userLogs: string;
}
```

### `ElectrobunPoint`

```ts
interface ElectrobunPoint {
  readonly x: number;
  readonly y: number;
}
```

### `ElectrobunRectangle`

```ts
interface ElectrobunRectangle {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}
```

### `ElectrobunSessionInstance`

```ts
interface ElectrobunSessionInstance {
  readonly partition: string;
  readonly cookies: {
    get(filter?: ElectrobunCookieFilter): Array<ElectrobunCookie>;
    set(cookie: ElectrobunCookie): boolean;
    remove(url: string, name: string): boolean;
    clear(): void;
  };
  clearStorageData(types?: Array<ElectrobunStorageType> | "all"): void;
}
```

### `ElectrobunStorageType`

```ts
type ElectrobunStorageType =
  | "cookies"
  | "localStorage"
  | "sessionStorage"
  | "indexedDB"
  | "webSQL"
  | "cache"
  | "all";
```

### `ElectrobunTray`

```ts
interface ElectrobunTray {
  readonly id: number;
  visible: boolean;
  setTitle(title: string): void;
  setImage(imgPath: string): void;
  setMenu(menu: Array<ElectrobunMenuItemConfig>): void;
  setVisible(visible: boolean): void;
  getBounds(): ElectrobunRectangle;
  on(name: "tray-clicked", handler: (event: unknown) => void): void;
  remove(): void;
}
```

### `ElectrobunUpdater`

```ts
interface ElectrobunUpdater {
  checkForUpdate(): Promise<{
    readonly version: string;
    readonly hash: string;
    readonly updateAvailable: boolean;
    readonly updateReady: boolean;
    readonly error: string;
  }>;
  downloadUpdate(): Promise<void>;
  applyUpdate(): Promise<void>;
  localInfo?: {
    version(): Promise<string>;
    hash(): Promise<string>;
    channel(): Promise<string>;
    name(): Promise<string>;
  };
}
```

### `ElectrobunUtils`

```ts
interface ElectrobunUtils {
  readonly paths: ElectrobunPaths;
  moveToTrash(path: string): boolean | void;
  showItemInFolder(path: string): boolean | void;
  openExternal(url: string): boolean;
  openPath(path: string): boolean;
  setDockIconVisible(visible: boolean): void;
  isDockIconVisible(): boolean;
  showNotification(options: {
    readonly title: string;
    readonly body?: string;
    readonly subtitle?: string;
    readonly silent?: boolean;
    readonly id?: string;
  }): string;
  onNotificationClick(callback: (notification: { readonly id?: string }) => void): () => void;
  quit(code?: number): boolean;
  openFileDialog(opts?: {
    readonly startingFolder?: string;
    readonly allowedFileTypes?: string;
    readonly canChooseFiles?: boolean;
    readonly canChooseDirectory?: boolean;
    readonly allowsMultipleSelection?: boolean;
  }): Promise<Array<string>>;
  saveFileDialog?: (opts?: {
    readonly startingFolder?: string;
    readonly defaultName?: string;
    readonly allowedFileTypes?: string;
  }) => Promise<string | null>;
  showMessageBox(opts?: {
    readonly type?: "info" | "warning" | "error" | "question";
    readonly title?: string;
    readonly message?: string;
    readonly detail?: string;
    readonly buttons?: Array<string>;
    readonly defaultId?: number;
    readonly cancelId?: number;
  }): Promise<{
    readonly response: number;
  }>;
  clipboardReadText(): string | null;
  clipboardWriteText(text: string): void;
  clipboardReadImage(): Uint8Array | null;
  clipboardWriteImage(pngData: Uint8Array): void;
  clipboardClear(): void;
  clipboardAvailableFormats(): Array<string>;
}
```

### `ElectrobunWGPUView`

```ts
interface ElectrobunWGPUView {
  readonly id: number;
  readonly windowId: number;
  readonly ptr: unknown;
  readonly isRemoved: boolean;
  setFrame(x: number, y: number, width: number, height: number): void;
  setTransparent(transparent: boolean): void;
  setAlphaBlending(enabled: boolean): void;
  setPassthrough(passthrough: boolean): void;
  setHidden(hidden: boolean): void;
  getNativeHandle(): ElectrobunNativeHandle;
  remove(): void;
}
```

### `ElectrobunWGPUViewOptions`

```ts
interface ElectrobunWGPUViewOptions {
  readonly frame?: ElectrobunRectangle;
  readonly autoResize?: boolean;
  readonly windowId?: number;
  readonly startTransparent?: boolean;
  readonly startPassthrough?: boolean;
}
```

### `ElectrobunWindowOptions`

```ts
interface ElectrobunWindowOptions {
  readonly title?: string;
  readonly frame?: {
    readonly x?: number;
    readonly y?: number;
    readonly width: number;
    readonly height: number;
  };
  readonly url?: string | null;
  readonly html?: string | null;
  readonly preload?: string | null;
  readonly viewsRoot?: string | null;
  readonly allowedProtocols?: {
    readonly views?: boolean;
    readonly appData?: boolean;
  };
  readonly renderer?: "native" | "cef";
  readonly styleMask?: Record<string, boolean>;
  readonly titleBarStyle?: "hidden" | "hiddenInset" | "default";
  readonly transparent?: boolean;
  readonly hidden?: boolean;
  readonly navigationRules?: string | null;
  readonly sandbox?: boolean;
}
```

### `generatePreloadScript`

Generates a zero-dependency browser preload script injected into an Electrobun `BrowserWindow`.
Captures the loopback port and 256-bit per-window token inside a private closure and defines an
immutable `window.sewed` implementing Sewed's `ConnectionBridge`.

```ts
const generatePreloadScript: (port: number, token: string) => string;
```

### `GpuWindow`

Electrobun-specific native Dawn/WebGPU window (requires `ElectrobunContext`).

```ts
const GpuWindow: {
    make: (options?: ElectrobunGpuWindowOptions) => Effect.Effect<GpuWindowHandle, SewedError, ElectrobunContext | Scope.Scope>;
};
```

### `GpuWindowHandle`

Scoped handle for an Electrobun native Dawn/WebGPU window (`ElectrobunContext`).

```ts
interface GpuWindowHandle {
  readonly id: number;
  readonly wgpuViewId: number;
  readonly ptr: Effect.Effect<unknown, SewedError, ElectrobunContext>;
  readonly show: Effect.Effect<void, SewedError, ElectrobunContext>;
  readonly showInactive: Effect.Effect<void, SewedError, ElectrobunContext>;
  readonly hide: Effect.Effect<void, SewedError, ElectrobunContext>;
  readonly activate: Effect.Effect<void, SewedError, ElectrobunContext>;
  readonly close: Effect.Effect<void, SewedError, ElectrobunContext>;
  readonly setTitle: (title: string) => Effect.Effect<void, SewedError, ElectrobunContext>;
  readonly setFullScreen: (
    fullScreen: boolean,
  ) => Effect.Effect<void, SewedError, ElectrobunContext>;
  readonly setAlwaysOnTop: (
    alwaysOnTop: boolean,
  ) => Effect.Effect<void, SewedError, ElectrobunContext>;
  readonly setFrame: (
    frame: ElectrobunRectangle,
  ) => Effect.Effect<void, SewedError, ElectrobunContext>;
  readonly frame: Effect.Effect<ElectrobunRectangle, SewedError, ElectrobunContext>;
  readonly awaitClosed: Effect.Effect<void, never, ElectrobunContext>;
}
```

### `makeDriver`

Builds a scoped `DesktopDriver` over an `ElectrobunModule` (real Electrobun 2.x or a test double).

```ts
const makeDriver: (runtime: ElectrobunModule, options?: ElectrobunDriverOptions) => Effect.Effect<CreatedElectrobunDriver, SewedError, Scope.Scope>;
```

### `run`

Open a window in Bun. The Electrobun runner resolves the default renderer to the packaged view.

```ts
import { Effect } from "effect";
import { App, BrowserWindow } from "@sewed/core/desktop";
import { run } from "@sewed/electrobun";

const program = Effect.gen(function* () {
  const win = yield* BrowserWindow.make({ title: "Notes" });
  const page = yield* App.renderer();
  yield* win.webContents.load(page);
});

run(program);
```

Boots a portable Sewed desktop program (or an Electrobun-specific program requiring
`ElectrobunContext`) on Electrobun 2.x. Provides `MainContext`, `DesktopHost`, and
`ElectrobunContext` inside one application scope and runs clean scope teardown on quit.

```ts
const run: <E>(program: Effect.Effect<unknown, E, DesktopContext | ElectrobunContext | Scope.Scope>, options?: RunOptions) => Fiber.Fiber<number | undefined, E | SewedError>;
```

### `RunOptions`

```ts
interface RunOptions extends ElectrobunDriverOptions {
  /** Explicit `import * as Electrobun from "electrobun/main"` module; auto-imported when omitted. */
  readonly runtime?: ElectrobunModule;
  /**
   * Restores Bun's JIT tier-up policy to `1` via `Bun.unsafe.setJITPolicy(1)` right after the
   * Electrobun driver finishes booting (default `true`). Pairs with `--compile-jit-policy` so
   * one-shot startup code stays in the interpreter while steady-state RPC handlers JIT normally.
   */
  readonly resetJitPolicyAfterStartup?: boolean;
}
```

### `Screen`

Electrobun-specific native screen capture and mouse state (requires `ElectrobunContext`).

```ts
const Screen: {
    captureRegion: (bounds: ScreenSchema.Bounds) => Effect.Effect<Uint8Array | null, SewedError, ElectrobunContext>;
    mouseButtons: Effect.Effect<bigint, SewedError, ElectrobunContext>;
};
```

### `Updater`

Electrobun-specific Zig `bsdiff` auto-updater operations (requires `ElectrobunContext`).

```ts
const Updater: {
    checkForUpdate: Effect.Effect<{
        readonly version: string;
        readonly hash: string;
        readonly updateAvailable: boolean;
        readonly updateReady: boolean;
        readonly error: string;
    }, SewedError, ElectrobunContext>;
    downloadUpdate: Effect.Effect<void, SewedError, ElectrobunContext>;
    applyUpdate: Effect.Effect<void, SewedError, ElectrobunContext>;
};
```

### `WGPUView`

Electrobun-specific native WebGPU view (requires `ElectrobunContext`).

```ts
const WGPUView: {
    make: (options?: ElectrobunWGPUViewOptions) => Effect.Effect<WGPUViewHandle, SewedError, ElectrobunContext | Scope.Scope>;
};
```

### `WGPUViewHandle`

Scoped handle for an Electrobun native WebGPU surface view (`ElectrobunContext`).

```ts
interface WGPUViewHandle {
  readonly id: number;
  readonly windowId: number;
  readonly ptr: Effect.Effect<unknown, SewedError, ElectrobunContext>;
  readonly nativeHandle: Effect.Effect<unknown, SewedError, ElectrobunContext>;
  readonly setFrame: (
    frame: ElectrobunRectangle,
  ) => Effect.Effect<void, SewedError, ElectrobunContext>;
  readonly setTransparent: (
    transparent: boolean,
  ) => Effect.Effect<void, SewedError, ElectrobunContext>;
  readonly setAlphaBlending: (
    enabled: boolean,
  ) => Effect.Effect<void, SewedError, ElectrobunContext>;
  readonly setPassthrough: (
    passthrough: boolean,
  ) => Effect.Effect<void, SewedError, ElectrobunContext>;
  readonly setHidden: (hidden: boolean) => Effect.Effect<void, SewedError, ElectrobunContext>;
  readonly remove: Effect.Effect<void, SewedError, ElectrobunContext>;
}
```

## `@sewed/electrobun/vite`

### `electrobunAliases`

Maps `electrobun/*` SDK imports to the Hutch-projected `.hutch/devkit` sysroot for Vite builds.

```ts
const electrobunAliases: (devkitRoot?: string) => Array<ViteAlias>;
```

### `ViteAlias`

```ts
interface ViteAlias {
  readonly find: RegExp;
  readonly replacement: string;
}
```

## `@sewed/electrobun/aot`

### `AotBuildOptions`

Single-object form of `buildAot`.

```ts
interface AotBuildOptions extends AotCompileOptions, AotNativeOptions {
  /** Path to a fresh copy of a built Electrobun app. The build changes it in place. */
  readonly appDir: string;
  /** Defaults to `"compile"` for a standalone launcher with embedded bytecode. */
  readonly mode?: AotMode;
}
```

### `AotBuildResult`

```ts
interface AotBuildResult {
  readonly mode: AotMode;
  readonly appDir: string;
  readonly outputPath: string;
  readonly outputBytes: number;
  readonly compiledAssets: ReadonlyArray<string>;
  readonly prunedFiles: ReadonlyArray<string>;
}
```

### `AotBuildSettings`

Settings for `buildAot(appDir, settings)`. The mode determines which options apply.

```ts
type AotBuildSettings =
  | (AotCompileOptions & {
      readonly mode?: "compile";
    })
  | (AotBundleOptions & {
      readonly mode: "bytecode";
    })
  | (AotNativeOptions & {
      readonly mode: "native";
    });
```

### `AotBundleOptions`

```ts
interface AotBundleOptions extends AotProjectOptions {
  /** Map worker filenames in `Resources/app/bun/` to their source modules. */
  readonly workers?: Readonly<Record<string, string>>;
  /** Map utility filenames in `Resources/app/bun/` to their source modules. */
  readonly utilities?: Readonly<Record<string, string>>;
  /** Remove the updater and uninstaller if you distribute updates yourself. */
  readonly pruneUpdaterTools?: boolean;
  /** Files to remove from `Resources/app/bun/` after compilation. */
  readonly pruneBundleAssets?: ReadonlyArray<string>;
  /** Minify bundled code. Defaults to true. */
  readonly minify?: boolean;
  /** Set Bun's bytecode depth for the main module or worker and utility bytecode. */
  readonly bytecodeDepth?: number;
  /** Retain deprecated mutable setters on bundled ESM namespace objects. */
  readonly deprecatedNamespaceSetters?: boolean;
}
```

### `AotCheckSettings`

```ts
interface AotCheckSettings extends AotProjectOptions {
  /** Request compiler diagnostics with `--explain`. */
  readonly explain?: boolean | AotExplainMode;
}
```

### `AotCompileOptions`

```ts
interface AotCompileOptions extends AotLauncherOptions {
  /** Startup profiles from `recordBytecodeOrder` for Bun's bytecode layout. */
  readonly bytecodeOrder?: ReadonlyArray<string>;
  /** Startup JIT multiplier. Sewed restores the default policy after startup. */
  readonly jitPolicy?: number;
}
```

### `AotExplainMode`

```ts
type AotExplainMode = "text" | "json" | "guards" | "guards-json" | "allocations" | "forms" | "trim";
```

### `AotHardenOption`

```ts
type AotHardenOption = "proof-checks" | "bounds-checks" | "ignore-told-ranges";
```

### `AotLauncherOptions`

```ts
interface AotLauncherOptions extends AotBundleOptions {
  /** Executable filename. Defaults to `launcher` or `launcher.exe` on Windows. */
  readonly binaryName?: string;
  /** Remove the separate Bun interpreter and startup scripts. Native builds with utilities require Bun. */
  readonly pruneInterpreter?: boolean;
  /** Load `.env` at runtime. Defaults to false. */
  readonly autoloadDotenv?: boolean;
  /** Load `bunfig.toml` at runtime. Defaults to false. */
  readonly autoloadBunfig?: boolean;
  /** Load `tsconfig.json` at runtime. Defaults to false. */
  readonly autoloadTsconfig?: boolean;
  /** Load `package.json` at runtime. Defaults to false. */
  readonly autoloadPackageJson?: boolean;
  /** Windows PE subsystem and version metadata flags for standalone compiled launchers. */
  readonly windows?: AotWindowsOptions;
}
```

### `AotMode`

```ts
type AotMode = "compile" | "bytecode" | "native";
```

### `AotNativeOptions`

```ts
interface AotNativeOptions extends AotLauncherOptions {
  /** Trim the native binary, optionally specifying features and locales. */
  readonly trim?: boolean | AotTrimOptions;
  /** Profile files for native code layout. */
  readonly aotOrder?: ReadonlyArray<string>;
  /** Record native startup order. */
  readonly aotRecordOrder?: boolean;
  /** Enable specific Bun native compiler hardening passes. */
  readonly aotHarden?: ReadonlyArray<AotHardenOption>;
  /** Request compiler diagnostics with `--explain`. */
  readonly explain?: boolean | AotExplainMode;
  /** Block code generation with `eval` and `new Function`. */
  readonly disallowCodeGenerationFromStrings?: boolean | "strict";
}
```

### `AotProjectOptions`

```ts
interface AotProjectOptions {
  /** Main module, relative to the project root. Defaults to the starter's `src/main/app.ts`. */
  readonly entrypoint?: string;
  /** Electrobun SDK directory. Defaults to `.hutch/devkit`. */
  readonly devkitRoot?: string;
  /** Override the bundle's Bun executable. A check without a bundle uses Bun on PATH. */
  readonly bunPath?: string;
  /** Project root for all relative paths. Defaults to the current working directory. */
  readonly cwd?: string;
}
```

### `AotTrimOptions`

```ts
interface AotTrimOptions {
  /** Keep specific features/builtins that `--trim` would otherwise strip. */
  readonly allow?: ReadonlyArray<string>;
  /** Explicitly strip specific features/builtins under `--trim`. */
  readonly remove?: ReadonlyArray<string>;
  /** Restrict bundled ICU/Intl locales (e.g. `"en"` or `"en,pt-BR"`). */
  readonly locales?: string;
}
```

### `AotWindowsOptions`

Windows executable metadata and PE subsystem options for standalone compiled launchers.

```ts
interface AotWindowsOptions {
  /** Build with the Windows GUI subsystem (`--windows-hide-console`). Defaults to `true` on Windows. */
  readonly hideConsole?: boolean;
  /** Path to a `.ico` icon embedded into the compiled Windows executable. */
  readonly icon?: string;
  /** Windows PE ProductName metadata string. */
  readonly title?: string;
  /** Windows PE CompanyName / publisher metadata string. */
  readonly publisher?: string;
  /** Windows PE four-part numeric FileVersion string (for example `"1.2.3.0"`). */
  readonly version?: string;
  /** Windows PE FileDescription metadata string. */
  readonly description?: string;
  /** Windows PE LegalCopyright metadata string. */
  readonly copyright?: string;
}
```

### `buildAot`

```ts
import { buildAot } from "@sewed/electrobun/aot";

const { outputPath } = buildAot("build/dev-linux-x64/MyApp-dev");
```

Compile a copy of an Electrobun bundle in place. By default, the bundle's Bun compiles
`src/main/app.ts` into a standalone launcher. Native builds with utilities keep Bun.
Use `mode: "bytecode"` to keep the original launcher or check `checkAot(appDir).ok` before
selecting `mode: "native"`.

```ts
function buildAot(appDir: string, options?: AotBuildSettings): AotBuildResult;
function buildAot(options: AotBuildOptions): AotBuildResult;
```

### `buildStandaloneCompileArgs`

Builds the `bun build` argument list for standalone `"compile"` (JSC bytecode AOT) and
`"native"` (machine-code AOT) modes. Exported for deterministic inspection and testing.

```ts
const buildStandaloneCompileArgs: (params: {
    readonly mode: "compile" | "native";
    readonly bunBinary: string;
    readonly tsconfigPath: string;
    readonly launcherPath: string;
    readonly entryStubPath: string;
    readonly outfile: string;
    readonly options: AotBuildOptions;
    readonly cwd: string;
    readonly platform?: NodeJS.Platform;
}) => ReadonlyArray<string>;
```

### `BundleLayout`

```ts
interface BundleLayout {
  readonly appDir: string;
  readonly binDir: string;
  readonly resourcesDir: string;
  readonly bunDir: string;
  readonly bundledBun: string;
  readonly defaultBinaryName: string;
}
```

### `checkAot`

```ts
import { checkAot } from "@sewed/electrobun/aot";

const check = checkAot("build/dev-linux-x64/MyApp-dev");
if (!check.ok) console.error(check.stderr || check.stdout);
```

Check whether Bun can compile the main module to native code. Pass the same bundle as
`buildAot` to check its compiler, or call `checkAot()` to use Bun on PATH.
An unsupported compiler returns `supported: false`. Inspect `ok` before building.

```ts
function checkAot(appDir: string, options?: AotCheckSettings): CheckAotResult;
function checkAot(options?: CheckAotOptions): CheckAotResult;
```

### `CheckAotOptions`

```ts
interface CheckAotOptions extends AotCheckSettings {
  /** Use the same Bun executable that will build this bundle. */
  readonly appDir?: string;
}
```

### `CheckAotResult`

```ts
interface CheckAotResult {
  readonly ok: boolean;
  readonly supported: boolean;
  readonly exitCode: number;
  readonly stdout: string;
  readonly stderr: string;
}
```

### `generateAotLauncherSource`

Generates the minimal native FFI launcher source used by `bun build --compile --bytecode`
to start `libElectrobunCore` on the main OS thread while running the AOT-compiled Sewed
entrypoint in its embedded Worker.

```ts
const generateAotLauncherSource: (workerSpecifier: string) => string;
```

### `recordBytecodeOrder`

Records a Bun PGO bytecode order file (`BUN_BYTECODE_ORDER_OUT`) from a compiled Electrobun
AOT executable without entering the native GUI event loop (whose C++ `_exit(0)` bypasses
Bun's exit flush). Pass the file to `buildAot(bundle, { bytecodeOrder: [result.outputPath] })`.

```ts
const recordBytecodeOrder: (options: RecordBytecodeOrderOptions) => RecordBytecodeOrderResult;
```

### `RecordBytecodeOrderOptions`

```ts
interface RecordBytecodeOrderOptions {
  /** Path to the compiled Electrobun AOT executable (e.g. `result.outputPath` from `buildAot`). */
  readonly binaryPath: string;
  /** Destination path for the recorded Bun PGO bytecode order file. */
  readonly outputPath: string;
  /** Startup sampling duration in milliseconds before the launcher flushes the order file (default `800`). */
  readonly durationMs?: number;
  /** Maximum wall-clock timeout in milliseconds for the recording process (default `15000`). */
  readonly timeoutMs?: number;
  /** Optional extra environment variables passed to the recording process. */
  readonly env?: Readonly<Record<string, string>>;
  /** Working directory for resolving relative paths (default `process.cwd()`). */
  readonly cwd?: string;
}
```

### `RecordBytecodeOrderResult`

```ts
interface RecordBytecodeOrderResult {
  readonly outputPath: string;
  readonly bytes: number;
  readonly entries: number;
}
```

### `resolveBundleLayout`

Resolves the binary, Resources, and `app/bun` directories inside a built Electrobun app bundle
on Linux, Windows, and macOS (`.app` or `.app/Contents`).

```ts
const resolveBundleLayout: (appDir: string) => BundleLayout;
```

## `@sewed/react`

### `ActionServices`

```ts
type ActionServices = Services | Scope.Scope;
```

### `ActionState`

```ts
type State<A, E> =
  | {
      readonly status: "idle";
    }
  | {
      readonly status: "running";
    }
  | {
      readonly status: "success";
      readonly value: A;
    }
  | {
      readonly status: "failure";
      readonly cause: Cause.Cause<E | SewedError>;
    }
  | {
      readonly status: "interrupted";
    };
export type { State as ActionState };
```

### `connect`

Connects this document to main outside React. The store is `connecting` until the handshake
completes, `ready` while the document's scope lives, and `unavailable` when the page has no
Sewed preload, the handshake fails, or the connection ends. Registers as `documentStore()`'s
store, closing whatever `connect` had registered before it.

```ts
const connect: (entry: Renderer.Entry) => RuntimeStore;
```

### `documentStore`

The document's one runtime store: the last stand-in still open, or whatever `connect` last
registered, or the static `unavailable` store a plain web page — nothing ever connected —
answers. `RuntimeProvider` reads this when it is given no `store` prop.

```ts
const documentStore: () => RuntimeStore;
```

### `mount`

Mounts a root for the caller's scope. Selectors resolve when the Effect executes.

```ts
const mount: (container: Element | string, children: ReactNode) => Effect.Effect<void, SewedError, ActionServices>;
```

### `ResourceServices`

```ts
type ResourceServices = ClientContext | RendererContext;
```

### `ResourceState`

```ts
type State<A, E> =
  | {
      readonly status: "loading";
    }
  | {
      readonly status: "ready";
      readonly value: A;
    }
  | {
      readonly status: "releasing";
    }
  | {
      readonly status: "released";
    }
  | {
      readonly status: "failure";
      readonly cause: Cause.Cause<E | SewedError>;
    };
export type { State as ResourceState };
```

### `RuntimeProvider`

Provides a connected runtime to a React tree the application already owns. `store` is
optional: omitted, this reads `documentStore()` — the store `connect` last registered for this
document, or the static `unavailable` store when nothing has. Every hook memoizes on the store
itself, which is stable across connecting, ready and unavailable, so no hook below this
provider ever remounts as the runtime arrives or goes away.

```ts
const RuntimeProvider: ({ store, children, }: {
    readonly store?: ConnectionRuntimeStore;
    readonly children?: ReactNode;
}) => react.FunctionComponentElement<react.ProviderProps<ConnectionRuntimeStore>>;
```

### `RuntimeState`

Where a renderer runtime is: still binding, ready for hooks, or unavailable with its cause.

```ts
type RuntimeState =
  | {
      readonly status: "connecting";
    }
  | {
      readonly status: "ready";
    }
  | {
      readonly status: "unavailable";
      readonly cause: Cause.Cause<unknown>;
    };
```

### `RuntimeStore`

An external store over one renderer connection, for `useSyncExternalStore` and plain code.

```ts
interface RuntimeStore {
  readonly subscribe: (listener: () => void) => () => void;
  readonly getSnapshot: () => RuntimeState;
  readonly close: () => void;
  /** Disposes this store by calling {@link close}, enabling `using store = ...`. */
  readonly [Symbol.dispose]: () => void;
  /**
   * The connected runtime: succeeds at once while the store is ready, waits while the handshake
   * is in progress, and fails `Closed` carrying the cause once the store is unavailable. Every
   * hook `flatMap`s this to run its own work, so that work starts for real the moment the store
   * becomes ready, with no remount.
   */
  readonly runtime: Effect.Effect<Context.Context<Services>, SewedError>;
  /**
   * Runs an effect with the connected runtime in its own scope, for code that cannot use hooks.
   * It waits while the handshake is in progress and rejects with a `Closed` SewedError, carrying
   * the cause, when the runtime is unavailable. Runtime loss also interrupts running work and
   * waits for its finalizers before rejecting; an operation or cleanup failure is preserved.
   * An aborted `signal` interrupts the fiber, runs its finalizers, and rejects the promise with
   * the interruption, including when the effect itself aborts the signal during startup.
   */
  readonly run: <A, E>(
    effect: Effect.Effect<A, E, Services | Scope.Scope>,
    options?: {
      readonly signal?: AbortSignal;
    },
  ) => Promise<A>;
}
```

### `StreamState`

```ts
type State<A, E> =
  | {
      readonly status: "loading";
    }
  | {
      readonly status: "value";
      readonly value: A;
    }
  | {
      readonly status: "failure";
      readonly cause: Cause.Cause<E | SewedError>;
    };
export type { State as StreamState };
```

### `useAction`

Use an action for a button or another user event. Call `run` from the event handler and read the result from the action state.

```ts
const useAction: <Args extends ReadonlyArray<unknown>, A, E>(factory: (...args: Args) => Effect.Effect<A, E, ActionServices>, options?: {
    readonly mode?: "latest" | "exhaust";
    /**
     * Retains the invocation's scope after success until the next run, cancel, or unmount.
     * Defaults to `false`, closing the invocation's scope as soon as it settles.
     */
    readonly retainScope?: boolean;
}) => ActionState<A, E> & {
    readonly run: (...args: Args) => void;
    readonly cancel: () => void;
};
```

### `useCapability`

Acquires a stable handle to a capability's operations over the connected runtime. Unlike
{@link useClient}, operations carry no `ClientContext` or `Scope` requirements.

```ts
const useCapability: <Rpcs extends Rpc.Any, Key extends string>(capability: Capability.Capability<Rpcs, Key>, options?: {
    readonly connection?: Binding.Connection;
}) => Capability.Operations<Rpcs>;
```

### `useClient`

Read the client for a slot bound to this document. The component below subscribes to ticks and displays the latest value.

```tsx
import { useClient, useStream } from "@sewed/react";
import { Clock } from "../shared/bindings.js";

function Counter() {
  const clock = useClient(Clock);
  const ticks = useStream(() => clock.ticks(), [clock]);
  return <span>{ticks.status === "value" ? ticks.value : "Waiting"}</span>;
}
```

```ts
const useClient: <Rpcs extends Rpc.Any>(slot: Binding.Slot<Rpcs>, options?: {
    readonly connection?: Binding.Connection;
}) => Binding.Client<Rpcs>;
```

### `useResource`

```ts
const useResource: <A, E>(factory: () => Effect.Effect<A, E, ResourceServices | Scope.Scope>, dependencies: DependencyList) => ResourceState<A, E> & {
    readonly release: () => void;
    readonly reload: () => void;
};
```

### `useRuntimeStatus`

The state of the runtime this tree was given: always ready under `mount`.

```ts
const useRuntimeStatus: () => ConnectionRuntimeState;
```

### `useStream`

```ts
const useStream: <A, E>(factory: () => Stream.Stream<A, E, ActionServices>, dependencies: DependencyList) => StreamOwnerState<A, E>;
```

## `@sewed/react/testing`

### `store`

A `RuntimeStore` over in-process hosts, for a renderer module's own tests: `bindings` is what
`Binding.to(slot, host)` builds from an owner `Testing.host` (from `@sewed/core/testing`) returns —
the same shape a real `Binding.layer` list takes, over hosts that dispatch in process instead
of across Electron's IPC bridge. There is no handshake to wait for, so the store answers
`ready` at once; `run` and every hook this package exports run over that context exactly as
`connect`'s does. It stands itself in for `documentStore()` while it stays open, so a renderer
module's plain actions — code outside React that reads `documentStore()` directly, the way
`connect`'s own consumer does — reach this store during the test too. `close()` closes the
scope the bindings' own connections live in, publishes `unavailable`, and removes exactly this
store, in any order — so nested or interleaved `store` calls in one test file may close in any
order, and a test can prove a component observes disconnection too. The host's own services
(whatever scope `Testing.host` itself was built in) are the caller's, and are released the same
way any other `Testing.host` use releases them: when that surrounding scope closes.

```ts
const store: (bindings: ReadonlyArray<Binding.Bound>) => RuntimeStore;
```

## `@sewed/vite`

### `bundleElectron`

Bundles Electron's Node entries for production and places the sandbox preload beside main.

```ts
function bundleElectron(options: ElectronBundleOptions): Plugin;
```

### `ElectronBundleOptions`

```ts
interface ElectronBundleOptions {
  /** Main process source, relative to the Vite config directory. */
  readonly main: string;
  /** Independently loaded worker and utility sources. */
  readonly entries?: ReadonlyArray<string>;
  /** Source tree whose relative paths are preserved in the output. Defaults to src. */
  readonly rootDir?: string;
  /** ESM output directory. Defaults to dist. */
  readonly outDir?: string;
  /** Additional dependencies to load at runtime, such as native Node modules. */
  readonly external?: ReadonlyArray<string>;
  readonly tsconfig?: string;
  readonly cwd?: string;
}
```

### `resolveElectrobun`

Resolves the Electrobun CLI binary a launcher spawns for `runtime: "electrobun"`. Checks an
explicit `electrobunPath`, then the installed package’s `bin` entry, then `electrobun`
on `PATH`.

```ts
function resolveElectrobun(options?: {
  readonly cwd?: string;
  readonly electrobunPath?: string;
}): string;
```

### `resolveElectron`

Resolves the Electron binary a launcher spawns: `require("electron")` from `cwd`'s
`package.json` (default: the current working directory), the same resolution the `sewed` Vite
plugin performs for its own development runs. An explicit `electronPath` overrides resolution
entirely and is taken as absolute or resolved against `cwd`. Throws when Electron cannot be
resolved there — install Electron >=41 <46 in the consumer project, or pass `electronPath`. A
Node launcher can import this from `@sewed/vite` without paying for a Vite dependency: the
package's own entry imports `vite` as types only.

```ts
function resolveElectron(options?: {
  readonly cwd?: string;
  readonly electronPath?: string;
}): string;
```

### `sewed`

Add the plugin to the renderer's Vite configuration. Set `runtime` to `"electrobun"` for Bun. The default host is Electron.

```ts
function sewed(options: SewedViteOptions): Plugin;
```

### `SewedViteEvent`

```ts
type SewedViteEvent =
  | {
      readonly type: "building";
      readonly generation: number;
    }
  | {
      readonly type: "build-failed";
      readonly generation: number;
      readonly error: string;
    }
  | {
      readonly type: "started";
      readonly generation: number;
      readonly pid: number;
    }
  | {
      readonly type: "stopped";
      readonly generation: number;
      readonly pid: number;
      readonly code: number | null;
      readonly signal: NodeJS.Signals | null;
    };
```

### `SewedViteOptions`

```ts
interface SewedViteOptions {
  readonly main: string;
  readonly runtime?: SewedViteRuntime;
  readonly tsconfig?: string;
  readonly cwd?: string;
  readonly electronPath?: string;
  readonly electronArgs?: ReadonlyArray<string>;
  readonly electrobunPath?: string;
  readonly electrobunArgs?: ReadonlyArray<string>;
  readonly env?: Readonly<Record<string, string>>;
  readonly debounceMs?: number;
  readonly onEvent?: (event: SewedViteEvent) => void;
}
```

### `SewedViteRuntime`

```ts
type SewedViteRuntime = "electron" | "electrobun";
```

## `@sewed/devtools`

### `assertHealthy`

Fails with `SewedError({ code: "Limit" })` when `snapshot` exceeds any configured health budget.

```ts
const assertHealthy: (snapshot: Snapshot, budget?: HealthBudget) => Effect.Effect<void, SewedError>;
```

### `checkHealth`

Evaluates a headless DevTools snapshot against explicit latency, blocking, memory, and leak budgets.
Useful in automated tests, CI gates, and agent health checks.

```ts
const checkHealth: (snapshot: Snapshot, budget?: HealthBudget) => HealthReport;
```

### `Handle`

```ts
interface Handle {
  readonly layer: Diagnostics.Collector["layer"];
  readonly snapshot: Effect.Effect<Snapshot>;
}
```

### `Health`

```ts
interface Health {
  readonly runtimes: ReadonlyArray<Diagnostics.RuntimeSample>;
  readonly runtimeStats: ReadonlyArray<RuntimeStats>;
  readonly blocking: ReadonlyArray<Diagnostics.BlockingEvent>;
  readonly memory: ReadonlyArray<MemorySummary>;
  readonly leaks: ReadonlyArray<LeakWarning>;
  readonly queues: ReadonlyArray<Diagnostics.QueueSample>;
  readonly dropped: number;
  readonly evicted: number;
  readonly complete: boolean;
}
```

### `HealthBudget`

```ts
interface HealthBudget {
  readonly maxRendererBlockingMs?: number;
  readonly maxMainBlockingMs?: number;
  readonly maxEventLoopP99Ms?: number;
  readonly maxLeaks?: number;
  readonly maxHeapGrowthBytes?: number;
}
```

### `HealthReport`

```ts
interface HealthReport {
  readonly ok: boolean;
  readonly violations: ReadonlyArray<string>;
}
```

### `layer`

```ts
const layer: (options?: Options & {
    readonly enabled?: boolean;
}) => Layer.Layer<never, SewedError, MainContext>;
```

### `LeakKind`

```ts
type LeakKind =
  | "renderer-blocking"
  | "main-blocking"
  | "stuck-request"
  | "queue-backlog"
  | "memory-growth"
  | "resource-pressure";
```

### `LeakWarning`

```ts
interface LeakWarning {
  readonly kind: LeakKind;
  readonly severity: "warning" | "error";
  readonly runtime: Diagnostics.Placement["runtime"];
  readonly runtimeId: string;
  readonly message: string;
  readonly recommendation: string;
  readonly spanName?: string;
  readonly binding?: string;
  readonly scriptUrl?: string;
  readonly durationMs?: number;
  readonly bytes?: number;
}
```

### `make`

```ts
const make: (options?: Options) => Effect.Effect<Handle, SewedError, MainContext | Scope.Scope>;
```

### `MemorySummary`

```ts
interface MemorySummary extends Diagnostics.Placement {
  readonly sampleCount: number;
  readonly initialHeapUsedBytes: number;
  readonly latestHeapUsedBytes: number;
  readonly peakHeapUsedBytes: number;
  readonly heapGrowthBytes: number;
  readonly latestRssBytes?: number;
  readonly peakRssBytes?: number;
  readonly latestArrayBuffersBytes?: number;
  readonly peakArrayBuffersBytes?: number;
}
```

### `Options`

```ts
interface Options {
  readonly capacity?: number;
  readonly intervalMs?: number;
  readonly blockingThresholdMs?: number;
  readonly memoryIntervalMs?: number;
  readonly stuckRequestMs?: number;
}
```

### `RuntimeStats`

```ts
interface RuntimeStats extends Diagnostics.Placement {
  readonly sampleCount: number;
  readonly latestDelayMs: number;
  readonly p50DelayMs: number;
  readonly p95DelayMs: number;
  readonly p99DelayMs: number;
  readonly maxDelayMs: number;
  readonly blockingCount: number;
  readonly maxBlockingMs: number;
}
```

### `Snapshot`

```ts
interface Snapshot {
  readonly capturedAt: number;
  readonly capacity: number;
  readonly diagnostics: Diagnostics.Snapshot;
  readonly spans: ReadonlyArray<Span>;
  readonly evictedSpans: number;
  readonly droppedTraceEvents: number;
  readonly health: Health;
}
```

### `Span`

```ts
interface Span extends Diagnostics.TraceSpan {
  readonly events: ReadonlyArray<Pick<Diagnostics.TraceEvent, "name" | "time">>;
}
```

## `@sewed/devtools/vite`

### `sewedDevTools`

```ts
const sewedDevTools: (options: SewedViteOptions) => ReturnType<typeof sewed>;
```

## `@sewed/forge`

### `CrashReporter`

#### `CrashReporter.Declaration`

`Options` plus the crash-dump directory, created and then set as Electron's `crashDumps` path
before the reporter starts.

```ts
const Declaration: Schema.Struct<{
    /** Crash reports carry process state, so they only travel over HTTPS. */
    readonly submitUrl: Schema.optionalKey<Schema.String>;
    readonly productName: Schema.optionalKey<Schema.String>;
    readonly companyName: Schema.optionalKey<Schema.String>;
    readonly uploadToServer: Schema.optionalKey<Schema.Boolean>;
    readonly ignoreSystemCrashHandler: Schema.optionalKey<Schema.Boolean>;
    readonly rateLimit: Schema.optionalKey<Schema.Boolean>;
    readonly compress: Schema.optionalKey<Schema.Boolean>;
    readonly extra: Schema.optionalKey<Schema.$Record<Schema.String, Schema.String>>;
    readonly globalExtra: Schema.optionalKey<Schema.$Record<Schema.String, Schema.String>>;
    readonly directory: Schema.optionalKey<Schema.String>;
}>;
type Declaration = typeof Declaration.Type;
```

#### `CrashReporter.declare`

Declares the crash reporter for `App.run`: it starts before readiness so every later process is
covered. `directory` is created, recursively, and then set as Electron's `crashDumps` path
before the reporter starts, so the directory exists once the program runs; invalid options, or a
directory that cannot be created, fail startup with code `Startup`.

```ts
const declare: (options: Declaration) => SewedDeclaration.Declaration;
```

#### `CrashReporter.Key`

Crash parameter keys are at most 39 bytes and values at most 127 bytes, as Electron requires.

```ts
const Key: Schema.String;
```

#### `CrashReporter.lastReport`

```ts
const lastReport: Effect.Effect<Report | null, SewedError, MainContext>;
```

#### `CrashReporter.Options`

```ts
const Options: Schema.Struct<{
    /** Crash reports carry process state, so they only travel over HTTPS. */
    readonly submitUrl: Schema.optionalKey<Schema.String>;
    readonly productName: Schema.optionalKey<Schema.String>;
    readonly companyName: Schema.optionalKey<Schema.String>;
    readonly uploadToServer: Schema.optionalKey<Schema.Boolean>;
    readonly ignoreSystemCrashHandler: Schema.optionalKey<Schema.Boolean>;
    readonly rateLimit: Schema.optionalKey<Schema.Boolean>;
    readonly compress: Schema.optionalKey<Schema.Boolean>;
    readonly extra: Schema.optionalKey<Schema.$Record<Schema.String, Schema.String>>;
    readonly globalExtra: Schema.optionalKey<Schema.$Record<Schema.String, Schema.String>>;
}>;
type Options = typeof Options.Type;
```

#### `CrashReporter.parameters`

```ts
const parameters: Effect.Effect<Parameters, SewedError, MainContext>;
```

#### `CrashReporter.Parameters`

```ts
const Parameters: Schema.$Record<Schema.String, Schema.String>;
type Parameters = typeof Parameters.Type;
```

#### `CrashReporter.removeParameter`

```ts
const removeParameter: (key: string) => Effect.Effect<void, SewedError, MainContext>;
```

#### `CrashReporter.Report`

```ts
const Report: Schema.Struct<{
    readonly id: Schema.String;
    readonly date: Schema.String;
}>;
type Report = typeof Report.Type;
```

#### `CrashReporter.setParameter`

```ts
const setParameter: (key: string, value: string) => Effect.Effect<void, SewedError, MainContext>;
```

#### `CrashReporter.setUploadToServer`

```ts
const setUploadToServer: (enabled: boolean) => Effect.Effect<void, SewedError, MainContext>;
```

#### `CrashReporter.uploadedReports`

```ts
const uploadedReports: Effect.Effect<ReadonlyArray<Report>, SewedError, MainContext>;
```

#### `CrashReporter.uploadToServer`

```ts
const uploadToServer: Effect.Effect<boolean, SewedError, MainContext>;
```

#### `CrashReporter.Value`

```ts
const Value: Schema.String;
```

### `Updater`

#### `Updater.Feed`

Where the updater asks for releases; Squirrel on Windows and macOS read this feed. Only HTTPS
is accepted, because a feed a network attacker can rewrite is a feed that installs their code.

```ts
const Feed: Schema.Struct<{
    readonly url: Schema.String;
    readonly headers: Schema.optionalKey<Schema.$Record<Schema.String, Schema.String>>;
    readonly serverType: Schema.optionalKey<Schema.Literals<readonly ["json", "default"]>>;
}>;
type Feed = typeof Feed.Type;
```

#### `Updater.feedUrl`

The update.electronjs.org feed for a repository, platform, architecture, and version. The
repository is validated and every path segment is encoded, so no input can escape its segment.

```ts
const feedUrl: (repository: GithubRepository, platform: string, arch: string, version: string) => string;
```

#### `Updater.githubFeed`

The feed for the running application's platform, architecture, and version.

```ts
const githubFeed: (repository: GithubRepository) => Effect.Effect<Feed, SewedError, MainContext>;
```

#### `Updater.GithubRepository`

```ts
const GithubRepository: Schema.Struct<{
    readonly owner: Schema.String;
    readonly repo: Schema.String;
    readonly host: Schema.optionalKey<Schema.String>;
}>;
type GithubRepository = typeof GithubRepository.Type;
```

#### `Updater.Handle`

```ts
interface Handle {
  /** Replays the current state and follows the updater's events. */
  readonly state: Stream.Stream<State, SewedError, MainContext>;
  readonly current: Effect.Effect<State, SewedError, MainContext>;
  readonly check: Effect.Effect<void, SewedError, MainContext>;
  /** Restarts into the downloaded update; `Protocol` unless the state is downloaded. */
  readonly install: Effect.Effect<void, SewedError, MainContext>;
  readonly feed: Effect.Effect<string, SewedError, MainContext>;
}
```

#### `Updater.make`

Points Electron's updater at a feed for the scope's lifetime and observes it. One updater is
active at a time, and Linux has no updater, so `make` fails with `Native` there.

```ts
const make: (feed: Feed) => Effect.Effect<Handle, SewedError, MainContext | Scope.Scope>;
```

#### `Updater.State`

```ts
const State: Schema.Union<readonly [Schema.Struct<{
    readonly status: Schema.Literal<"idle">;
}>, Schema.Struct<{
    readonly status: Schema.Literal<"checking">;
}>, Schema.Struct<{
    readonly status: Schema.Literal<"available">;
}>, Schema.Struct<{
    readonly status: Schema.Literal<"not-available">;
}>, Schema.Struct<{
    readonly status: Schema.Literal<"downloaded">;
    readonly releaseName: Schema.String;
    readonly releaseNotes: Schema.String;
    readonly releaseDate: Schema.String;
    readonly updateUrl: Schema.String;
}>, Schema.Struct<{
    readonly status: Schema.Literal<"installing">;
}>, Schema.Struct<{
    readonly status: Schema.Literal<"error">;
    readonly message: Schema.String;
}>]>;
type State = typeof State.Type;
```

## `@sewed/forge/config`

### `Config`

The shape Forge reads from `forge.config.js`; it satisfies Forge's own `ForgeConfig` type.

```ts
interface Config {
  readonly packagerConfig: ForgeConfigObject;
  readonly rebuildConfig: ForgeConfigObject;
  readonly makers: ReadonlyArray<Entry>;
  readonly publishers: ReadonlyArray<Entry>;
  readonly plugins: ReadonlyArray<Entry>;
}
```

### `Entry`

```ts
interface Entry {
  readonly name: string;
  readonly config?: ForgeConfigObject;
  readonly platforms?: ReadonlyArray<Platform>;
}
```

### `ForgeConfigObject`

```ts
interface ForgeConfigObject {
  readonly [key: string]: ForgeConfigValue | undefined;
}
```

### `ForgeConfigValue`

```ts
type ForgeConfigValue =
  | string
  | number
  | boolean
  | null
  | RegExp
  | ReadonlyArray<ForgeConfigValue>
  | ForgeConfigObject;
```

### `GithubPublish`

```ts
interface GithubPublish extends GithubRepository {
  readonly prerelease?: boolean;
  readonly draft?: boolean;
}
```

### `makeConfig`

Builds a Forge configuration from a few decisions. Makers are referenced by package name, so
only the makers you keep need installing, and the GitHub publisher shares its repository with
`Updater.githubFeed`, which is the whole binding between publishing and updating.

```ts
const makeConfig: (options?: Options) => Config;
```

### `Maker`

A Forge maker preset; each maps to the maker package Forge resolves by name.

```ts
type Maker = "squirrel" | "zip" | "deb" | "rpm" | "dmg";
```

### `Options`

```ts
interface Options {
  /** The executable and product name; defaults to the package name Forge reads. */
  readonly name?: string;
  /** Icon path without extension; Forge picks the platform's extension. */
  readonly icon?: string;
  readonly appBundleId?: string;
  readonly asar?: boolean;
  readonly extraResources?: ReadonlyArray<string>;
  /** Globs or patterns Forge leaves out of the package; the build output stays in. */
  readonly ignore?: ReadonlyArray<string | RegExp>;
  /** Maker presets; defaults to Squirrel for Windows, DMG and ZIP for macOS, DEB and RPM for Linux. */
  readonly makers?: ReadonlyArray<Maker>;
  /** Publishing to GitHub releases, which update.electronjs.org serves to `Updater.githubFeed`. */
  readonly github?: GithubPublish;
}
```

### `Platform`

```ts
type Platform = "win32" | "darwin" | "linux";
```

## `@sewed/builder`

### `AfterPackContext`

```ts
interface AfterPackContext extends BuildHookContext {
  readonly appOutDir: string;
  readonly resourcesDir: string;
  readonly dirOnly: boolean;
}
```

### `BuildArch`

```ts
type BuildArch = "x64" | "arm64";
```

### `buildDesktop`

Builds one or both desktop targets (`electron`, `electrobun`, or `all`) from a single
`DesktopBuildConfig`, keeping extra resources, hooks, and updater feeds synchronized.

```ts
const buildDesktop: (config: DesktopBuildConfig, options: BuildDesktopOptions) => Promise<ReadonlyArray<DesktopBuildResult>>;
```

### `BuildDesktopOptions`

```ts
interface BuildDesktopOptions {
  readonly target: DesktopTarget | "all";
  readonly cwd?: string;
  readonly platform?: BuildPlatform;
  readonly arch?: BuildArch;
  readonly version?: string;
  readonly channel?: ReleaseChannel;
  readonly dirOnly?: boolean;
  readonly publish?: "never" | "always" | "onTag" | "onTagOrDraft";
  readonly signExecutable?: boolean;
  readonly prebuiltElectrobunAppDir?: string;
}
```

### `buildElectrobun`

Packages the Electrobun target: runs `beforeBuild`, builds via `electrobun build` (unless
`prebuiltAppDir` is supplied), stages shared `extraResources`, writes `Resources/version.json`
bound to `publish`, optionally runs `@sewed/electrobun/aot`, and runs `afterPack`.

When `dirOnly` is `true`, builds an unpacked runnable bundle (`--env=dev`) with `version.json`
configured for the requested `channel` so AOT and local execution work directly without
self-extractor wrapping. For full release builds (`--env=stable` / `--env=canary`), runs
resource staging and AOT inside Electrobun's `postBuild` hook before `.tar.zst` compression.

```ts
const buildElectrobun: (config: DesktopBuildConfig, options?: ElectrobunBuildOptions) => Promise<DesktopBuildResult>;
```

### `buildElectrobunAotOptions`

Builds the `@sewed/electrobun/aot` option object from a declarative `DesktopBuildConfig`.

```ts
const buildElectrobunAotOptions: (appOutDir: string, cwd: string, config: DesktopBuildConfig, options?: {
    readonly version?: string;
    readonly platform?: BuildPlatform;
}) => AotBuildOptions | undefined;
```

### `buildElectron`

Packages the Electron target via `electron-builder`, running shared `beforeBuild` / `afterPack`
hooks and ensuring `resources/app-update.yml` is emitted even on `--dir` builds.

```ts
const buildElectron: (config: DesktopBuildConfig, options?: ElectronBuildOptions) => Promise<DesktopBuildResult>;
```

### `BuildHookContext`

```ts
interface BuildHookContext {
  readonly target: DesktopTarget;
  readonly platform: BuildPlatform;
  readonly nodePlatform: NodeJS.Platform;
  readonly arch: BuildArch;
  readonly version: string;
  readonly cwd: string;
  readonly outputDir: string;
  readonly config: DesktopBuildConfig;
}
```

### `BuildHooks`

```ts
interface BuildHooks {
  readonly beforeBuild?: (ctx: BuildHookContext) => void | Promise<void>;
  readonly afterPack?: (ctx: AfterPackContext) => void | Promise<void>;
}
```

### `BuildPlatform`

```ts
type BuildPlatform = "win" | "mac" | "linux";
```

### `defineDesktopBuild`

Validates and returns a declarative Sewed desktop build configuration.

```ts
const defineDesktopBuild: (config: DesktopBuildConfig) => DesktopBuildConfig;
```

### `DesktopBuildConfig`

Single declarative build manifest driving both Electron (`electron-builder`) and Electrobun
(`electrobun build` + optional `@sewed/electrobun/aot`) packaging and update metadata.

```ts
interface DesktopBuildConfig {
  readonly appId: string;
  readonly productName: string;
  readonly version?: string;
  readonly description?: string;
  readonly homepage?: string;
  readonly license?: string;
  readonly author?: string;
  readonly icon?: string | IconSet;
  readonly outputDir?: string;
  readonly entry: EntryConfig;
  readonly extraResources?: ReadonlyArray<ExtraResourceSpec>;
  readonly publish?: PublishConfig;
  readonly updater?: UpdaterBuildConfig;
  readonly electron?: ElectronTargetConfig;
  readonly electrobun?: ElectrobunTargetConfig;
  readonly hooks?: BuildHooks;
}
```

### `DesktopBuildResult`

```ts
interface DesktopBuildResult {
  readonly target: DesktopTarget;
  readonly platform: BuildPlatform;
  readonly arch: BuildArch;
  readonly version: string;
  readonly appOutDir: string;
  readonly resourcesDir: string;
  readonly updateConfigPath?: string;
  readonly aotOutputPath?: string;
}
```

### `DesktopTarget`

```ts
type DesktopTarget = "electron" | "electrobun";
```

### `ElectrobunAotConfig`

```ts
interface ElectrobunAotConfig {
  readonly mode?: AotMode;
  readonly binaryName?: string;
  readonly pruneInterpreter?: boolean;
  readonly pruneUpdaterTools?: boolean;
  readonly jitPolicy?: number;
  readonly bytecodeOrder?: ReadonlyArray<string>;
  /** Trim the Bun 1.5 native AOT binary, optionally specifying features and locales. */
  readonly trim?: boolean | AotTrimOptions;
  /** Profile files for Bun 1.5 native AOT code layout (`--aot-order`). */
  readonly aotOrder?: ReadonlyArray<string>;
  /** Record Bun 1.5 native startup order (`--aot-record-order`). */
  readonly aotRecordOrder?: boolean;
  /** Enable Bun 1.5 native AOT hardening passes (`--aot-harden`). */
  readonly aotHarden?: ReadonlyArray<AotHardenOption>;
  /** Request Bun 1.5 AOT diagnostics (`--explain`). */
  readonly explain?: boolean | AotExplainMode;
  /** Disallow `eval` / `new Function` in Bun 1.5 native AOT builds. */
  readonly disallowCodeGenerationFromStrings?: boolean | "strict";
  /** Windows PE subsystem and version metadata overrides for standalone compiled launchers. */
  readonly windows?: AotWindowsOptions;
  readonly devkitRoot?: string;
  readonly bunPath?: string;
}
```

### `ElectrobunBuildOptions`

```ts
interface ElectrobunBuildOptions {
  readonly cwd?: string;
  readonly platform?: BuildPlatform;
  readonly arch?: BuildArch;
  readonly version?: string;
  readonly channel?: ReleaseChannel;
  readonly dirOnly?: boolean;
  /** Skip running `electrobun build` when pointing at a prebuilt Electrobun bundle directory. */
  readonly prebuiltAppDir?: string;
  readonly electrobunBin?: string;
}
```

### `ElectrobunTargetConfig`

```ts
interface ElectrobunTargetConfig {
  /** Native OS webview (`WebView2` / `WKWebView` / `WebKitGTK`) or bundled `"cef"`. Defaults to `"native"`. */
  readonly renderer?: "native" | "cef";
  readonly channel?: ReleaseChannel;
  /** Override release bucket URL (defaults to `resolveElectrobunBaseUrl(config)`). */
  readonly baseUrl?: string;
  /** Copy rules merged into Electrobun's `build.copy` map (`source -> destInsideResourcesApp`). */
  readonly extraCopy?: Readonly<Record<string, string>>;
  /** Optional AOT compilation step via `@sewed/electrobun/aot` after `electrobun build`. */
  readonly aot?: ElectrobunAotConfig;
  readonly exitOnLastWindowClosed?: boolean;
  readonly mac?: JsonObject;
  readonly linux?: JsonObject;
  readonly win?: JsonObject;
  readonly extraConfig?: JsonObject;
}
```

### `ElectrobunVersionManifest`

```ts
interface ElectrobunVersionManifest {
  readonly version: string;
  readonly hash: string;
  readonly channel: ReleaseChannel;
  readonly bucketUrl: string;
  readonly name: string;
  readonly identifier: string;
}
```

### `ElectronBuildOptions`

```ts
interface ElectronBuildOptions {
  readonly cwd?: string;
  readonly platform?: BuildPlatform;
  readonly arch?: BuildArch;
  readonly version?: string;
  readonly channel?: ReleaseChannel;
  readonly dirOnly?: boolean;
  readonly publish?: "never" | "always" | "onTag" | "onTagOrDraft";
  readonly signExecutable?: boolean;
  readonly electronBuilderBin?: string;
}
```

### `ElectronFileRule`

```ts
type ElectronFileRule = string | FileSetSpec;
```

### `ElectronPlatformTarget`

```ts
interface ElectronPlatformTarget {
  readonly target: string;
  readonly arch?: ReadonlyArray<BuildArch>;
}
```

### `ElectronTargetConfig`

```ts
interface ElectronTargetConfig {
  readonly asar?: boolean;
  readonly artifactName?: string;
  readonly buildResources?: string;
  readonly electronUpdaterCompatibility?: string;
  readonly signExecutable?: boolean;
  /** Skip electron-builder's automatic node_modules crawl/rebuild (defaults to true when `files` maps `node_modules/`). */
  readonly skipDependencyDiscovery?: boolean;
  readonly files?: ReadonlyArray<ElectronFileRule>;
  readonly mac?: {
    readonly category?: string;
    readonly icon?: string;
    readonly target?: ReadonlyArray<string | ElectronPlatformTarget>;
  };
  readonly linux?: {
    readonly category?: string;
    readonly icon?: string;
    readonly maintainer?: string;
    readonly executableName?: string;
    readonly syncDesktopName?: boolean;
    readonly target?: ReadonlyArray<string | ElectronPlatformTarget>;
  };
  readonly deb?: JsonObject;
  readonly win?: {
    readonly icon?: string;
    readonly signExecutable?: boolean;
    readonly target?: ReadonlyArray<string | ElectronPlatformTarget>;
  };
  readonly nsis?: JsonObject;
  readonly extraConfig?: JsonObject;
}
```

### `EntryConfig`

```ts
interface EntryConfig {
  /** Electron main bundle (or source) path relative to project root. */
  readonly main: string;
  /** Optional Electrobun main entrypoint (defaults to `main`). */
  readonly electrobunMain?: string;
  /** Built renderer directory (containing `index.html`) relative to project root. */
  readonly renderer: string;
  /** Named worker modules (`outputFilename -> sourceOrBuiltPath`). */
  readonly workers?: Readonly<Record<string, string>>;
  /** Named utility modules (`outputFilename -> sourceOrBuiltPath`). */
  readonly utilities?: Readonly<Record<string, string>>;
}
```

### `expandResourceTemplate`

```ts
const expandResourceTemplate: (value: string, platform: BuildPlatform, arch: BuildArch) => string;
```

### `ExtraResourceSpec`

```ts
interface ExtraResourceSpec {
  /** Source file or directory, relative to the app project root. Supports `${os}` and `${arch}`. */
  readonly from: string;
  /** Destination path inside the packaged `Resources/` (or `resources/`) directory. */
  readonly to: string;
  /** Optional include/exclude globs (`!pattern` excludes). */
  readonly filter?: ReadonlyArray<string>;
}
```

### `FileSetSpec`

```ts
interface FileSetSpec {
  readonly from: string;
  readonly to: string;
  readonly filter?: ReadonlyArray<string>;
}
```

### `generateElectrobunConfig`

Projects a declarative `DesktopBuildConfig` into an Electrobun 2.x `electrobun.config.ts`
configuration object, binding `release.baseUrl` to the shared `publish` metadata.

```ts
const generateElectrobunConfig: (config: DesktopBuildConfig, options?: {
    readonly version?: string;
    readonly cwd?: string;
    readonly postBuildScript?: string;
}) => JsonObject;
```

### `generateElectrobunConfigSource`

Emits a standalone `electrobun.config.ts` module from a `DesktopBuildConfig`.

```ts
const generateElectrobunConfigSource: (config: DesktopBuildConfig, options?: {
    readonly version?: string;
    readonly cwd?: string;
    readonly postBuildScript?: string;
}) => string;
```

### `generateElectrobunVersionJson`

Builds Electrobun's `Resources/version.json` payload combining app identity and updater feed.

```ts
const generateElectrobunVersionJson: (config: DesktopBuildConfig, options: {
    readonly version: string;
    readonly hash?: string;
    readonly channel?: ReleaseChannel;
}) => ElectrobunVersionManifest;
```

### `generateElectronAppUpdateYml`

Generates `resources/app-update.yml` for `electron-updater`, matching `electron-builder`'s own
publish metadata so even unpacked `--dir` builds carry valid auto-update configuration.

```ts
const generateElectronAppUpdateYml: (config: DesktopBuildConfig, options?: {
    readonly channel?: ReleaseChannel;
}) => string | undefined;
```

### `generateElectronBuilderConfig`

Projects a declarative `DesktopBuildConfig` into an `electron-builder` configuration object.
Keeps Electron and Electrobun aligned on `appId`, `productName`, `extraResources`, and `publish`.

```ts
const generateElectronBuilderConfig: (config: DesktopBuildConfig, options?: {
    readonly platform?: BuildPlatform;
    readonly arch?: BuildArch;
    readonly version?: string;
    readonly channel?: ReleaseChannel;
    readonly signExecutable?: boolean;
}) => JsonObject;
```

### `IconSet`

```ts
interface IconSet {
  readonly ico?: string;
  readonly icns?: string;
  readonly png?: string;
}
```

### `PublishConfig`

```ts
type PublishConfig =
  | {
      readonly provider: "github";
      readonly owner: string;
      readonly repo: string;
      readonly releaseType?: "release" | "prerelease" | "draft";
      readonly host?: string;
      readonly updaterCacheDirName?: string;
    }
  | {
      readonly provider: "generic";
      readonly url: string;
      readonly updaterCacheDirName?: string;
    };
```

### `ReleaseChannel`

```ts
type ReleaseChannel = "stable" | "canary" | "dev";
```

### `resolveAppVersion`

```ts
const resolveAppVersion: (config: DesktopBuildConfig, cwd: string) => string;
```

### `resolveElectrobunBaseUrl`

Resolves the Electrobun `release.baseUrl` bucket URL from `electrobun.baseUrl` or `publish`,
aligning Electrobun's Zig `bsdiff` updater with the same release channel as Electron.

```ts
const resolveElectrobunBaseUrl: (config: DesktopBuildConfig) => string | undefined;
```

### `resolveIconPath`

```ts
const resolveIconPath: (icon: string | IconSet | undefined, platform: BuildPlatform) => string | undefined;
```

### `resolvePublishFeed`

Derives the portable `@sewed/core/desktop` `Updater.Feed` directly from a `DesktopBuildConfig`'s
`publish` and `updater` blocks so build outputs and runtime updates never drift apart.

```ts
const resolvePublishFeed: (config: DesktopBuildConfig) => Updater.Feed;
```

### `stageExtraResources`

Stages `extraResources` into a target `resourcesDir` (used by Electrobun builds and shared
resource verification), honoring `${os}`/`${arch}` templates, include/exclude globs, and strict
root containment.

```ts
const stageExtraResources: (resources: ReadonlyArray<ExtraResourceSpec> | undefined, options: {
    readonly cwd: string;
    readonly resourcesDir: string;
    readonly platform: BuildPlatform;
    readonly arch: BuildArch;
}) => ReadonlyArray<string>;
```

### `toBuildArch`

```ts
const toBuildArch: (arch?: string) => BuildArch;
```

### `toBuildPlatform`

```ts
const toBuildPlatform: (platform?: NodeJS.Platform) => BuildPlatform;
```

### `toNodePlatform`

```ts
const toNodePlatform: (platform: BuildPlatform) => NodeJS.Platform;
```

### `UpdaterBuildConfig`

```ts
interface UpdaterBuildConfig {
  /** Emit packaged updater metadata (`app-update.yml` on Electron, `release.baseUrl` / `version.json` on Electrobun). Defaults to `true` when `publish` is set. */
  readonly enabled?: boolean;
  readonly channel?: ReleaseChannel;
  readonly updaterCacheDirName?: string;
}
```

## `@sewed/mcp`

### `ApprovalRequest`

Metadata supplied to an interactive approval handler when `mode` is `"ask-writes"`.

```ts
interface ApprovalRequest {
  readonly tool: string;
  readonly input: unknown;
  readonly access: ToolAccess;
}
```

### `bridge`

Proxies newline-delimited JSON-RPC over stdio to a live Streamable HTTP MCP server, allowing
stdio-only clients (such as Claude Desktop or `--connect` CLI wrappers) to drive a running
Electron application.

```ts
const bridge: (options: BridgeOptions) => Effect.Effect<void, SewedError>;
```

### `BridgeOptions`

```ts
type BridgeOptions = BridgeTarget & {
  /** Custom Node streams for testing; defaults to `process.stdin` and `process.stdout`. */
  readonly input?: Readable;
  readonly output?: Writable;
  /** Custom `fetch` implementation; defaults to `globalThis.fetch`. */
  readonly fetch?: typeof globalThis.fetch;
};
```

### `BridgeTarget`

```ts
type BridgeTarget =
  | {
      readonly discoveryPath: string;
    }
  | {
      readonly url: string;
      readonly token?: string;
    };
```

### `ClientConfig`

Ready-to-use client configuration snippets for connecting an external agent.

```ts
interface ClientConfig {
  /** Command to register this live server with Claude Code over Streamable HTTP. */
  readonly claudeCode: string;
  /** Standard `mcpServers` JSON entry for Streamable HTTP clients. */
  readonly mcpJson: {
    readonly type: "http";
    readonly url: string;
    readonly headers?: {
      readonly Authorization: string;
    };
  };
}
```

### `clientConfigOf`

```ts
const clientConfigOf: (name: string, url: string, token: string | undefined) => ClientConfig;
```

### `defaultProtocols`

Default stateful MCP protocol versions negotiated by Sewed servers (newest first).

```ts
const defaultProtocols: readonly [McpProtocol.ProtocolAdapter<"2025-11-25", McpProtocol.StatefulRuntimeDescriptor>, McpProtocol.ProtocolAdapter<"2025-06-18", McpProtocol.StatefulRuntimeDescriptor>, McpProtocol.ProtocolAdapter<"2025-03-26", McpProtocol.StatefulRuntimeDescriptor>, McpProtocol.ProtocolAdapter<"2024-11-05", McpProtocol.StatefulRuntimeDescriptor>];
```

### `Discovery`

Connection metadata written to disk while a live desktop MCP server is running.

```ts
const Discovery: Schema.Struct<{
    readonly name: Schema.String;
    readonly version: Schema.String;
    readonly url: Schema.String;
    readonly token: Schema.optionalKey<Schema.String>;
    readonly pid: Schema.Int;
    readonly startedAt: Schema.String;
}>;
type Discovery = typeof Discovery.Type;
```

### `fromCapability`

Projects a Sewed `Capability` from the Effect environment into MCP tools. Works with `native`,
`client`, and `memory` capability layers alike.

```ts
const fromCapability: <Id, Shape extends object, Rpcs extends Rpc.Any>(capability: Context.Key<Id, Shape> & {
    readonly key: string;
    readonly protocol: RpcGroup.RpcGroup<Rpcs>;
}, options?: ProjectOptions<Rpcs>) => Layer.Layer<never, never, McpServer.McpServer | Id>;
```

### `fromProtocol`

Projects all selected unary RPCs from a Sewed `RpcGroup` and its operation table into MCP tools.

```ts
const fromProtocol: <Rpcs extends Rpc.Any>(protocol: RpcGroup.RpcGroup<Rpcs>, operations: Capability.Operations<Rpcs>, options?: ProjectOptions<Rpcs>) => Layer.Layer<never, never, McpServer.McpServer>;
```

### `HttpAuth`

```ts
type HttpAuth =
  | "bearer"
  | "none"
  | {
      readonly token: string;
    };
```

### `nodeStdio`

Creates an Effect `Stdio` layer backed by Node streams (defaulting to `process.stdin`/`stdout`).

```ts
const nodeStdio: (options?: NodeStdioOptions) => Layer.Layer<Stdio.Stdio>;
```

### `NodeStdioOptions`

```ts
interface NodeStdioOptions {
  /** Readable stream for incoming NDJSON-RPC messages. Defaults to `process.stdin`. */
  readonly input?: Readable;
  /** Writable stream for outgoing NDJSON-RPC messages. Defaults to `process.stdout`. */
  readonly output?: Writable;
  /** Writable stream for stderr output. Defaults to `process.stderr`. */
  readonly error?: Writable;
  /** Command-line arguments exposed on `Stdio.args`. Defaults to `process.argv.slice(2)`. */
  readonly args?: ReadonlyArray<string>;
}
```

### `policy`

Creates a live access-control policy for an MCP server.

Tools annotated with `Tool.Readonly` (or `access: "read"` in `fromProtocol`/`fromOwner`) are
treated as reads; all other tools default to writes. In `"read-only"` mode write tools are
hidden from `tools/list` and refused on `tools/call`. In `"off"` mode all tools are hidden
and refused. In `"ask-writes"` mode every write call runs `approve` before executing.

```ts
const policy: (options?: PolicyOptions) => PolicyController;
```

### `PolicyController`

Live handle for inspecting and changing an MCP server's tool access policy at runtime.

```ts
interface PolicyController {
  /** Reads the current access mode. */
  readonly current: Effect.Effect<PolicyMode>;
  /**
   * Switches the access mode and notifies connected MCP clients (`notifications/tools/list_changed`)
   * when an `McpServer` is provided.
   */
  readonly setMode: (mode: PolicyMode) => Effect.Effect<void, never, McpServer.McpServer>;
  /** Switches the access mode without requiring `McpServer` (notifications fire when server is active). */
  readonly updateMode: (mode: PolicyMode) => Effect.Effect<void>;
  /** Global middleware + visibility layer to merge into the MCP server's `registrations`. */
  readonly layer: Layer.Layer<never, never, McpServer.McpServer>;
}
```

### `PolicyMode`

Access mode for external MCP agents calling tools on a desktop application.

```ts
const PolicyMode: Schema.Literals<readonly ["off", "read-only", "allow-writes", "ask-writes"]>;
type PolicyMode = typeof PolicyMode.Type;
```

### `PolicyOptions`

```ts
interface PolicyOptions {
  /** Initial access mode. Defaults to `"read-only"` so write tools stay hidden until enabled. */
  readonly initial?: PolicyMode;
  /**
   * Optional approval check used when `mode` is `"ask-writes"` and an agent invokes a write tool.
   * Returning `"deny"` (or omitting `approve`) refuses the call with an MCP policy error.
   */
  readonly approve?: (request: ApprovalRequest) => Effect.Effect<"allow" | "deny">;
}
```

### `ProjectOptions`

```ts
interface ProjectOptions<Rpcs extends Rpc.Any> {
  /** Optional prefix prepended to every generated MCP tool name (for example `"canvas_"`). */
  readonly prefix?: string;
  /** When set, exposes only these unary RPC tags. */
  readonly include?: ReadonlyArray<UnaryTags<Rpcs>>;
  /** Excludes these unary RPC tags from the generated MCP tools. */
  readonly exclude?: ReadonlyArray<UnaryTags<Rpcs>>;
  /** Human-readable descriptions shown to MCP clients per RPC tag. */
  readonly descriptions?: Partial<Record<UnaryTags<Rpcs>, string>>;
  /** Display titles per RPC tag. */
  readonly titles?: Partial<Record<UnaryTags<Rpcs>, string>>;
  /**
   * Read/write classification per RPC tag. Tools marked `"read"` receive `readOnlyHint: true` and
   * are permitted in `policy({ initial: "read-only" })`; unmarked tools default to `"write"`.
   */
  readonly access?: Partial<Record<UnaryTags<Rpcs>, ToolAccess>>;
  /** Marks specific RPC tags with `idempotentHint`. */
  readonly idempotent?: Partial<Record<UnaryTags<Rpcs>, boolean>>;
  /**
   * Custom MCP content mappers per RPC tag, for example turning a `Uint8Array` render or
   * screenshot into an image content block.
   */
  readonly content?: {
    readonly [Tag in UnaryTags<Rpcs>]?: (
      value: UnarySuccess<Rpcs, Tag>,
    ) => McpSchema.CallToolResult["content"];
  };
}
```

### `readDiscovery`

Reads and validates a running application's MCP discovery manifest.

```ts
const readDiscovery: (filePath: string) => Effect.Effect<Discovery, SewedError>;
```

### `removeDiscovery`

Removes a discovery manifest only if it still belongs to this server instance.

```ts
const removeDiscovery: (filePath: string, url: string) => Effect.Effect<void>;
```

### `serveHttp`

Starts a scoped Streamable HTTP MCP server bound to loopback by default with per-launch Bearer
authentication, strict `Origin` rejection, and optional `0600` discovery manifest management.

```ts
const serveHttp: <RA = never, RE = never, RR = never>(options: ServeHttpOptions<RA, RE, RR>) => Effect.Effect<ServerHandle, SewedError | Cause.IllegalArgumentError | RE, Scope.Scope | ServeHttpServices<RR>>;
```

### `ServeHttpOptions`

```ts
interface ServeHttpOptions<RA = never, RE = never, RR = never> {
  readonly name: string;
  readonly version: string;
  readonly instructions?: string;
  readonly description?: string;
  readonly websiteUrl?: string;
  readonly icons?: ReadonlyArray<McpSchema.Icon>;
  /** Supported MCP protocol adapters. Defaults to {@link defaultProtocols}. */
  readonly protocols?: Arr.NonEmptyReadonlyArray<McpProtocol.ProtocolAdapter>;
  /** Bind address. Defaults to `"127.0.0.1"`. Non-loopback hosts require `allowNonLoopback: true`. */
  readonly host?: string;
  /** Permits binding to a non-loopback host. Defaults to `false`. */
  readonly allowNonLoopback?: boolean;
  /** Listening port. Defaults to `0` (ephemeral OS-assigned port). */
  readonly port?: number;
  /** HTTP endpoint path. Defaults to `"/mcp"`. */
  readonly path?: HttpRouter.PathInput;
  /**
   * Authentication mode. Defaults to `"bearer"`, which generates a per-launch 32-byte hex token
   * and requires `Authorization: Bearer <token>` on every request.
   */
  readonly auth?: HttpAuth;
  /**
   * Browser `Origin` headers allowed to call this endpoint. Defaults to `[]`, which rejects all
   * browser origins while allowing non-browser MCP clients that omit `Origin`.
   */
  readonly allowedOrigins?: ReadonlyArray<string>;
  /** Maximum accepted HTTP request body size in bytes. Defaults to 4 MiB. */
  readonly maxBodyBytes?: number;
  /**
   * Optional filesystem path for a `0600` JSON discovery manifest written while the server is
   * running and removed automatically when its scope closes.
   */
  readonly discoveryPath?: string;
  /** MCP tools, resources, prompts, skills, and policies to register on the server. */
  readonly registrations?: Layer.Layer<RA, RE, RR>;
}
```

### `ServerHandle`

Running handle for a loopback Streamable HTTP MCP server.

```ts
interface ServerHandle {
  readonly url: string;
  readonly host: string;
  readonly port: number;
  readonly path: string;
  readonly token: string | undefined;
  readonly discoveryPath: string | undefined;
  readonly clientConfig: ClientConfig;
}
```

### `stateResource`

Exposes a Sewed state query (and optional change stream) as an MCP resource.

```ts
const stateResource: <A, E, R = never>(options: StateResourceOptions<A, E, R>) => Layer.Layer<never, never, McpServer.McpServer | R>;
```

### `StateResourceOptions`

```ts
interface StateResourceOptions<A, E, R> {
  /** Resource URI exposed to MCP clients (for example `"app://window/state"`). */
  readonly uri: string;
  /** Human-readable resource name. */
  readonly name: string;
  readonly description?: string;
  readonly mimeType?: string;
  /** Effect that reads the current snapshot on `resources/read`. */
  readonly current: Effect.Effect<A, E, R>;
  /**
   * Optional live state stream (such as `window.state` or `NativeTheme.state`). When provided,
   * each update after the initial replay emits `notifications/resources/updated`.
   */
  readonly state?: Stream.Stream<A, E, R>;
  /** Optional serializer for `current`; defaults to `JSON.stringify(value, null, 2)`. */
  readonly serialize?: (value: A) => string | Uint8Array;
}
```

### `stdio`

Starts a scoped headless MCP server over stdio (newline-delimited JSON-RPC), suitable for CLI
subcommands and stdio-only MCP clients.

```ts
const stdio: <RA = never, RE = never, RR = never>(options: StdioOptions<RA, RE, RR>) => Effect.Effect<StdioHandle, Cause.IllegalArgumentError | RE, Scope.Scope | Exclude<McpServer.McpRequest.Without<RR>, McpServer.McpServer> | McpServer.McpRequest.From<"Requires", Exclude<McpServer.McpRequest.Only<"Requires", RR>, McpServer.ProvidedServices<Arr.NonEmptyReadonlyArray<McpProtocol.ProtocolAdapter>>>>>;
```

### `StdioHandle`

Running handle for a headless stdio MCP server.

```ts
interface StdioHandle {
  readonly server: McpServer.McpServer["Service"];
  /** Resolves cleanly once `input` reaches EOF and all queued responses have been flushed. */
  readonly awaitClose: Effect.Effect<void>;
}
```

### `StdioOptions`

```ts
interface StdioOptions<RA = never, RE = never, RR = never> {
  readonly name: string;
  readonly version: string;
  readonly instructions?: string;
  readonly description?: string;
  readonly websiteUrl?: string;
  readonly icons?: ReadonlyArray<McpSchema.Icon>;
  /** Supported MCP protocol adapters. Defaults to {@link defaultProtocols}. */
  readonly protocols?: Arr.NonEmptyReadonlyArray<McpProtocol.ProtocolAdapter>;
  /** MCP tools, resources, prompts, skills, and policies to register on the server. */
  readonly registrations?: Layer.Layer<RA, RE, RR>;
  /** Custom Node streams for testing; defaults to `process.stdin` and `process.stdout`. */
  readonly stdio?: NodeStdioOptions;
}
```

### `testClient`

Connects an in-memory typed MCP client to a registration layer for fast Node tests without
opening an HTTP port or stdio pipe.

```ts
const testClient: <RA = never, RE = never, RR = never, const Protocols extends Arr.NonEmptyReadonlyArray<McpProtocol.ProtocolAdapter> = typeof defaultProtocols>(registrations: Layer.Layer<RA, RE, RR>, options?: TestClientOptions<Protocols>) => Effect.Effect<McpTest.Client, Cause.IllegalArgumentError | RE, Scope.Scope | Exclude<McpServer.McpRequest.Without<RR>, McpServer.McpServer> | McpServer.McpRequest.From<"Requires", Exclude<McpServer.McpRequest.Only<"Requires", RR>, McpServer.ProvidedServices<Arr.NonEmptyReadonlyArray<McpProtocol.ProtocolAdapter>>>>>;
```

### `TestClientOptions`

```ts
interface TestClientOptions<
  Protocols extends Arr.NonEmptyReadonlyArray<McpProtocol.ProtocolAdapter> =
    typeof defaultProtocols,
> {
  readonly name?: string;
  readonly version?: string;
  readonly instructions?: string;
  readonly protocols?: Protocols;
}
```

### `ToolAccess`

```ts
type ToolAccess = "read" | "write";
```

### `UnarySuccess`

Extracts the decoded success type of a unary RPC by tag.

```ts
type UnarySuccess<Rpcs extends Rpc.Any, Tag extends string> =
  Extract<
    Rpcs,
    {
      readonly _tag: Tag;
    }
  > extends Rpc.Rpc<
    Tag,
    infer _Payload,
    infer Success,
    infer _Error,
    infer _Middleware,
    infer _Requires
  >
    ? Success["Type"]
    : never;
```

### `UnaryTags`

Extracts the tags of all unary (non-streaming) RPCs in a protocol.

```ts
type UnaryTags<Rpcs extends Rpc.Any> =
  Rpcs extends Rpc.Rpc<
    infer Tag,
    infer _Payload,
    infer Success,
    infer _Error,
    infer _Middleware,
    infer _Requires
  >
    ? Success extends RpcSchema.Stream<infer _A, infer _E>
      ? never
      : Tag
    : never;
```

### `writeDiscovery`

Atomically writes a `0600` discovery manifest and returns a cleanup Effect.

```ts
const writeDiscovery: (filePath: string, manifest: Discovery) => Effect.Effect<void, SewedError>;
```

## `@sewed/mcp/main`

### `Capturable`

Any Sewed web contents surface that supports `capture` (such as `window.webContents`).

```ts
interface Capturable {
  readonly capture: (
    options?: WebContents.CaptureOptions,
  ) => Effect.Effect<WebContents.Capture, SewedError, MainContext>;
}
```

### `captureTool`

Registers an opt-in read-only MCP tool that captures a PNG screenshot of a Sewed window or
web contents view and returns it as an MCP image content block.

```ts
const captureTool: (target: Capturable, options?: CaptureToolOptions) => Layer.Layer<never, never, McpServer.McpServer | MainContext>;
```

### `CaptureToolOptions`

```ts
interface CaptureToolOptions {
  /** MCP tool name. Defaults to `"capture_window"`. */
  readonly name?: string;
  /** Human-readable tool description shown to MCP clients. */
  readonly description?: string;
  /** Optional display title for the tool. */
  readonly title?: string;
}
```

### `DiagnosticsQueryOptions`

```ts
const DiagnosticsQueryOptions: Schema.Struct<{
    readonly runtime: Schema.optionalKey<Schema.Literals<readonly ["main", "renderer", "worker", "utility", "unknown"]>>;
    readonly includeSpans: Schema.optionalKey<Schema.Boolean>;
    readonly maxBlocking: Schema.optionalKey<Schema.Int>;
    readonly maxSpans: Schema.optionalKey<Schema.Int>;
}>;
type DiagnosticsQueryOptions = typeof DiagnosticsQueryOptions.Type;
```

### `DiagnosticsSnapshotLike`

Minimal structural snapshot shape satisfied by `@sewed/devtools`'s `Handle`.

```ts
interface DiagnosticsSnapshotLike {
  readonly capturedAt: number;
  readonly capacity: number;
  readonly diagnostics: {
    readonly owners: ReadonlyArray<unknown>;
    readonly bindings: ReadonlyArray<unknown>;
    readonly requests: ReadonlyArray<unknown>;
    readonly resources: ReadonlyArray<unknown>;
    readonly transfers: ReadonlyArray<unknown>;
    readonly dropped: number;
    readonly resourceDropped: number;
    readonly transferDropped: number;
    readonly complete: boolean;
    readonly closed: boolean;
  };
  readonly spans: ReadonlyArray<{
    readonly runtime?: string;
  }>;
  readonly evictedSpans: number;
  readonly droppedTraceEvents: number;
  readonly health: {
    readonly runtimes: ReadonlyArray<{
      readonly runtime?: string;
    }>;
    readonly runtimeStats?: ReadonlyArray<{
      readonly runtime?: string;
    }>;
    readonly blocking?: ReadonlyArray<{
      readonly runtime?: string;
    }>;
    readonly memory?: ReadonlyArray<{
      readonly runtime?: string;
    }>;
    readonly leaks?: ReadonlyArray<{
      readonly runtime?: string;
    }>;
    readonly queues: ReadonlyArray<{
      readonly runtime?: string;
    }>;
    readonly dropped: number;
    readonly evicted: number;
    readonly complete: boolean;
  };
}
```

### `DiagnosticsSource`

Structural handle matching `@sewed/devtools`'s `DevTools.Handle`.

```ts
interface DiagnosticsSource {
  readonly snapshot: Effect.Effect<DiagnosticsSnapshotLike>;
}
```

### `diagnosticsTool`

Registers an opt-in read-only MCP tool backed by `@sewed/devtools` that exposes per-runtime
event-loop histograms, renderer/main blocking offenders (LoAF, rAF drops, slow Effect turns),
memory growth, queue pressure, and leak warnings directly to connected AI agents.

```ts
const diagnosticsTool: (source: DiagnosticsSource, options?: DiagnosticsToolOptions) => Layer.Layer<never, never, McpServer.McpServer | MainContext>;
```

### `DiagnosticsToolOptions`

```ts
interface DiagnosticsToolOptions {
  /** MCP tool name. Defaults to `"runtime_health"`. */
  readonly name?: string;
  /** Human-readable tool description shown to MCP clients. */
  readonly description?: string;
  /** Optional display title for the tool. */
  readonly title?: string;
}
```

### `fromOwner`

Projects any running Sewed `Binding.Owner` (a worker, utility process, in-process host, or
served capability) into MCP tools over its existing Sewed `MessagePort` binding.

Calls fail cleanly with `SewedError({ code: "Closed" })` if the owner exits; nothing is
silently retried or respawned.

```ts
const fromOwner: <Rpcs extends Rpc.Any>(owner: Binding.Owner<Rpcs>, options?: ProjectOptions<Rpcs>) => Layer.Layer<never, SewedError, McpServer.McpServer | MainContext>;
```

### `MainServeOptions`

```ts
interface MainServeOptions<RA = never, RE = never, RR = never> extends ServeHttpOptions<
  RA,
  RE,
  RR
> {
  /**
   * Controls the `0600` discovery manifest file. Defaults to `true`, writing to
   * `path.join(app.getPath("userData"), "mcp.json")` unless `discoveryPath` is explicitly set.
   * Set `discovery: false` to disable writing a discovery file.
   */
  readonly discovery?: boolean;
}
```

### `ProjectOptions`

```ts
interface ProjectOptions<Rpcs extends Rpc.Any> {
  /** Optional prefix prepended to every generated MCP tool name (for example `"canvas_"`). */
  readonly prefix?: string;
  /** When set, exposes only these unary RPC tags. */
  readonly include?: ReadonlyArray<UnaryTags<Rpcs>>;
  /** Excludes these unary RPC tags from the generated MCP tools. */
  readonly exclude?: ReadonlyArray<UnaryTags<Rpcs>>;
  /** Human-readable descriptions shown to MCP clients per RPC tag. */
  readonly descriptions?: Partial<Record<UnaryTags<Rpcs>, string>>;
  /** Display titles per RPC tag. */
  readonly titles?: Partial<Record<UnaryTags<Rpcs>, string>>;
  /**
   * Read/write classification per RPC tag. Tools marked `"read"` receive `readOnlyHint: true` and
   * are permitted in `policy({ initial: "read-only" })`; unmarked tools default to `"write"`.
   */
  readonly access?: Partial<Record<UnaryTags<Rpcs>, ToolAccess>>;
  /** Marks specific RPC tags with `idempotentHint`. */
  readonly idempotent?: Partial<Record<UnaryTags<Rpcs>, boolean>>;
  /**
   * Custom MCP content mappers per RPC tag, for example turning a `Uint8Array` render or
   * screenshot into an image content block.
   */
  readonly content?: {
    readonly [Tag in UnaryTags<Rpcs>]?: (
      value: UnarySuccess<Rpcs, Tag>,
    ) => McpSchema.CallToolResult["content"];
  };
}
```

### `serve`

Starts a scoped Streamable HTTP MCP server inside the Electron main process.

Defaults to `127.0.0.1`, an ephemeral port (`0`), `/mcp`, per-launch Bearer authentication,
strict `Origin` rejection, and an atomic `0600` discovery manifest at `userData/mcp.json` that
is removed automatically when the application scope closes.

```ts
const serve: <RA = never, RE = never, RR = never>(options: MainServeOptions<RA, RE, RR>) => Effect.Effect<ServerHandle, SewedError | Cause.IllegalArgumentError | RE, MainContext | Scope.Scope | ServeHttpServices<RR>>;
```

### `ServeHttpOptions`

```ts
interface ServeHttpOptions<RA = never, RE = never, RR = never> {
  readonly name: string;
  readonly version: string;
  readonly instructions?: string;
  readonly description?: string;
  readonly websiteUrl?: string;
  readonly icons?: ReadonlyArray<McpSchema.Icon>;
  /** Supported MCP protocol adapters. Defaults to {@link defaultProtocols}. */
  readonly protocols?: Arr.NonEmptyReadonlyArray<McpProtocol.ProtocolAdapter>;
  /** Bind address. Defaults to `"127.0.0.1"`. Non-loopback hosts require `allowNonLoopback: true`. */
  readonly host?: string;
  /** Permits binding to a non-loopback host. Defaults to `false`. */
  readonly allowNonLoopback?: boolean;
  /** Listening port. Defaults to `0` (ephemeral OS-assigned port). */
  readonly port?: number;
  /** HTTP endpoint path. Defaults to `"/mcp"`. */
  readonly path?: HttpRouter.PathInput;
  /**
   * Authentication mode. Defaults to `"bearer"`, which generates a per-launch 32-byte hex token
   * and requires `Authorization: Bearer <token>` on every request.
   */
  readonly auth?: HttpAuth;
  /**
   * Browser `Origin` headers allowed to call this endpoint. Defaults to `[]`, which rejects all
   * browser origins while allowing non-browser MCP clients that omit `Origin`.
   */
  readonly allowedOrigins?: ReadonlyArray<string>;
  /** Maximum accepted HTTP request body size in bytes. Defaults to 4 MiB. */
  readonly maxBodyBytes?: number;
  /**
   * Optional filesystem path for a `0600` JSON discovery manifest written while the server is
   * running and removed automatically when its scope closes.
   */
  readonly discoveryPath?: string;
  /** MCP tools, resources, prompts, skills, and policies to register on the server. */
  readonly registrations?: Layer.Layer<RA, RE, RR>;
}
```

### `ServerHandle`

Running handle for a loopback Streamable HTTP MCP server.

```ts
interface ServerHandle {
  readonly url: string;
  readonly host: string;
  readonly port: number;
  readonly path: string;
  readonly token: string | undefined;
  readonly discoveryPath: string | undefined;
  readonly clientConfig: ClientConfig;
}
```
