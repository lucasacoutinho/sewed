import { Effect, Schema } from "effect";
import { Declaration, EvaluateOptions, InputEvent } from "../Automation.ts";
import type { Members, Of } from "../Automation.ts";
import { MainContext } from "../RuntimeContext.ts";
import { SewedError } from "../SewedError.ts";
import type { Control } from "./WebContentsCore.ts";
import { protocolError } from "./ProtocolError.ts";
import { nativeError } from "./NativeOperation.ts";

export interface DebuggerLike<Reply = unknown> {
  attach(version?: string): void;
  detach(): void;
  isAttached(): boolean;
  on(event: "detach", listener: (event: Electron.Event, reason: string) => void): void;
  off(event: "detach", listener: (event: Electron.Event, reason: string) => void): void;
  sendCommand(method: string, params?: unknown): Promise<Reply>;
}

/** The structural subset of a WebContents the automation group drives. */
export interface Contents<Evaluation = unknown> {
  isDestroyed(): boolean;
  executeJavaScript(code: string, userGesture?: boolean): Promise<Evaluation>;
  executeJavaScriptInIsolatedWorld(
    worldId: number,
    scripts: ReadonlyArray<{ readonly code: string }>,
    userGesture?: boolean,
  ): Promise<Evaluation>;
  sendInputEvent(
    event: Electron.MouseInputEvent | Electron.MouseWheelInputEvent | Electron.KeyboardInputEvent,
  ): void;
  readonly debugger: DebuggerLike;
}

const decodeAutomation = Schema.decodeUnknownSync(Declaration);
const decodeEvaluateOptions = Schema.decodeUnknownSync(EvaluateOptions);
const decodeInput = Schema.decodeUnknownSync(InputEvent);
const decodeJson = Schema.decodeUnknownSync(Schema.Json);

/** The declaration that grants nothing. */
export type NoDeclaration = Pick<Declaration, never>;

const decodeResult = <T, I>(result: Schema.Codec<T, I>, value: unknown) =>
  Effect.mapError(Schema.decodeUnknownEffect(result)(value), (cause) =>
    protocolError("Result does not match the declared schema", cause),
  );

export const make = <A extends Declaration = NoDeclaration>(
  declaration: A | undefined,
  contents: Contents,
  control: Pick<Control, "isClosed" | "closedError">,
): { readonly automation: Of<A>; readonly release: () => void } => {
  const declared = declaration === undefined ? {} : decodeAutomation(declaration);
  const allowlist = new Set<string>(declared.devtools ?? []);
  const nativeDebugger = contents.debugger;
  const guarded = <T>(
    granted: boolean,
    what: string,
    run: () => Effect.Effect<T, SewedError>,
  ): Effect.Effect<T, SewedError, MainContext> =>
    Effect.andThen(
      MainContext,
      Effect.suspend(() => {
        if (!granted) {
          return Effect.fail(protocolError(`${what} was not declared for these contents`));
        }
        if (control.isClosed() || contents.isDestroyed()) {
          return Effect.fail(control.closedError());
        }
        return run();
      }),
    );
  const failure = (message: string) => (cause: unknown) =>
    cause instanceof SewedError
      ? cause
      : contents.isDestroyed()
        ? control.closedError()
        : nativeError(message, cause);
  let ownsDebuggerAttachment = false;
  const onDebuggerDetached = () => {
    ownsDebuggerAttachment = false;
    nativeDebugger.off("detach", onDebuggerDetached);
  };
  const attach = Effect.try({
    try: () => {
      if (ownsDebuggerAttachment) {
        if (nativeDebugger.isAttached()) {
          return;
        }
        ownsDebuggerAttachment = false;
      }
      if (nativeDebugger.isAttached()) {
        throw new SewedError({
          code: "Limit",
          message: "Another debugger holds these contents",
        });
      }
      nativeDebugger.attach("1.3");
      ownsDebuggerAttachment = true;
      nativeDebugger.on("detach", onDebuggerDetached);
    },
    catch: (cause) =>
      cause instanceof SewedError
        ? cause
        : cause instanceof Error && /already attached/i.test(cause.message)
          ? new SewedError({
              code: "Limit",
              message: "Another debugger holds these contents",
              cause,
            })
          : nativeError("Could not attach the debugger", cause),
  });
  const members: Members<A> = {
    evaluate: (script, result, options = {}) =>
      guarded(declared.evaluate === true, "evaluate", () =>
        Effect.gen(function* () {
          const settings = yield* Effect.try({
            try: () => decodeEvaluateOptions(options),
            catch: (cause) => protocolError("Invalid evaluate options", cause),
          });
          const value = yield* Effect.tryPromise({
            try: () =>
              settings.world === undefined
                ? contents.executeJavaScript(script, settings.userGesture === true)
                : contents.executeJavaScriptInIsolatedWorld(
                    settings.world,
                    [{ code: script }],
                    settings.userGesture === true,
                  ),
            catch: failure("Page threw during evaluate"),
          });
          return yield* decodeResult(result, value);
        }),
      ),
    devtools: (method, params, result) =>
      guarded(allowlist.size > 0, "devtools", () =>
        Effect.gen(function* () {
          const name: string = method;
          if (!allowlist.has(name)) {
            return yield* protocolError(`${name} is outside the DevTools allowlist`);
          }
          const parameters = yield* Effect.try({
            try: () => (params === undefined ? undefined : decodeJson(params)),
            catch: (cause) => protocolError("Invalid DevTools parameters", cause),
          });
          yield* attach;
          const value = yield* Effect.tryPromise({
            try: () => nativeDebugger.sendCommand(name, parameters),
            catch: failure(`${name} failed`),
          });
          return yield* decodeResult(result, value);
        }),
      ),
    input: (event) =>
      guarded(declared.input === true, "input", () =>
        Effect.try({
          try: () => {
            const { modifiers, ...rest } = decodeInput(event);
            contents.sendInputEvent(
              modifiers === undefined ? rest : { ...rest, modifiers: [...modifiers] },
            );
          },
          catch: (cause) =>
            Schema.isSchemaError(cause)
              ? protocolError("Invalid input event", cause)
              : failure("Could not send input event")(cause),
        }),
      ),
  };
  // Every member exists at runtime and fails with Protocol when undeclared; the declared type
  // only picks the declared ones, so no cast is needed.
  return {
    automation: members,
    release: () => {
      nativeDebugger.off("detach", onDebuggerDetached);
      if (!ownsDebuggerAttachment) {
        return;
      }
      ownsDebuggerAttachment = false;
      if (contents.isDestroyed()) {
        return;
      }
      try {
        if (nativeDebugger.isAttached()) {
          nativeDebugger.detach();
        }
      } catch {
        // The contents are closing; a detach failure leaves nothing to release.
      }
    },
  };
};
