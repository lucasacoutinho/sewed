import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { isUint8Array } from "node:util/types";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { SewedError } from "@sewed/core";
import type { Image } from "@sewed/core";

export const readPngDimensions = (
  bytes: Uint8Array,
): { readonly width: number; readonly height: number } | undefined => {
  if (
    bytes.byteLength < 24 ||
    bytes[0] !== 0x89 ||
    bytes[1] !== 0x50 ||
    bytes[2] !== 0x4e ||
    bytes[3] !== 0x47
  ) {
    return undefined;
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const width = view.getUint32(16, false);
  const height = view.getUint32(20, false);
  return width > 0 && height > 0 ? { width, height } : undefined;
};

// LoadImageW needs an ICO directory even when the frames are already encoded PNGs.
export const windowsTrayIcon = (frames: ReadonlyArray<Uint8Array>): Uint8Array => {
  if (frames.length === 0 || frames.length > 0xff_ff) {
    throw new SewedError({ code: "Protocol", message: "Invalid number of tray icon frames" });
  }
  const header = Buffer.alloc(6 + 16 * frames.length);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(frames.length, 4);
  let offset = header.length;
  frames.forEach((frame, i) => {
    const size = readPngDimensions(frame);
    if (!size || size.width > 256 || size.height > 256) {
      throw new SewedError({
        code: "Protocol",
        message: "Windows tray images must be PNGs up to 256×256",
      });
    }
    const entry = 6 + 16 * i;
    header[entry] = size.width % 256;
    header[entry + 1] = size.height % 256;
    header.writeUInt16LE(1, entry + 4);
    header.writeUInt16LE(32, entry + 6);
    header.writeUInt32LE(frame.byteLength, entry + 8);
    header.writeUInt32LE(offset, entry + 12);
    offset += frame.byteLength;
  });
  return Buffer.concat([header, ...frames]);
};

const removeDirectory = (dir: string | undefined) => {
  if (!dir) {
    return;
  }
  try {
    rmSync(dir, { recursive: true, force: true });
  } catch {
    // A locked file must not invalidate an already installed icon.
  }
};

// Electrobun accepts only paths and may re-read the current image when showing a hidden tray.
// Retain the last successful file until its replacement is accepted or the tray is released.
export const makeTrayImage = () => {
  let directory: string | undefined;
  const remove = removeDirectory;
  return {
    install<A>(source: Image.Source, apply: (path: string) => A): A {
      let next: string | undefined;
      try {
        let path: string;
        if (typeof source === "string") {
          const windows = process.platform === "win32";
          if (windows && !source.startsWith("views://") && existsSync(source)) {
            const raw = readFileSync(source);
            if (readPngDimensions(raw) !== undefined) {
              const ico = windowsTrayIcon([raw]);
              next = mkdtempSync(join(tmpdir(), "sewed-tray-"));
              path = join(next, "tray.ico");
              writeFileSync(path, ico, { flag: "wx", mode: 0o600 });
            } else {
              path = source;
            }
          } else {
            path = source;
          }
        } else {
          const frames = isUint8Array(source)
            ? [source]
            : [...source.representations]
                .sort((a, b) => b.scaleFactor - a.scaleFactor)
                .map((frame) => frame.bytes);
          const windows = process.platform === "win32";
          const bytes = windows ? windowsTrayIcon(frames) : frames[0];
          if (!bytes?.byteLength) {
            throw new SewedError({ code: "Protocol", message: "Empty tray image" });
          }
          next = mkdtempSync(join(tmpdir(), "sewed-tray-"));
          path = join(next, windows ? "tray.ico" : bytes[0] === 0xff ? "tray.jpg" : "tray.png");
          writeFileSync(path, bytes, { flag: "wx", mode: 0o600 });
        }
        const result = apply(path);
        remove(directory);
        directory = next;
        return result;
      } catch (error) {
        remove(next);
        throw error;
      }
    },
    dispose() {
      remove(directory);
      directory = undefined;
    },
  };
};
