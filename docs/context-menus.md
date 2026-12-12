# Show a context menu

Call `window.menu.popup(options)` from main when someone opens a context menu. The result distinguishes a selected command from a dismissal. To keep commands available across windows, use the [application menu](application-menus.md).

The popup belongs to that request. Interrupting the Effect closes its native menu. Main selects the window, and the operation requires `MainContext`.

```ts
import { Effect, Match } from "effect";
import { App, BrowserWindow } from "@sewed/core/main";

App.run(
  [],
  Effect.gen(function* () {
    const window = yield* BrowserWindow.make({ title: "Menu example" });
    const result = yield* window.menu.popup({
      items: [
        { kind: "command", id: "inspect", label: "Inspect" },
        { kind: "separator" },
        { kind: "checkbox", id: "details", label: "Show details", checked: false },
      ],
      position: { x: 24, y: 24 },
    });
    const description = Match.value(result).pipe(
      Match.when({ kind: "command" }, ({ id }) => `Selected ${id}`),
      Match.when({ kind: "checkbox" }, ({ id, checked }) => `${id}: ${checked}`),
      Match.when({ kind: "radio" }, ({ id }) => `Selected ${id}`),
      Match.when({ kind: "dismissed" }, () => "Dismissed"),
      Match.exhaustive,
    );
    yield* Effect.log(description);
  }),
);
```

## Build the menu

Use the `Menu.Item`, `Menu.PopupOptions` and `Menu.PopupResult` schemas from `@sewed/core`. Sewed validates the options when you run the Effect.

- Give each command, checkbox and radio item a unique, nonempty ID across the tree.
- Put at least one item in each submenu. A menu of separators alone is invalid.
- Supply an initial `checked` value for checkboxes and radio items. Adjacent radio items form a group.
- Use `enabled: false` to disable an item or submenu.

Omit `position` to open at the cursor. For a fixed position, pass both coordinates as nonnegative integers in device-independent pixels relative to the window's content area. Electron can move the popup to keep it on screen.

## Handle the result

| Action                        | Result                              |
| ----------------------------- | ----------------------------------- |
| Select a command              | `{ kind: "command", id }`           |
| Toggle a checkbox             | `{ kind: "checkbox", id, checked }` |
| Select a radio item           | `{ kind: "radio", id }`             |
| Press Escape or click outside | `{ kind: "dismissed" }`             |

Save the returned state if you want to reuse it next time. For native roles and keyboard shortcuts, use an [application menu](application-menus.md). Electron handles roles directly, so they cannot return a custom selection.

## Open a menu from React

Define an operation on a main-owned host and give it `Menu.PopupResult` as the result schema. Bind it to the document with `Binding.to`. The component can invoke it through `useAction`. Main keeps the menu definition, native callbacks and parent window. Giving a window access to its controls grants no menu operations.

## Completion and ownership

Only one popup can be active across all windows. A competing call fails with `Limit`. On X11 a second popup can dismiss the first without reporting completion, so Sewed rejects the second call immediately.

Interrupting the Effect closes the popup. A new call can start once the native close callback runs or the parent is destroyed. Closing the parent fails pending and later calls with `Closed`. Native construction or display errors return `Native` with the original cause.

## Share an item on macOS

Call `window.menu.share` with at least one URL, file path or text value. The second argument optionally positions the share sheet.

```ts
yield * window.menu.share({ texts: ["Export complete"] });
```

An empty sharing item fails with `Protocol`. On other platforms the operation fails with `Native`.

## Verification and limits

The external playground consumes the packed library and exercises real native menu selection, dismissal, cancellation, parent closure, and bound renderer requests. Native interactions run on Linux/X11. macOS and Windows still need native verification.

Sources: [Electron Menu](https://www.electronjs.org/docs/latest/api/menu), [MenuItem](https://www.electronjs.org/docs/latest/api/menu-item), and the [Electron menu adapter](https://github.com/electron/electron/blob/main/lib/browser/api/menu.ts).
