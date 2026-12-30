import { Effect, Schema } from "effect";
import { Menu, SewedError } from "@sewed/core";
import type { ElectrobunMenuItemConfig } from "../RuntimeTypes.ts";

export interface TrackedMenuItem {
  readonly kind: "command" | "checkbox" | "radio";
  readonly id: string;
  label: string;
  enabled: boolean;
  checked: boolean;
  visible: boolean;
  sublabel?: string;
  toolTip?: string;
}

const decodeUpdate = Schema.decodeUnknownSync(Menu.ItemUpdate);

type AnySewedItem = Menu.Item | Menu.ApplicationItem;

/** Translates Sewed menu trees into Electrobun `MenuItemConfig[]` and tracks mutable item states. */
export const translateMenu = (
  items: ReadonlyArray<AnySewedItem>,
  actionPrefix: string,
): {
  readonly config: Array<ElectrobunMenuItemConfig>;
  readonly tracked: Map<string, TrackedMenuItem>;
} => {
  const tracked = new Map<string, TrackedMenuItem>();

  const convert = (entries: ReadonlyArray<AnySewedItem>): Array<ElectrobunMenuItemConfig> =>
    entries.map((entry): ElectrobunMenuItemConfig => {
      switch (entry.kind) {
        case "separator":
          return { type: "divider" };
        case "role":
          return { role: entry.role };
        case "submenu": {
          const submenu = convert(entry.items);
          return {
            ...(entry.label === undefined ? null : { label: entry.label }),
            ...("role" in entry && entry.role !== undefined ? { role: entry.role } : null),
            ...(entry.enabled === undefined ? null : { enabled: entry.enabled }),
            submenu,
          };
        }
        case "command": {
          const item: TrackedMenuItem = {
            kind: "command",
            id: entry.id,
            label: entry.label,
            enabled: entry.enabled ?? true,
            checked: false,
            visible: true,
            ...(entry.sublabel === undefined ? null : { sublabel: entry.sublabel }),
            ...(entry.toolTip === undefined ? null : { toolTip: entry.toolTip }),
          };
          tracked.set(entry.id, item);
          return {
            type: "normal",
            label: item.label,
            action: `${actionPrefix}:${entry.id}`,
            enabled: item.enabled,
            ...("accelerator" in entry && entry.accelerator !== undefined
              ? { accelerator: entry.accelerator }
              : null),
            ...(entry.toolTip === undefined ? null : { tooltip: entry.toolTip }),
          };
        }
        case "checkbox":
        case "radio": {
          const item: TrackedMenuItem = {
            kind: entry.kind,
            id: entry.id,
            label: entry.label,
            enabled: entry.enabled ?? true,
            checked: entry.checked,
            visible: true,
            ...(entry.sublabel === undefined ? null : { sublabel: entry.sublabel }),
            ...(entry.toolTip === undefined ? null : { toolTip: entry.toolTip }),
          };
          tracked.set(entry.id, item);
          return {
            type: "normal",
            label: item.label,
            action: `${actionPrefix}:${entry.id}`,
            enabled: item.enabled,
            checked: item.checked,
            ...("accelerator" in entry && entry.accelerator !== undefined
              ? { accelerator: entry.accelerator }
              : null),
            ...(entry.toolTip === undefined ? null : { tooltip: entry.toolTip }),
          };
        }
        default: {
          const exhaustive: never = entry;
          return exhaustive;
        }
      }
    });

  return { config: convert(items), tracked };
};

export const selectionFromAction = (
  action: string,
  actionPrefix: string,
  tracked: ReadonlyMap<string, TrackedMenuItem>,
): Menu.Selection | undefined => {
  const prefix = `${actionPrefix}:`;
  if (!action.startsWith(prefix)) {
    return undefined;
  }
  const id = action.slice(prefix.length);
  const item = tracked.get(id);
  if (item === undefined) {
    return undefined;
  }
  if (item.kind === "command") {
    return { kind: "command", id };
  }
  if (item.kind === "checkbox") {
    item.checked = !item.checked;
    return { kind: "checkbox", id, checked: item.checked };
  }
  item.checked = true;
  return { kind: "radio", id };
};

export const readItemState = (
  tracked: ReadonlyMap<string, TrackedMenuItem>,
  id: string,
): Effect.Effect<Menu.ItemState, SewedError> =>
  Effect.suspend(() => {
    const item = tracked.get(id);
    if (item === undefined) {
      return Effect.fail(new SewedError({ code: "Protocol", message: `Unknown menu item: ${id}` }));
    }
    return Effect.succeed({
      id: item.id,
      label: item.label,
      enabled: item.enabled,
      visible: item.visible,
      checked: item.checked,
      commandId: 0,
      userAccelerator: null,
    });
  });

export const applyItemUpdate = (
  tracked: Map<string, TrackedMenuItem>,
  id: string,
  change: Menu.ItemUpdate,
): Effect.Effect<TrackedMenuItem, SewedError> =>
  Effect.try({
    try: () => {
      const valid = decodeUpdate(change);
      const item = tracked.get(id);
      if (item === undefined) {
        throw new SewedError({ code: "Protocol", message: `Unknown menu item: ${id}` });
      }
      if (valid.label !== undefined) {
        item.label = valid.label;
      }
      if (valid.enabled !== undefined) {
        item.enabled = valid.enabled;
      }
      if (valid.visible !== undefined) {
        item.visible = valid.visible;
      }
      if (valid.checked !== undefined) {
        item.checked = valid.checked;
      }
      if (valid.sublabel !== undefined) {
        item.sublabel = valid.sublabel;
      }
      return item;
    },
    catch: (cause) =>
      cause instanceof SewedError
        ? cause
        : new SewedError({ code: "Protocol", message: "Invalid menu item update", cause }),
  });
