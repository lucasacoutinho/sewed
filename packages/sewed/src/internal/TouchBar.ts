import { TouchBar as NativeTouchBar, nativeImage } from "electron";
import type { BaseWindow } from "electron";
import { Deferred, Effect, Schema, Stream } from "effect";
import { MainContext } from "../RuntimeContext.ts";
import { SewedError } from "../SewedError.ts";
import { Options as TouchBarOptions } from "../TouchBar.ts";
import type { Item as TouchBarItem, Interaction as TouchBarInteraction } from "../TouchBar.ts";
import { make as observersMake } from "./Observers.ts";
import { protocolError } from "./ProtocolError.ts";
import { nativeError } from "./NativeOperation.ts";

export { Interaction, Item, Options } from "../TouchBar.ts";

const decodeOptions = Schema.decodeUnknownSync(TouchBarOptions);

type NativeItem = ConstructorParameters<typeof NativeTouchBar>[0]["items"] extends
  | Array<infer I>
  | undefined
  ? I
  : never;

const build = (
  items: ReadonlyArray<TouchBarItem>,
  emit: (interaction: TouchBarInteraction) => void,
) => new NativeTouchBar({ items: items.map((item) => nativeItem(item, emit)) });

const nativeItem = (
  item: TouchBarItem,
  emit: (interaction: TouchBarInteraction) => void,
): NativeItem => {
  switch (item.kind) {
    case "button": {
      const icon = item.icon === undefined ? undefined : nativeImage.createFromPath(item.icon);
      if (icon !== undefined && icon.isEmpty()) {
        throw protocolError(`Touch bar icon is not a readable image: ${item.icon}`);
      }
      return new NativeTouchBar.TouchBarButton({
        ...(item.label === undefined ? null : { label: item.label }),
        ...(item.accessibilityLabel === undefined
          ? null
          : { accessibilityLabel: item.accessibilityLabel }),
        ...(item.backgroundColor === undefined ? null : { backgroundColor: item.backgroundColor }),
        ...(icon === undefined ? null : { icon }),
        ...(item.iconPosition === undefined ? null : { iconPosition: item.iconPosition }),
        ...(item.enabled === undefined ? null : { enabled: item.enabled }),
        click: () => emit({ kind: "click", id: item.id }),
      });
    }
    case "label":
      return new NativeTouchBar.TouchBarLabel({
        label: item.label,
        ...(item.textColor === undefined ? null : { textColor: item.textColor }),
      });
    case "spacer":
      return new NativeTouchBar.TouchBarSpacer(item.size === undefined ? {} : { size: item.size });
    case "slider":
      return new NativeTouchBar.TouchBarSlider({
        ...(item.label === undefined ? null : { label: item.label }),
        ...(item.value === undefined ? null : { value: item.value }),
        ...(item.minValue === undefined ? null : { minValue: item.minValue }),
        ...(item.maxValue === undefined ? null : { maxValue: item.maxValue }),
        change: (value) => emit({ kind: "slider", id: item.id, value }),
      });
    case "segmented":
      return new NativeTouchBar.TouchBarSegmentedControl({
        segments: item.segments.map((segment) => ({ ...segment })),
        ...(item.selectedIndex === undefined ? null : { selectedIndex: item.selectedIndex }),
        ...(item.mode === undefined ? null : { mode: item.mode }),
        ...(item.segmentStyle === undefined ? null : { segmentStyle: item.segmentStyle }),
        change: (index, selected) => emit({ kind: "segment", id: item.id, index, selected }),
      });
    case "color-picker":
      return new NativeTouchBar.TouchBarColorPicker({
        ...(item.availableColors === undefined
          ? null
          : { availableColors: [...item.availableColors] }),
        ...(item.selectedColor === undefined ? null : { selectedColor: item.selectedColor }),
        change: (color) => emit({ kind: "color", id: item.id, color }),
      });
    case "scrubber":
      return new NativeTouchBar.TouchBarScrubber({
        items: item.items.map((entry) => ({ ...entry })),
        ...(item.selectedStyle === undefined ? null : { selectedStyle: item.selectedStyle }),
        ...(item.overlayStyle === undefined ? null : { overlayStyle: item.overlayStyle }),
        ...(item.showArrowButtons === undefined
          ? null
          : { showArrowButtons: item.showArrowButtons }),
        ...(item.mode === undefined ? null : { mode: item.mode }),
        ...(item.continuous === undefined ? null : { continuous: item.continuous }),
        select: (index) => emit({ kind: "scrubber", id: item.id, index, change: "select" }),
        highlight: (index) => emit({ kind: "scrubber", id: item.id, index, change: "highlight" }),
      });
    case "other-items-proxy":
      return new NativeTouchBar.TouchBarOtherItemsProxy();
    case "popover":
      return new NativeTouchBar.TouchBarPopover({
        ...(item.label === undefined ? null : { label: item.label }),
        ...(item.showCloseButton === undefined ? null : { showCloseButton: item.showCloseButton }),
        items: build(item.items, emit),
      });
    case "group":
      return new NativeTouchBar.TouchBarGroup({ items: build(item.items, emit) });
  }
};

export interface Handle {
  /** Replaces the window's touch bar; macOS only, `Native` elsewhere. */
  readonly set: (options: TouchBarOptions) => Effect.Effect<void, SewedError, MainContext>;
  readonly clear: Effect.Effect<void, SewedError, MainContext>;
  /** Interactions with the current bar; each observer owns a queue of 128 events. */
  readonly interactions: Stream.Stream<TouchBarInteraction, SewedError, MainContext>;
}

export const make = (
  native: BaseWindow,
  isClosed: () => boolean,
  closed: Deferred.Deferred<void>,
): Handle => {
  const observers = observersMake<TouchBarInteraction>("Touch bar");
  const operation = <A>(run: () => A): Effect.Effect<A, SewedError, MainContext> =>
    Effect.andThen(
      MainContext,
      Effect.try({
        try: () => {
          if (isClosed()) {
            throw new SewedError({ code: "Closed", message: "Window is closed" });
          }
          if (process.platform !== "darwin") {
            throw nativeError("The touch bar is unavailable on this platform", undefined);
          }
          return run();
        },
        catch: (cause) =>
          cause instanceof SewedError ? cause : nativeError("Touch bar operation failed", cause),
      }),
    );
  return {
    set: (options) =>
      Effect.andThen(
        Effect.try({
          try: () => decodeOptions(options),
          catch: (cause) =>
            cause instanceof SewedError ? cause : protocolError("Invalid touch bar", cause),
        }),
        (settings) =>
          operation(() => {
            const bar = new NativeTouchBar({
              items: settings.items.map((item) => nativeItem(item, observers.publish)),
              ...(settings.escapeItem === undefined
                ? null
                : { escapeItem: nativeItem(settings.escapeItem, observers.publish) }),
            });
            native.setTouchBar(bar);
          }),
      ),
    clear: operation(() => {
      native.setTouchBar(null);
    }),
    interactions: observers.stream.pipe(Stream.interruptWhen(Deferred.await(closed))),
  };
};
