/** One outstanding batch per receiver. Closing discards the buffer and any late acknowledgement. */
export const make = <A>(send: (events: Array<A>, dropped: number) => void) => {
  let phase: "Idle" | "Sending" | "Closed" = "Idle";
  const pending: Array<A> = [];
  let dropped = 0;
  return {
    emit(event: A) {
      if (phase === "Closed") {
        return;
      }
      if (phase === "Idle") {
        phase = "Sending";
        send([event], 0);
      } else if (pending.length < 256) {
        pending.push(event);
      } else {
        dropped++;
      }
    },
    acknowledge: () => {
      if (phase !== "Sending") {
        return;
      }
      if (pending.length === 0) {
        phase = "Idle";
        return;
      }
      const gap = dropped;
      dropped = 0;
      send(pending.splice(0, 64), gap);
    },
    close: () => {
      phase = "Closed";
      pending.length = 0;
    },
  };
};
