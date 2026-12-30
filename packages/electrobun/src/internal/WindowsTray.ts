import { randomUUID } from "node:crypto";
import type { Menu } from "@sewed/core";
import { SewedError } from "@sewed/core";

export type WindowsMenuItem =
  | { readonly kind: "separator" }
  | {
      readonly kind: "command";
      readonly id: string;
      readonly label: string;
      readonly enabled: boolean;
    }
  | {
      readonly kind: "checkbox";
      readonly id: string;
      readonly label: string;
      readonly enabled: boolean;
      readonly checked: boolean;
    }
  | {
      readonly kind: "radio";
      readonly id: string;
      readonly label: string;
      readonly enabled: boolean;
      readonly checked: boolean;
    }
  | {
      readonly kind: "submenu";
      readonly label: string;
      readonly enabled: boolean;
      readonly items: ReadonlyArray<WindowsMenuItem>;
    };

export const toWindowsMenuItems = (
  items: ReadonlyArray<Menu.Item>,
): ReadonlyArray<WindowsMenuItem> =>
  items.map((entry): WindowsMenuItem => {
    switch (entry.kind) {
      case "separator":
        return { kind: "separator" };
      case "command":
        return {
          kind: "command",
          id: entry.id,
          label: entry.label,
          enabled: entry.enabled ?? true,
        };
      case "checkbox":
        return {
          kind: "checkbox",
          id: entry.id,
          label: entry.label,
          enabled: entry.enabled ?? true,
          checked: entry.checked,
        };
      case "radio":
        return {
          kind: "radio",
          id: entry.id,
          label: entry.label,
          enabled: entry.enabled ?? true,
          checked: entry.checked,
        };
      case "submenu":
        return {
          kind: "submenu",
          label: entry.label,
          enabled: entry.enabled ?? true,
          items: toWindowsMenuItems(entry.items),
        };
      default: {
        const exhaustive: never = entry;
        return exhaustive;
      }
    }
  });

/** Returns true when this menu level includes checkboxes or radios that need a check gutter. */
export const menuNeedsCheckColumn = (items: ReadonlyArray<WindowsMenuItem>): boolean =>
  items.some((item) => item.kind === "checkbox" || item.kind === "radio");

/**
 * Applies a selected item id to a Windows menu tree, toggling checkboxes and updating
 * contiguous radio groups so subsequent popup menus reflect the new state.
 */
export const updateWindowsMenuSelection = (
  items: ReadonlyArray<WindowsMenuItem>,
  id: string,
):
  | { readonly items: ReadonlyArray<WindowsMenuItem>; readonly selection: Menu.Selection }
  | undefined => {
  for (let i = 0; i < items.length; i++) {
    const entry = items[i];
    if (entry === undefined) {
      continue;
    }
    if (entry.kind === "command" && entry.id === id) {
      return { items, selection: { kind: "command", id } };
    }
    if (entry.kind === "checkbox" && entry.id === id) {
      const checked = !entry.checked;
      const next = items.slice();
      next[i] = { ...entry, checked };
      return { items: next, selection: { kind: "checkbox", id, checked } };
    }
    if (entry.kind === "radio" && entry.id === id) {
      let groupStart = i;
      while (groupStart > 0 && items[groupStart - 1]?.kind === "radio") {
        groupStart--;
      }
      let groupEnd = i;
      while (groupEnd + 1 < items.length && items[groupEnd + 1]?.kind === "radio") {
        groupEnd++;
      }
      const next = items.slice();
      for (let j = groupStart; j <= groupEnd; j++) {
        const radio = items[j];
        if (radio?.kind === "radio") {
          next[j] = { ...radio, checked: j === i };
        }
      }
      return { items: next, selection: { kind: "radio", id } };
    }
    if (entry.kind === "submenu") {
      const nested = updateWindowsMenuSelection(entry.items, id);
      if (nested !== undefined) {
        const next = items.slice();
        next[i] = { ...entry, items: nested.items };
        return { items: next, selection: nested.selection };
      }
    }
  }
  return undefined;
};

/** Encodes a JS string as a NUL-terminated UTF-16LE array, optionally clamping code units. */
export const encodeUtf16Z = (text: string, maxUnits?: number): Uint16Array => {
  const length = maxUnits === undefined ? text.length : Math.min(text.length, maxUnits);
  const out = new Uint16Array(length + 1);
  for (let i = 0; i < length; i++) {
    out[i] = text.charCodeAt(i);
  }
  return out;
};

interface BunFfiPostMessage {
  readonly dlopen: (
    path: string,
    symbols: {
      readonly PostMessageW: {
        readonly args: readonly ["u64", "u32", "u64", "i64"];
        readonly returns: "bool";
      };
    },
  ) => {
    readonly symbols: {
      readonly PostMessageW: (hwnd: bigint, msg: number, wParam: bigint, lParam: bigint) => boolean;
    };
  };
}

const isBunFfiPostMessage = (value: unknown): value is BunFfiPostMessage =>
  typeof value === "object" &&
  value !== null &&
  "dlopen" in value &&
  typeof value.dlopen === "function";

const loadBunFfi = (): BunFfiPostMessage | undefined => {
  const bunGlobal: unknown = Object.getOwnPropertyDescriptor(globalThis, "Bun")?.value;
  if (bunGlobal === undefined) {
    return undefined;
  }
  if (typeof process.getBuiltinModule !== "function") {
    return undefined;
  }
  const mod: unknown = process.getBuiltinModule("bun:ffi");
  return isBunFfiPostMessage(mod) ? mod : undefined;
};

/**
 * Identifies the real Electrobun SDK `Tray` class (as opposed to test fakes or minimal stubs).
 * Used to activate the native Windows Win32 tray backend only against real Electrobun on Win32.
 */
export const isRealElectrobunTray = (ctor: unknown): boolean => {
  if (typeof ctor !== "function") {
    return false;
  }
  const proto: unknown = Object.getOwnPropertyDescriptor(ctor, "prototype")?.value;
  const getById: unknown = Object.getOwnPropertyDescriptor(ctor, "getById")?.value;
  const removeById: unknown = Object.getOwnPropertyDescriptor(ctor, "removeById")?.value;
  return (
    typeof proto === "object" &&
    proto !== null &&
    "resolveImagePath" in proto &&
    typeof proto.resolveImagePath === "function" &&
    typeof getById === "function" &&
    typeof removeById === "function"
  );
};

export const canUseWindowsNativeTray = (trayCtor: unknown): boolean =>
  process.platform === "win32" &&
  typeof Worker === "function" &&
  typeof SharedArrayBuffer === "function" &&
  loadBunFfi() !== undefined &&
  isRealElectrobunTray(trayCtor);

const SAB_SIZE = 512 * 1024;
const HEADER_BYTES = 32;
const WM_APP_CMD = 0x80_01;
const WM_APP_CANCEL = 0x80_02;

const WINDOWS_MENU_HELPERS_SOURCE = `
const u16 = (text, maxUnits) => {
  const len = maxUnits === undefined ? text.length : Math.min(text.length, maxUnits);
  const out = new Uint16Array(len + 1);
  for (let i = 0; i < len; i++) out[i] = text.charCodeAt(i);
  return out;
};

const initUxTheme = (kernel32) => {
  try {
    const uxName = u16("uxtheme.dll");
    const hUx = kernel32.symbols.LoadLibraryW(ptr(uxName));
    if (!hUx) return () => {};
    const pMode = kernel32.symbols.GetProcAddress(hUx, 135n);
    const pFlush = kernel32.symbols.GetProcAddress(hUx, 136n);
    const setMode = pMode ? new CFunction({ ptr: pMode, args: [FFIType.i32], returns: FFIType.i32 }) : null;
    const flush = pFlush ? new CFunction({ ptr: pFlush, args: [], returns: FFIType.void }) : null;
    return () => {
      try {
        if (setMode) setMode(1); // PreferredAppMode.AllowDark
        if (flush) flush();
      } catch {}
    };
  } catch {
    return () => {};
  }
};

const buildWin32Menu = (user32, items) => {
  const cmdToId = new Map();
  let nextCmd = 1;

  const buildLevel = (entries) => {
    const hMenu = user32.symbols.CreatePopupMenu();
    if (!hMenu) return 0n;
    const hasCheck = entries.some((entry) => entry.kind === "checkbox" || entry.kind === "radio");
    if (!hasCheck) {
      // Omit the 28px empty check column when no item on this menu level is checkable.
      // Never set MNS_NOTIFYBYPOS so TrackPopupMenu(TPM_RETURNCMD) returns exact command IDs.
      const mi = new ArrayBuffer(40);
      const dv = new DataView(mi);
      dv.setUint32(0, 40, true);
      dv.setUint32(4, 0x00000010, true); // MIM_STYLE
      dv.setUint32(8, 0x80000000 >>> 0, true); // MNS_NOCHECK
      user32.symbols.SetMenuInfo(hMenu, ptr(mi));
    }
    for (const entry of entries) {
      if (entry.kind === "separator") {
        user32.symbols.AppendMenuW(hMenu, 0x00000800, 0n, null); // MF_SEPARATOR
        continue;
      }
      if (entry.kind === "submenu") {
        const sub = buildLevel(entry.items);
        if (!sub) continue;
        const flags = 0x00000010 | (entry.enabled ? 0 : 0x00000001); // MF_POPUP | MF_GRAYED
        const labelBuf = u16(entry.label);
        user32.symbols.AppendMenuW(hMenu, flags, BigInt(sub), ptr(labelBuf));
        continue;
      }
      const cmdId = nextCmd++;
      cmdToId.set(cmdId, entry.id);
      let flags = 0x00000000; // MF_STRING
      if (!entry.enabled) flags |= 0x00000001; // MF_GRAYED
      if ((entry.kind === "checkbox" || entry.kind === "radio") && entry.checked) {
        flags |= 0x00000008; // MF_CHECKED
      }
      const labelBuf = u16(entry.label);
      user32.symbols.AppendMenuW(hMenu, flags, BigInt(cmdId), ptr(labelBuf));
      if (entry.kind === "radio" && entry.checked) {
        user32.symbols.CheckMenuRadioItem(hMenu, cmdId, cmdId, cmdId, 0);
      }
    }
    return BigInt(hMenu);
  };

  return { hMenu: buildLevel(items), cmdToId };
};
`;

const WINDOWS_TRAY_WORKER_SOURCE = `
import { dlopen, JSCallback, CFunction, FFIType, ptr } from "bun:ffi";

${WINDOWS_MENU_HELPERS_SOURCE}

const WM_NULL = 0x0000;
const WM_DESTROY = 0x0002;
const WM_SETTINGCHANGE = 0x001a;
const WM_CONTEXTMENU = 0x007b;
const WM_LBUTTONUP = 0x0202;
const WM_LBUTTONDBLCLK = 0x0203;
const WM_RBUTTONUP = 0x0205;
const WM_TRAY = 0x0464; // WM_USER + 100
const WM_APP_CMD = ${WM_APP_CMD};
const NIF_MESSAGE = 0x00000001;
const NIF_ICON = 0x00000002;
const NIF_TIP = 0x00000004;
const NIM_ADD = 0;
const NIM_MODIFY = 1;
const NIM_DELETE = 2;
const IMAGE_ICON = 1;
const LR_LOADFROMFILE = 0x0010;
const TPM_RIGHTBUTTON = 0x0002;
const TPM_NONOTIFY = 0x0080;
const TPM_RETURNCMD = 0x0100;
const SM_CXSMICON = 49;
const SM_CYSMICON = 50;
const IDI_APPLICATION = 32512n;
const HEADER_BYTES = ${HEADER_BYTES};

const encoder = new TextEncoder();
const decoder = new TextDecoder();

const kernel32 = dlopen("kernel32.dll", {
  GetModuleHandleW: { args: [FFIType.ptr], returns: FFIType.ptr },
  LoadLibraryW: { args: [FFIType.ptr], returns: FFIType.ptr },
  GetProcAddress: { args: [FFIType.ptr, FFIType.u64], returns: FFIType.ptr },
});

const user32 = dlopen("user32.dll", {
  RegisterClassW: { args: [FFIType.ptr], returns: FFIType.u16 },
  UnregisterClassW: { args: [FFIType.ptr, FFIType.ptr], returns: FFIType.bool },
  CreateWindowExW: {
    args: [
      FFIType.u32, FFIType.ptr, FFIType.ptr, FFIType.u32,
      FFIType.i32, FFIType.i32, FFIType.i32, FFIType.i32,
      FFIType.ptr, FFIType.ptr, FFIType.ptr, FFIType.ptr,
    ],
    returns: FFIType.ptr,
  },
  DestroyWindow: { args: [FFIType.ptr], returns: FFIType.bool },
  DefWindowProcW: { args: [FFIType.ptr, FFIType.u32, FFIType.u64, FFIType.i64], returns: FFIType.i64 },
  GetMessageW: { args: [FFIType.ptr, FFIType.ptr, FFIType.u32, FFIType.u32], returns: FFIType.i32 },
  TranslateMessage: { args: [FFIType.ptr], returns: FFIType.bool },
  DispatchMessageW: { args: [FFIType.ptr], returns: FFIType.i64 },
  PostMessageW: { args: [FFIType.u64, FFIType.u32, FFIType.u64, FFIType.i64], returns: FFIType.bool },
  PostQuitMessage: { args: [FFIType.i32], returns: FFIType.void },
  RegisterWindowMessageW: { args: [FFIType.ptr], returns: FFIType.u32 },
  SetForegroundWindow: { args: [FFIType.u64], returns: FFIType.bool },
  GetCursorPos: { args: [FFIType.ptr], returns: FFIType.bool },
  EndMenu: { args: [], returns: FFIType.bool },
  CreatePopupMenu: { args: [], returns: FFIType.u64 },
  DestroyMenu: { args: [FFIType.u64], returns: FFIType.bool },
  AppendMenuW: { args: [FFIType.u64, FFIType.u32, FFIType.u64, FFIType.ptr], returns: FFIType.bool },
  CheckMenuRadioItem: { args: [FFIType.u64, FFIType.u32, FFIType.u32, FFIType.u32, FFIType.u32], returns: FFIType.bool },
  SetMenuInfo: { args: [FFIType.u64, FFIType.ptr], returns: FFIType.bool },
  TrackPopupMenu: {
    args: [FFIType.u64, FFIType.u32, FFIType.i32, FFIType.i32, FFIType.i32, FFIType.u64, FFIType.ptr],
    returns: FFIType.u32,
  },
  LoadImageW: { args: [FFIType.ptr, FFIType.ptr, FFIType.u32, FFIType.i32, FFIType.i32, FFIType.u32], returns: FFIType.u64 },
  LoadIconW: { args: [FFIType.ptr, FFIType.u64], returns: FFIType.u64 },
  DestroyIcon: { args: [FFIType.u64], returns: FFIType.bool },
  GetSystemMetrics: { args: [FFIType.i32], returns: FFIType.i32 },
});

const shell32 = dlopen("shell32.dll", {
  Shell_NotifyIconW: { args: [FFIType.u32, FFIType.ptr], returns: FFIType.bool },
  Shell_NotifyIconGetRect: { args: [FFIType.ptr, FFIType.ptr], returns: FFIType.i32 },
});

const user32Name = u16("user32.dll");
const hUser32 = kernel32.symbols.LoadLibraryW(ptr(user32Name));
const cstr = (s) => new Uint8Array([...Array.from(s, (c) => c.charCodeAt(0)), 0]);
const dpiName = cstr("GetDpiForSystem");
const metricsDpiName = cstr("GetSystemMetricsForDpi");
const dpiProc = hUser32 ? kernel32.symbols.GetProcAddress(hUser32, BigInt(ptr(dpiName))) : null;
const metricsDpiProc = hUser32 ? kernel32.symbols.GetProcAddress(hUser32, BigInt(ptr(metricsDpiName))) : null;
const getDpiForSystem = dpiProc ? new CFunction({ ptr: dpiProc, args: [], returns: FFIType.u32 }) : null;
const getSystemMetricsForDpi = metricsDpiProc
  ? new CFunction({ ptr: metricsDpiProc, args: [FFIType.i32, FFIType.u32], returns: FFIType.i32 })
  : null;

const getSmallIconSize = () => {
  try {
    if (getDpiForSystem && getSystemMetricsForDpi) {
      const dpi = getDpiForSystem();
      if (dpi > 0) {
        const cx = getSystemMetricsForDpi(SM_CXSMICON, dpi);
        const cy = getSystemMetricsForDpi(SM_CYSMICON, dpi);
        if (cx > 0 && cy > 0) return { cx, cy };
      }
    }
  } catch {}
  return {
    cx: Math.max(16, user32.symbols.GetSystemMetrics(SM_CXSMICON)),
    cy: Math.max(16, user32.symbols.GetSystemMetrics(SM_CYSMICON)),
  };
};

const applyMenuTheme = initUxTheme(kernel32);

self.onmessage = (startupEvent) => {
  const { sab, className, title, imagePath, menu } = startupEvent.data;
  const ctrl = new Int32Array(sab, 0, 8);
  const payload = new Uint8Array(sab, HEADER_BYTES);

  const writePayload = (obj) => {
    const encoded = encoder.encode(JSON.stringify(obj));
    const len = Math.min(encoded.byteLength, payload.byteLength);
    payload.set(encoded.subarray(0, len), 0);
    return len;
  };

  const failStartup = (message) => {
    ctrl[2] = writePayload({ error: message });
    Atomics.store(ctrl, 3, -1);
    Atomics.notify(ctrl, 3);
  };

  const loadIcon = (filePath) => {
    if (!filePath) {
      return { handle: user32.symbols.LoadIconW(null, IDI_APPLICATION), owned: false };
    }
    const { cx, cy } = getSmallIconSize();
    const pathBuf = u16(filePath);
    const handle = user32.symbols.LoadImageW(null, ptr(pathBuf), IMAGE_ICON, cx, cy, LR_LOADFROMFILE);
    return { handle, owned: Boolean(handle) };
  };

  const setTooltipInNid = (nidView, text) => {
    const limit = Math.min(text.length, 127);
    for (let i = 0; i < 128; i++) {
      nidView.setUint16(40 + i * 2, i < limit ? text.charCodeAt(i) : 0, true);
    }
  };

  applyMenuTheme();
  const hInst = kernel32.symbols.GetModuleHandleW(null);
  const clsNameBuf = u16(className);
  const wndTitleBuf = u16("SewedTray");
  const taskbarCreatedBuf = u16("TaskbarCreated");
  const taskbarCreatedMsg = user32.symbols.RegisterWindowMessageW(ptr(taskbarCreatedBuf));

  let hwnd = 0n;
  let visible = false;
  let menuOpen = false;
  let removing = false;
  let hIcon = 0n;
  let iconOwned = false;
  let hMenu = 0n;
  let cmdToId = new Map();
  let pendingMenu = null;

  const nidBuf = new ArrayBuffer(976);
  const nidView = new DataView(nidBuf);
  const ptBuf = new Int32Array(2);

  const destroyCurrentMenu = () => {
    if (hMenu) {
      user32.symbols.DestroyMenu(hMenu);
      hMenu = 0n;
    }
    cmdToId = new Map();
  };

  const rebuildMenu = (items) => {
    destroyCurrentMenu();
    if (!items || items.length === 0) return;
    const built = buildWin32Menu(user32, items);
    hMenu = built.hMenu;
    cmdToId = built.cmdToId;
  };

  const cleanupAndQuit = () => {
    if (visible) {
      shell32.symbols.Shell_NotifyIconW(NIM_DELETE, ptr(nidBuf));
      visible = false;
    }
    destroyCurrentMenu();
    if (hIcon && iconOwned) {
      user32.symbols.DestroyIcon(hIcon);
    }
    hIcon = 0n;
    iconOwned = false;
    if (hwnd) {
      user32.symbols.DestroyWindow(Number(hwnd));
      hwnd = 0n;
    }
    user32.symbols.PostQuitMessage(0);
  };

  const handleCommand = () => {
    const reqLen = ctrl[1];
    const cmd = JSON.parse(decoder.decode(payload.slice(0, reqLen)));
    let res = { ok: true };
    try {
      switch (cmd.op) {
        case "setTooltip": {
          setTooltipInNid(nidView, cmd.tooltip);
          if (visible) shell32.symbols.Shell_NotifyIconW(NIM_MODIFY, ptr(nidBuf));
          break;
        }
        case "setImage": {
          const nextIcon = loadIcon(cmd.imagePath);
          if (!nextIcon.handle) {
            res = { error: "Could not load tray icon image" };
            break;
          }
          const prevIcon = hIcon;
          const prevOwned = iconOwned;
          hIcon = nextIcon.handle;
          iconOwned = nextIcon.owned;
          nidView.setBigUint64(32, hIcon, true);
          if (visible) shell32.symbols.Shell_NotifyIconW(NIM_MODIFY, ptr(nidBuf));
          if (prevIcon && prevOwned) user32.symbols.DestroyIcon(prevIcon);
          break;
        }
        case "setMenu": {
          if (menuOpen) {
            pendingMenu = cmd.items ?? [];
          } else {
            rebuildMenu(cmd.items);
          }
          break;
        }
        case "setVisible": {
          const nextVisible = Boolean(cmd.visible);
          if (nextVisible !== visible) {
            if (nextVisible) {
              visible = shell32.symbols.Shell_NotifyIconW(NIM_ADD, ptr(nidBuf));
            } else {
              shell32.symbols.Shell_NotifyIconW(NIM_DELETE, ptr(nidBuf));
              visible = false;
            }
          }
          break;
        }
        case "getBounds": {
          const ident = new ArrayBuffer(40);
          const idv = new DataView(ident);
          idv.setUint32(0, 40, true);
          idv.setBigUint64(8, hwnd, true);
          idv.setUint32(16, 1, true);
          const rc = new Int32Array(4);
          const hr = shell32.symbols.Shell_NotifyIconGetRect(ptr(ident), ptr(rc));
          res = hr >= 0
            ? { bounds: { x: rc[0], y: rc[1], width: Math.max(0, rc[2] - rc[0]), height: Math.max(0, rc[3] - rc[1]) } }
            : { bounds: { x: 0, y: 0, width: 0, height: 0 } };
          break;
        }
        case "remove": {
          removing = true;
          if (visible) {
            shell32.symbols.Shell_NotifyIconW(NIM_DELETE, ptr(nidBuf));
            visible = false;
          }
          if (menuOpen) {
            user32.symbols.EndMenu();
          } else {
            cleanupAndQuit();
          }
          break;
        }
      }
    } catch (cause) {
      res = { error: String(cause) };
    }
    ctrl[2] = writePayload(res);
    Atomics.store(ctrl, 0, 2);
    Atomics.notify(ctrl, 0);
  };

  const wndProc = new JSCallback(
    (h, msg, wParam, lParam) => {
      if (msg === WM_APP_CMD) {
        handleCommand();
        return 0n;
      }
      if (msg === WM_SETTINGCHANGE) {
        applyMenuTheme();
        return 0n;
      }
      if (taskbarCreatedMsg !== 0 && msg === taskbarCreatedMsg) {
        if (visible && !removing) shell32.symbols.Shell_NotifyIconW(NIM_ADD, ptr(nidBuf));
        return 0n;
      }
      if (msg === WM_TRAY && !removing) {
        const eventCode = Number(BigInt(lParam) & 0xffffn);
        if (eventCode === WM_LBUTTONUP) {
          self.postMessage({ kind: "click" });
          return 0n;
        }
        if (eventCode === WM_LBUTTONDBLCLK) {
          self.postMessage({ kind: "double-click" });
          return 0n;
        }
        if (eventCode === WM_RBUTTONUP || eventCode === WM_CONTEXTMENU) {
          if (menuOpen) return 0n;
          if (!hMenu) {
            self.postMessage({ kind: "right-click" });
            return 0n;
          }
          menuOpen = true;
          applyMenuTheme();
          user32.symbols.GetCursorPos(ptr(ptBuf));
          user32.symbols.SetForegroundWindow(hwnd);
          const selectedCmd = user32.symbols.TrackPopupMenu(
            hMenu,
            TPM_RETURNCMD | TPM_NONOTIFY | TPM_RIGHTBUTTON,
            ptBuf[0],
            ptBuf[1],
            0,
            hwnd,
            null,
          );
          user32.symbols.PostMessageW(hwnd, WM_NULL, 0n, 0n);
          menuOpen = false;
          if (removing) {
            cleanupAndQuit();
            return 0n;
          }
          const selectedId = selectedCmd > 0 ? cmdToId.get(selectedCmd) : undefined;
          if (pendingMenu !== null) {
            const nextMenu = pendingMenu;
            pendingMenu = null;
            rebuildMenu(nextMenu);
          }
          if (selectedId !== undefined) {
            self.postMessage({ kind: "menu-selection", id: selectedId });
          }
          return 0n;
        }
        return 0n;
      }
      if (msg === WM_DESTROY) {
        user32.symbols.PostQuitMessage(0);
        return 0n;
      }
      return user32.symbols.DefWindowProcW(h, msg, wParam, lParam);
    },
    { args: [FFIType.ptr, FFIType.u32, FFIType.u64, FFIType.i64], returns: FFIType.i64 },
  );

  const wcBuf = new ArrayBuffer(72);
  const wcView = new DataView(wcBuf);
  wcView.setBigUint64(8, BigInt(wndProc.ptr), true);
  wcView.setBigUint64(24, BigInt(hInst), true);
  wcView.setBigUint64(64, BigInt(ptr(clsNameBuf)), true);
  if (user32.symbols.RegisterClassW(ptr(wcBuf)) === 0) {
    wndProc.close();
    failStartup("RegisterClassW failed for Windows tray");
    return;
  }

  const createdHwnd = user32.symbols.CreateWindowExW(
    0x00000080, // WS_EX_TOOLWINDOW
    ptr(clsNameBuf),
    ptr(wndTitleBuf),
    0x80000000 >>> 0, // WS_POPUP
    0, 0, 0, 0,
    null, null, hInst, null,
  );
  if (!createdHwnd) {
    user32.symbols.UnregisterClassW(ptr(clsNameBuf), hInst);
    wndProc.close();
    failStartup("CreateWindowExW failed for Windows tray");
    return;
  }
  hwnd = BigInt(createdHwnd);

  const loadedIcon = loadIcon(imagePath);
  if (!loadedIcon.handle) {
    user32.symbols.DestroyWindow(createdHwnd);
    user32.symbols.UnregisterClassW(ptr(clsNameBuf), hInst);
    wndProc.close();
    failStartup("LoadImageW failed for Windows tray icon");
    return;
  }
  hIcon = loadedIcon.handle;
  iconOwned = loadedIcon.owned;

  nidView.setUint32(0, 976, true);
  nidView.setBigUint64(8, hwnd, true);
  nidView.setUint32(16, 1, true);
  nidView.setUint32(20, NIF_MESSAGE | NIF_ICON | NIF_TIP, true);
  nidView.setUint32(24, WM_TRAY, true);
  nidView.setBigUint64(32, hIcon, true);
  setTooltipInNid(nidView, title || "");

  if (!shell32.symbols.Shell_NotifyIconW(NIM_ADD, ptr(nidBuf))) {
    if (iconOwned) user32.symbols.DestroyIcon(hIcon);
    user32.symbols.DestroyWindow(createdHwnd);
    user32.symbols.UnregisterClassW(ptr(clsNameBuf), hInst);
    wndProc.close();
    failStartup("Shell_NotifyIconW(NIM_ADD) failed");
    return;
  }
  visible = true;
  if (menu && menu.length > 0) rebuildMenu(menu);

  ctrl[4] = Number(hwnd & 0xffffffffn) | 0;
  ctrl[5] = Number((hwnd >> 32n) & 0xffffffffn) | 0;
  Atomics.store(ctrl, 3, 1);
  Atomics.notify(ctrl, 3);

  const msgBuf = new ArrayBuffer(48);
  while (user32.symbols.GetMessageW(ptr(msgBuf), null, 0, 0) > 0) {
    user32.symbols.TranslateMessage(ptr(msgBuf));
    user32.symbols.DispatchMessageW(ptr(msgBuf));
  }

  user32.symbols.UnregisterClassW(ptr(clsNameBuf), hInst);
  wndProc.close();
};
`;

const WINDOWS_CONTEXT_MENU_WORKER_SOURCE = `
import { dlopen, JSCallback, CFunction, FFIType, ptr } from "bun:ffi";

${WINDOWS_MENU_HELPERS_SOURCE}

const WM_NULL = 0x0000;
const WM_APP_CANCEL = ${WM_APP_CANCEL};
const TPM_RIGHTBUTTON = 0x0002;
const TPM_NONOTIFY = 0x0080;
const TPM_RETURNCMD = 0x0100;

const kernel32 = dlopen("kernel32.dll", {
  GetModuleHandleW: { args: [FFIType.ptr], returns: FFIType.ptr },
  LoadLibraryW: { args: [FFIType.ptr], returns: FFIType.ptr },
  GetProcAddress: { args: [FFIType.ptr, FFIType.u64], returns: FFIType.ptr },
});

const user32 = dlopen("user32.dll", {
  RegisterClassW: { args: [FFIType.ptr], returns: FFIType.u16 },
  UnregisterClassW: { args: [FFIType.ptr, FFIType.ptr], returns: FFIType.bool },
  CreateWindowExW: {
    args: [
      FFIType.u32, FFIType.ptr, FFIType.ptr, FFIType.u32,
      FFIType.i32, FFIType.i32, FFIType.i32, FFIType.i32,
      FFIType.ptr, FFIType.ptr, FFIType.ptr, FFIType.ptr,
    ],
    returns: FFIType.ptr,
  },
  DestroyWindow: { args: [FFIType.ptr], returns: FFIType.bool },
  DefWindowProcW: { args: [FFIType.ptr, FFIType.u32, FFIType.u64, FFIType.i64], returns: FFIType.i64 },
  PostMessageW: { args: [FFIType.u64, FFIType.u32, FFIType.u64, FFIType.i64], returns: FFIType.bool },
  SetForegroundWindow: { args: [FFIType.u64], returns: FFIType.bool },
  GetCursorPos: { args: [FFIType.ptr], returns: FFIType.bool },
  EndMenu: { args: [], returns: FFIType.bool },
  CreatePopupMenu: { args: [], returns: FFIType.u64 },
  DestroyMenu: { args: [FFIType.u64], returns: FFIType.bool },
  AppendMenuW: { args: [FFIType.u64, FFIType.u32, FFIType.u64, FFIType.ptr], returns: FFIType.bool },
  CheckMenuRadioItem: { args: [FFIType.u64, FFIType.u32, FFIType.u32, FFIType.u32, FFIType.u32], returns: FFIType.bool },
  SetMenuInfo: { args: [FFIType.u64, FFIType.ptr], returns: FFIType.bool },
  TrackPopupMenu: {
    args: [FFIType.u64, FFIType.u32, FFIType.i32, FFIType.i32, FFIType.i32, FFIType.u64, FFIType.ptr],
    returns: FFIType.u32,
  },
});

const applyMenuTheme = initUxTheme(kernel32);

self.onmessage = (event) => {
  const { className, items } = event.data;
  applyMenuTheme();
  const hInst = kernel32.symbols.GetModuleHandleW(null);
  const clsNameBuf = u16(className);
  const titleBuf = u16("SewedContextMenu");
  const wndProc = new JSCallback(
    (h, msg, wParam, lParam) => {
      if (msg === WM_APP_CANCEL) {
        user32.symbols.EndMenu();
        return 0n;
      }
      return user32.symbols.DefWindowProcW(h, msg, wParam, lParam);
    },
    { args: [FFIType.ptr, FFIType.u32, FFIType.u64, FFIType.i64], returns: FFIType.i64 },
  );

  const wcBuf = new ArrayBuffer(72);
  const wcView = new DataView(wcBuf);
  wcView.setBigUint64(8, BigInt(wndProc.ptr), true);
  wcView.setBigUint64(24, BigInt(hInst), true);
  wcView.setBigUint64(64, BigInt(ptr(clsNameBuf)), true);
  if (user32.symbols.RegisterClassW(ptr(wcBuf)) === 0) {
    wndProc.close();
    self.postMessage({ kind: "error", message: "RegisterClassW failed for Windows context menu" });
    return;
  }

  const createdHwnd = user32.symbols.CreateWindowExW(
    0x00000080,
    ptr(clsNameBuf),
    ptr(titleBuf),
    0x80000000 >>> 0,
    0, 0, 0, 0,
    null, null, hInst, null,
  );
  if (!createdHwnd) {
    user32.symbols.UnregisterClassW(ptr(clsNameBuf), hInst);
    wndProc.close();
    self.postMessage({ kind: "error", message: "CreateWindowExW failed for Windows context menu" });
    return;
  }

  const hwnd = BigInt(createdHwnd);
  self.postMessage({ kind: "hwnd", hwnd: String(hwnd) });

  const { hMenu, cmdToId } = buildWin32Menu(user32, items);
  if (!hMenu) {
    user32.symbols.DestroyWindow(createdHwnd);
    user32.symbols.UnregisterClassW(ptr(clsNameBuf), hInst);
    wndProc.close();
    self.postMessage({ kind: "error", message: "CreatePopupMenu failed for Windows context menu" });
    return;
  }

  const pt = new Int32Array(2);
  user32.symbols.GetCursorPos(ptr(pt));
  user32.symbols.SetForegroundWindow(hwnd);
  const selectedCmd = user32.symbols.TrackPopupMenu(
    hMenu,
    TPM_RETURNCMD | TPM_NONOTIFY | TPM_RIGHTBUTTON,
    pt[0],
    pt[1],
    0,
    hwnd,
    null,
  );
  user32.symbols.PostMessageW(hwnd, WM_NULL, 0n, 0n);

  const selectedId = selectedCmd > 0 ? cmdToId.get(selectedCmd) : undefined;
  user32.symbols.DestroyMenu(hMenu);
  user32.symbols.DestroyWindow(createdHwnd);
  user32.symbols.UnregisterClassW(ptr(clsNameBuf), hInst);
  wndProc.close();
  self.postMessage(
    selectedId !== undefined ? { kind: "selected", id: selectedId } : { kind: "dismissed" },
  );
};
`;

type WindowsTrayWorkerEvent =
  | { readonly kind: "click" }
  | { readonly kind: "double-click" }
  | { readonly kind: "right-click" }
  | { readonly kind: "menu-selection"; readonly id: string };

export interface WindowsTrayBounds {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export interface WindowsNativeTray {
  readonly setTooltip: (tooltip: string) => void;
  readonly setImage: (imagePath: string) => void;
  readonly setMenu: (items: ReadonlyArray<WindowsMenuItem> | null) => void;
  readonly setVisible: (visible: boolean) => void;
  readonly getBounds: () => WindowsTrayBounds;
  readonly remove: () => void;
}

const getPostMessage = (): ((
  hwnd: bigint,
  msg: number,
  wParam: bigint,
  lParam: bigint,
) => boolean) => {
  const ffi = loadBunFfi();
  if (ffi === undefined) {
    throw new SewedError({ code: "Native", message: "Bun FFI is unavailable for Windows tray" });
  }
  return ffi.dlopen("user32.dll", {
    PostMessageW: { args: ["u64", "u32", "u64", "i64"], returns: "bool" },
  }).symbols.PostMessageW;
};

let cachedPostMessage:
  | ((hwnd: bigint, msg: number, wParam: bigint, lParam: bigint) => boolean)
  | undefined;

const postWindowMessage = (hwnd: bigint, msg: number, wParam = 0n, lParam = 0n): boolean => {
  cachedPostMessage ??= getPostMessage();
  return cachedPostMessage(hwnd, msg, wParam, lParam);
};

export const createWindowsNativeTray = (options: {
  readonly title: string;
  readonly imagePath: string;
  readonly menu: ReadonlyArray<WindowsMenuItem> | null;
  readonly onEvent: (event: WindowsTrayWorkerEvent) => void;
}): WindowsNativeTray => {
  const sab = new SharedArrayBuffer(SAB_SIZE);
  const ctrl = new Int32Array(sab, 0, 8);
  const payload = new Uint8Array(sab, HEADER_BYTES);
  const encoder = new TextEncoder();
  const decoder = new TextDecoder();

  const blobUrl = URL.createObjectURL(
    new Blob([WINDOWS_TRAY_WORKER_SOURCE], { type: "application/javascript" }),
  );
  const worker = new Worker(blobUrl);
  let closed = false;

  const cleanupWorker = () => {
    if (closed) {
      return;
    }
    closed = true;
    try {
      worker.terminate();
    } catch {
      // Ignore termination failures during teardown.
    }
    URL.revokeObjectURL(blobUrl);
  };

  worker.onmessage = (event: MessageEvent<WindowsTrayWorkerEvent>) => {
    if (!closed) {
      options.onEvent(event.data);
    }
  };
  worker.onerror = () => {
    if (Atomics.load(ctrl, 3) === 0) {
      Atomics.store(ctrl, 3, -1);
      Atomics.notify(ctrl, 3);
    }
    if (Atomics.load(ctrl, 0) === 1) {
      Atomics.store(ctrl, 0, 2);
      Atomics.notify(ctrl, 0);
    }
  };

  worker.postMessage({
    sab,
    className: `SewedTray_${randomUUID().replaceAll("-", "")}`,
    title: options.title,
    imagePath: options.imagePath,
    menu: options.menu,
  });

  Atomics.wait(ctrl, 3, 0, 5000);
  if (Atomics.load(ctrl, 3) !== 1) {
    const errLen = ctrl[2] ?? 0;
    let detail = "Could not create Windows tray";
    if (errLen > 0 && errLen <= payload.byteLength) {
      try {
        const parsed: unknown = JSON.parse(decoder.decode(payload.slice(0, errLen)));
        if (
          typeof parsed === "object" &&
          parsed !== null &&
          "error" in parsed &&
          typeof parsed.error === "string"
        ) {
          detail = parsed.error;
        }
      } catch {
        // Keep fallback error message.
      }
    }
    cleanupWorker();
    throw new SewedError({ code: "Native", message: detail });
  }

  const hwnd = BigInt((ctrl[4] ?? 0) >>> 0) | (BigInt((ctrl[5] ?? 0) >>> 0) << 32n);

  type TrayCommand =
    | { readonly op: "setTooltip"; readonly tooltip: string }
    | { readonly op: "setImage"; readonly imagePath: string }
    | { readonly op: "setMenu"; readonly items: ReadonlyArray<WindowsMenuItem> }
    | { readonly op: "setVisible"; readonly visible: boolean }
    | { readonly op: "getBounds" }
    | { readonly op: "remove" };

  const sendCommand = (command: TrayCommand, timeoutMs = 2000): { readonly bounds?: unknown } => {
    if (closed) {
      throw new SewedError({ code: "Closed", message: "Tray is closed" });
    }
    const encoded = encoder.encode(JSON.stringify(command));
    if (encoded.byteLength > payload.byteLength) {
      throw new SewedError({ code: "Limit", message: "Tray command exceeds IPC buffer size" });
    }
    payload.set(encoded, 0);
    ctrl[1] = encoded.byteLength;
    ctrl[2] = 0;
    Atomics.store(ctrl, 0, 1);
    if (!postWindowMessage(hwnd, WM_APP_CMD)) {
      Atomics.store(ctrl, 0, 0);
      throw new SewedError({ code: "Native", message: "Could not deliver Windows tray command" });
    }
    const status = Atomics.wait(ctrl, 0, 1, timeoutMs);
    const resLen = ctrl[2] ?? 0;
    Atomics.store(ctrl, 0, 0);
    if (status === "timed-out" || resLen === 0 || resLen > payload.byteLength) {
      throw new SewedError({ code: "Native", message: "Windows tray command timed out" });
    }
    const parsed: unknown = JSON.parse(decoder.decode(payload.slice(0, resLen)));
    if (typeof parsed !== "object" || parsed === null) {
      throw new SewedError({ code: "Native", message: "Invalid Windows tray command response" });
    }
    if ("error" in parsed && typeof parsed.error === "string") {
      throw new SewedError({ code: "Native", message: parsed.error });
    }
    return "bounds" in parsed ? { bounds: parsed.bounds } : {};
  };

  return {
    setTooltip: (tooltip) => {
      sendCommand({ op: "setTooltip", tooltip });
    },
    setImage: (imagePath) => {
      sendCommand({ op: "setImage", imagePath });
    },
    setMenu: (items) => {
      sendCommand({ op: "setMenu", items: items ?? [] });
    },
    setVisible: (visible) => {
      sendCommand({ op: "setVisible", visible });
    },
    getBounds: () => {
      const { bounds } = sendCommand({ op: "getBounds" });
      if (
        typeof bounds === "object" &&
        bounds !== null &&
        "x" in bounds &&
        "y" in bounds &&
        "width" in bounds &&
        "height" in bounds &&
        typeof bounds.x === "number" &&
        typeof bounds.y === "number" &&
        typeof bounds.width === "number" &&
        typeof bounds.height === "number"
      ) {
        return { x: bounds.x, y: bounds.y, width: bounds.width, height: bounds.height };
      }
      throw new SewedError({ code: "Native", message: "Invalid Windows tray bounds response" });
    },
    remove: () => {
      if (closed) {
        return;
      }
      try {
        sendCommand({ op: "remove" }, 1000);
      } catch {
        // Teardown must not throw if the native window already exited.
      } finally {
        cleanupWorker();
      }
    },
  };
};

type WindowsContextMenuMessage =
  | { readonly kind: "hwnd"; readonly hwnd: string }
  | { readonly kind: "selected"; readonly id: string }
  | { readonly kind: "dismissed" }
  | { readonly kind: "error"; readonly message: string };

export const showWindowsNativeContextMenu = (
  items: ReadonlyArray<WindowsMenuItem>,
  onResult: (
    result: { readonly kind: "selected"; readonly id: string } | { readonly kind: "dismissed" },
  ) => void,
  onError: (error: SewedError) => void,
): (() => void) => {
  const blobUrl = URL.createObjectURL(
    new Blob([WINDOWS_CONTEXT_MENU_WORKER_SOURCE], { type: "application/javascript" }),
  );
  const worker = new Worker(blobUrl);
  let settled = false;
  let hwnd: bigint | undefined;

  const dispose = () => {
    try {
      worker.terminate();
    } catch {
      // Ignore worker teardown errors.
    }
    URL.revokeObjectURL(blobUrl);
  };

  worker.onmessage = (event: MessageEvent<WindowsContextMenuMessage>) => {
    const msg = event.data;
    if (msg.kind === "hwnd") {
      hwnd = BigInt(msg.hwnd);
      return;
    }
    if (settled) {
      return;
    }
    settled = true;
    dispose();
    if (msg.kind === "error") {
      onError(new SewedError({ code: "Native", message: msg.message }));
      return;
    }
    onResult(msg);
  };

  worker.onerror = (event) => {
    if (settled) {
      return;
    }
    settled = true;
    dispose();
    onError(
      new SewedError({ code: "Native", message: event.message || "Windows context menu failed" }),
    );
  };

  worker.postMessage({
    className: `SewedCtx_${randomUUID().replaceAll("-", "")}`,
    items,
  });

  return () => {
    if (settled) {
      return;
    }
    settled = true;
    if (hwnd !== undefined) {
      try {
        postWindowMessage(hwnd, WM_APP_CANCEL);
      } catch {
        // Ignore cancellation failures during teardown.
      }
    }
    dispose();
  };
};
