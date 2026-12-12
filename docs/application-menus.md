# Build an application menu

Use `App.menu(options)` for commands shared across the application. Keep the menu in the application scope and read its `selections` stream. For commands tied to a right-click in one window, use a [context menu](context-menus.md).

Acquiring the resource installs the menu. The stream delivers future custom selections, and the scope handles cleanup.

```ts
import { Effect, Match, Stream } from "effect";
import { App, BrowserWindow } from "@sewed/core/main";

App.run(
  [],
  Effect.gen(function* () {
    const window = yield* BrowserWindow.make({ title: "Menu example" });
    const menu = yield* App.menu({
      items: [
        {
          kind: "submenu",
          label: "&Window",
          items: [
            {
              kind: "command",
              id: "show",
              label: "Show window",
              accelerator: "CommandOrControl+Shift+S",
            },
            { kind: "role", role: "close" },
          ],
        },
        { kind: "role", role: "editMenu" },
      ],
    });
    yield* menu.selections.pipe(
      Stream.runForEach((selection) =>
        Match.value(selection).pipe(
          Match.when({ kind: "command", id: "show" }, () => window.show),
          Match.orElse(() => Effect.void),
        ),
      ),
    );
  }),
);
```

The command deliberately targets the captured window owner. Using it after that window closes fails with `Closed`; Sewed does not create a replacement. Use application-owned work or explicit bindings when a command needs a different owner. A scoped fork can observe selections alongside other setup work. Observe its fiber if an observer failure should stop the application.

## Data and boundaries

`Menu.ApplicationOptions`, `Menu.ApplicationItem`, and `Menu.Selection` are inert schemas from `@sewed/core`. Menu installation is `App.menu` in `@sewed/core/main`, a scoped main resource; its `selections` stream carries no requirement of its own because the handle was acquired under `MainContext`. React and worker programs cannot observe it directly. To forward selections to a renderer, keep a main-owned observer and expose its data through a host and explicit binding. The renderer's subscription then owns only its transport connection.

Top-level items are labeled submenus or standard menu roles: `appMenu`, `fileMenu`, `editMenu`, `viewMenu`, and `windowMenu`. Submenus accept commands, checkboxes, radio items, separators, nested submenus, and supported native roles. Custom IDs are nonempty and unique across the entire tree. Menus are nonempty and cannot contain only separators. Checkbox and radio items require an initial `checked` value. Options are decoded and copied at startup; later mutation does not update the menu.

### Keyboard shortcuts and roles

Give a custom item an `accelerator` such as `CommandOrControl+Shift+S`. Electron interprets the shortcut for the current platform. Check for conflicts in your application.

Choose a native role when you want Electron to supply the label, shortcut and focused-window behavior. Availability varies by platform. For example, tab roles can have empty labels outside macOS.

| Task              | Leaf roles                                                                                                                                    |
| ----------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| Edit              | `undo`, `redo`, `cut`, `copy`, `paste`, `pasteAndMatchStyle`, `delete`, `selectAll`                                                           |
| Inspect or reload | `reload`, `forceReload`, `toggleDevTools`                                                                                                     |
| Zoom              | `resetZoom`, `zoomIn`, `zoomOut`, `togglefullscreen`                                                                                          |
| Manage windows    | `minimize`, `close`, `front`, `zoom`, `window`                                                                                                |
| Manage the app    | `about`, `quit`, `services`, `hide`, `hideOthers`, `unhide`, `help`                                                                           |
| Recent documents  | `recentDocuments`, `clearRecentDocuments`                                                                                                     |
| Organize tabs     | `toggleTabBar`, `selectNextTab`, `selectPreviousTab`, `showAllTabs`, `mergeAllWindows`, `moveTabToNewWindow`                                  |
| Text and speech   | `toggleSpellChecker`, `showSubstitutions`, `toggleSmartQuotes`, `toggleSmartDashes`, `toggleTextReplacement`, `startSpeaking`, `stopSpeaking` |

A submenu with a role can use Electron's default label. Give every other submenu a label. The `help` and `window` roles allow additional items. For `services` and `recentDocuments`, macOS supplies the items. A nonempty custom list fails with `Protocol` on every platform.

To show the macOS share sheet, use [the window's share operation](context-menus.md#share-an-item-on-macos).

A role item has no command ID or custom handler and emits no selection. Custom commands emit `{ kind: "command", id }`, checkboxes include their actual native `checked` value, and radio selections emit their ID. There is no dismissal event for a persistent menu. Unknown native callbacks and options are stripped before constructing the native template.

## Lifetimes and failure

`App.menu` installs the menu once for its scope. It persists across observer completion, interruption, or failure; renderer reloads; and window closure. New windows inherit it. Where a decider on `Decidables.App.LastWindowClosed` answers `"stay"`, it also survives having no windows. An application that never calls `App.menu` keeps Electron's default menu behavior; a second live `App.menu` fails `Limit`.

Observers receive future events independently, with no replay. An event with no observers has no custom handler. Each observer has a queue of 128 pending selections. A slow observer drains its accepted events and then fails with `Limit`; other observers and native roles remain usable. Native events do not wait for an Effect handler to finish. Applications decide whether observation failures should stop their setup program or be handled locally.

Ending an observer releases its queue registration. Application shutdown closes all menu observers and destroys its scoped windows before Electron exits. Native command callbacks stop delivering when the application scope closes. A callback from an unmanaged native replacement cannot emit through the old menu; directly replacing the menu with Electron APIs is outside this contract.

Invalid options fail acquisition with `Protocol`; native construction or installation failures fail it with `Native`. Scoped restoration is not supported.

## Replacing the menu

`menu.replace(options)` replaces the installed native menu. It validates the same `Menu.ApplicationOptions` schema, builds the new native menu, and installs it. Existing observers keep receiving selections, now from the new menu. A callback from the replaced menu does not emit, because each installed menu publishes only while it is Electron's application menu. Replacement never returns to an earlier menu, so it does not share the teardown problem described below.

Invalid options fail with `Protocol` and leave the current menu installed. A native construction or installation failure fails with `Native`. After the menu's scope closes, `replace` also fails with `Closed`.

## Change one item

Use `menu.item(id)` to read the current label, enabled state, visibility, check state, command ID and user accelerator. Use `menu.update` to change a label, sublabel, visibility, enabled state or check state without closing an open submenu.

```ts
yield * menu.update("show", { label: "Show main window", enabled: true });
```

An unknown ID or invalid change fails with `Protocol`. A closed menu fails with `Closed`. On platforms that report menu visibility, `menu.visibility` emits `"will-show"` and `"will-close"` in main.

## Why the app owns the menu

An open submenu can remain visible after replacing the menu bar on X11. Closing an observer stops its callbacks but cannot dismiss that native submenu. Keep the installation in the application scope and let each consumer own its subscription.

## Verification and limits

The external playground consumes the packed package and uses X11 keyboard input to exercise menu-bar navigation, native shortcuts, checkbox/radio state, editing roles, and window closure. It also verifies independent observers, bounded overflow, renderer bindings/reload, startup failures, and application shutdown with a submenu open. It replaces the menu while a submenu is open, checks that the replaced menu's callbacks stay silent while the new menu's accelerator reaches observers, and rejects invalid replacements and a second live menu. These runs cover Linux/X11; macOS and Windows still need native verification.

There is no per-item update API, previous-menu restoration, native window reference in selection events, tray menu, icon support, or global shortcut registration. Context popup schemas continue to exclude roles because their request-result contract must report the selection.

Sources: [Electron Menu](https://www.electronjs.org/docs/latest/api/menu), [MenuItem](https://www.electronjs.org/docs/latest/api/menu-item), the [Electron menu-bar runner](https://github.com/electron/electron/blob/main/shell/browser/ui/views/menu_delegate.cc), and its separate [context popup runner](https://github.com/electron/electron/blob/main/shell/browser/api/electron_api_menu_views.cc).

The menu handle also has `visibility`, a stream of `will-show` and `will-close` as the menu opens and closes, where the platform reports it.

Each menu has one owner. The native menu is a single tree, so one place in the program builds it: a feature that wants items in it hands that place its part of the tree as data, and afterwards changes its own items with `update(id, change)`. The library has no registry that merges contributions from several owners, because the order and grouping of a menu are one decision and not several.

A window on Linux or Windows takes a menu bar of its own with `window.setMenu(options)`, in place of the application menu, and macOS takes a dock menu with `App.dock.menu(options)`. Each is the same owned menu: one at a time in its place, released with its scope, with `selections`, `item`, `update`, `replace` and `visibility`. A command, checkbox or radio item may carry a `badge` on macOS.

`menu.item(id)` reads one installed item (label, enabled, visible, checked, Electron's `commandId`, and the `userAccelerator` a person assigned it on macOS, `null` elsewhere) and `menu.update(id, change)` changes it in place, without rebuilding the menu; both fail `Protocol` for an id the menu does not have.
