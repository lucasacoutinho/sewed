import { ClipboardItem, clipboard } from "electron";
import type { Layer } from "effect";
import { Effect, Schema } from "effect";
import { fromHandlers } from "../Capability.ts";
import {
  Format as ClipboardFormat,
  Content as ClipboardContent,
  capability as clipboardCapability,
} from "../Clipboard.ts";
import type { Policy as ClipboardPolicy } from "../Clipboard.ts";
import { MainContext } from "../RuntimeContext.ts";
import { SewedError } from "../SewedError.ts";
import { operations as clipboardPolicyOperations } from "./ClipboardPolicy.ts";
import type { Core } from "./ClipboardPolicy.ts";
import { only } from "./Platform.ts";
import { protocolError } from "./ProtocolError.ts";

export { Content, Format, Policy, capability, protocol } from "../Clipboard.ts";

const decodeFormat = Schema.decodeUnknownSync(ClipboardFormat);
const decodeContent = Schema.decodeUnknownSync(ClipboardContent);

const nativeError = (cause: unknown) =>
  cause instanceof SewedError
    ? cause
    : new SewedError({ code: "Native", message: "Clipboard operation failed", cause });

const operation = <A>(run: () => Promise<A>): Effect.Effect<A, SewedError, MainContext> =>
  Effect.andThen(MainContext, Effect.tryPromise({ try: run, catch: nativeError }));

const bookmarkType = "electron application/bookmark";
const mediaTypes: Record<ClipboardFormat, string> = {
  text: "text/plain",
  html: "text/html",
  rtf: "text/rtf",
  image: "image/png",
  bookmark: bookmarkType,
};

const isBlob = Schema.is(Schema.instanceOf(Blob));
const isBookmark = (value: unknown): value is { readonly title: string; readonly url: string } =>
  typeof value === "object" &&
  value !== null &&
  typeof (value as { title?: unknown }).title === "string" &&
  typeof (value as { url?: unknown }).url === "string";

const item = (content: Exclude<ClipboardContent, { readonly kind: "text" }>): ClipboardItem => {
  switch (content.kind) {
    case "html":
      return new ClipboardItem({
        [mediaTypes.html]: content.html,
        ...(content.text === undefined ? null : { [mediaTypes.text]: content.text }),
      });
    case "rtf":
      return new ClipboardItem({ [mediaTypes.rtf]: content.rtf });
    case "image":
      return new ClipboardItem({
        [mediaTypes.image]: new Blob([new Uint8Array(content.png)], { type: mediaTypes.image }),
      });
    case "bookmark":
      return new ClipboardItem({ [bookmarkType]: { title: content.title, url: content.url } });
  }
};

const text = async (item: ClipboardItem, type: string): Promise<string> => {
  const payload = await item.getType(type);
  if (!isBlob(payload)) {
    throw protocolError(`Clipboard payload for ${type} is not a blob`);
  }
  return payload.text();
};

/**
 * The clipboard operations over one of Electron's clipboards: the system one, or on Linux the
 * primary selection. `target` is read at each call, and its failure is the operation's.
 */
const operationsOver = (target: () => Electron.Clipboard): Core<MainContext> => {
  /** Enumerating the clipboard materializes every platform format, so presence is checked first. */
  const entry = async (format: ClipboardFormat): Promise<ClipboardItem | undefined> => {
    if (!(await target().has(mediaTypes[format]))) {
      return undefined;
    }
    const items = await target().read();
    return items.find((item) => item.types.includes(mediaTypes[format]));
  };

  const readContent = async (format: ClipboardFormat): Promise<ClipboardContent | null> => {
    if (format === "text") {
      const value = await target().readText();
      return value === "" ? null : { kind: "text", text: value };
    }
    const item = await entry(format);
    if (item === undefined) {
      return null;
    }
    switch (format) {
      case "html": {
        const html = await text(item, mediaTypes.html);
        return item.types.includes(mediaTypes.text)
          ? { kind: "html", html, text: await text(item, mediaTypes.text) }
          : { kind: "html", html };
      }
      case "rtf":
        return { kind: "rtf", rtf: await text(item, mediaTypes.rtf) };
      case "image": {
        const payload = await item.getType(mediaTypes.image);
        if (!isBlob(payload)) {
          throw protocolError("Clipboard image payload is not a blob");
        }
        return { kind: "image", png: new Uint8Array(await payload.arrayBuffer()) };
      }
      case "bookmark": {
        const payload = await item.getType(bookmarkType);
        if (!isBookmark(payload)) {
          throw protocolError("Clipboard bookmark payload is malformed");
        }
        return { kind: "bookmark", title: payload.title, url: payload.url };
      }
    }
  };

  const writeContent = (content: ClipboardContent): Promise<void> =>
    content.kind === "text" ? target().writeText(content.text) : target().write([item(content)]);

  /** Reads one format, or `null` when the clipboard holds nothing of that kind. */
  const read = (
    format: ClipboardFormat,
  ): Effect.Effect<ClipboardContent | null, SewedError, MainContext> =>
    Effect.andThen(
      Effect.try({
        try: () => decodeFormat(format),
        catch: (cause) => protocolError("Invalid clipboard format", cause),
      }),
      (value) => operation(() => readContent(value)),
    );

  /** Replaces the clipboard atomically with one piece of content. */
  const write = (content: ClipboardContent): Effect.Effect<void, SewedError, MainContext> =>
    Effect.andThen(
      Effect.try({
        try: () => decodeContent(content),
        catch: (cause) => protocolError("Invalid clipboard content", cause),
      }),
      (value) => operation(() => writeContent(value)),
    );

  /** Presence checks run in parallel, one per format, without materializing any content. */
  const formats: Effect.Effect<ReadonlyArray<ClipboardFormat>, SewedError, MainContext> = operation(
    async () => {
      const present = await Promise.all(
        ClipboardFormat.literals.map((format) => target().has(mediaTypes[format])),
      );
      return ClipboardFormat.literals.filter((_, index) => present[index]);
    },
  );

  const clear: Effect.Effect<void, SewedError, MainContext> = operation(async () => {
    target().clear();
  });
  return { read, write, formats, clear };
};

const system = operationsOver(() => clipboard);

/** Direct main-process read of one format, or `null` if absent. Use {@link native} to enforce a {@link Policy}. */
export const read: (
  format: ClipboardFormat,
) => Effect.Effect<ClipboardContent | null, SewedError, MainContext> = system.read;

/** Direct main-process write replacing the clipboard atomically. Use {@link native} to enforce a {@link Policy}. */
export const write: (content: ClipboardContent) => Effect.Effect<void, SewedError, MainContext> =
  system.write;

/** Direct main-process query of formats currently on the clipboard. Use {@link native} to enforce a {@link Policy}. */
export const formats: Effect.Effect<
  ReadonlyArray<ClipboardFormat>,
  SewedError,
  MainContext
> = system.formats;

/** Direct main-process clear of the system clipboard. Use {@link native} to enforce a {@link Policy}. */
export const clear: Effect.Effect<void, SewedError, MainContext> = system.clear;

/**
 * The primary selection on Linux: what was last selected, pasted with the middle button. It has
 * the system clipboard's operations and is main's alone, with no policy and no capability. Every
 * operation fails `Native` on other platforms.
 */
export const selection: Core<MainContext> = operationsOver(() => {
  only(["linux"], "The selection clipboard");
  return clipboard.selection;
});

// Electron only ever sees a format the policy allowed.
const core = system;

/**
 * The clipboard capability for main. The policy lives in this Layer, not in a separate host, so
 * `Capability.serve(Clipboard.capability)` gives a document exactly the rules a main-side call
 * obeys.
 */
export const native = (
  policy: ClipboardPolicy,
): Layer.Layer<typeof clipboardCapability, SewedError, MainContext> =>
  fromHandlers(clipboardCapability, (implement) =>
    implement(
      Effect.map(clipboardPolicyOperations(policy, core), (operations) => ({
        read: ({ format }) => operations.read(format),
        write: ({ content }) => operations.write(content),
        formats: () => operations.formats,
        clear: () => operations.clear,
      })),
    ),
  );
