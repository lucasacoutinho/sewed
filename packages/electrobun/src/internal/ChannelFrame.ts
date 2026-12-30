// Keep short headers for ordinary sessions. A wider channel after 65,535 opens lets
// delayed frames keep their original identity, even when a peer stays open for days.
export const headerSize = (chan: number) => (chan <= 0xffff ? 3 : 9);

export const readChannel = (bytes: Uint8Array): number | undefined => {
  if (bytes[0] === 1 && bytes.length >= 3) return bytes[1]! | (bytes[2]! << 8);
  if (bytes[0] !== 2 || bytes.length < 9) return undefined;
  const chan = new DataView(bytes.buffer, bytes.byteOffset + 1, 8).getFloat64(0, true);
  return Number.isSafeInteger(chan) && chan > 0xffff ? chan : undefined;
};

// Scratch storage is only valid for transports that copy synchronously on send.
export const makeFramer = (scratchLimit = 0) => {
  let scratch = new Uint8Array(0);
  return (chan: number, payload: Uint8Array): Uint8Array<ArrayBuffer> => {
    const offset = headerSize(chan);
    const total = payload.byteLength + offset;
    let frame: Uint8Array<ArrayBuffer> | undefined;
    if (
      payload.byteOffset === offset &&
      payload.buffer instanceof ArrayBuffer &&
      payload.buffer.byteLength === total
    ) {
      const view = new Uint8Array(payload.buffer);
      let i = 0;
      while (i < offset && view[i] === 0) i++;
      if (i === offset) frame = view;
    }
    if (frame === undefined) {
      if (total <= scratchLimit) {
        if (scratch.byteLength < total) scratch = new Uint8Array(total);
        frame = scratch.subarray(0, total);
      } else {
        frame = new Uint8Array(total);
      }
      frame.set(payload, offset);
    }
    if (offset === 3) {
      frame[0] = 1;
      frame[1] = chan & 255;
      frame[2] = chan >> 8;
    } else {
      frame[0] = 2;
      new DataView(frame.buffer).setFloat64(1, chan, true);
    }
    return frame;
  };
};
