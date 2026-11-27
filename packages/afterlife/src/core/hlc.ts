// Hybrid Logical Clock
// Encoded as: "YYYYYYYYYYYYYYY-NNNNN-node"
// where Y=milliseconds (15 digits), N=counter (5 digits)

export type Hlc = {
  ms: number;
  counter: number;
  node: string;
};

// Maximum counter value before overflow
const MAX_COUNTER = 99999;

// Decode a 15-digit millisecond string
const decodeMs = (s: string): number => parseInt(s, 10);

// Decode a 5-digit counter string
const decodeCounter = (s: string): number => parseInt(s, 10);

// Zero-pad a number to given width
const pad = (n: number, width: number): string => {
  const s = n.toString();
  return s.length >= width ? s : "0".repeat(width - s.length) + s;
};

// Encode HLC to a fixed-width string
export const encode = (h: Hlc): string => {
  // Validate counter range
  if (h.counter < 0 || h.counter > MAX_COUNTER) {
    throw new Error(`Counter overflow: ${h.counter}`);
  }
  // Validate node is not too long (we'll allow reasonable length)
  if (h.node.length > 64 || h.node.includes("-")) {
    throw new Error(`Invalid node id: ${h.node}`);
  }
  
  return `${pad(h.ms, 15)}-${pad(h.counter, 5)}-${h.node}`;
};

// Decode a fixed-width string to HLC
export const decode = (encoded: string): Hlc => {
  const parts = encoded.split("-");
  if (parts.length !== 3) {
    throw new Error(`Invalid HLC format: ${encoded}`);
  }
  
  const [msStr, counterStr, node] = parts;
  if (msStr === undefined || counterStr === undefined || node === undefined) {
    throw new Error(`Invalid HLC format: ${encoded}`);
  }
  if (msStr.length !== 15 || counterStr.length !== 5) {
    throw new Error(`Invalid HLC format: ${encoded}`);
  }
  
  return {
    ms: decodeMs(msStr),
    counter: decodeCounter(counterStr),
    node: node,
  };
};

// Compare two HLCs, return negative if a < b, positive if a > b, 0 if equal
export const compare = (a: Hlc, b: Hlc): number => {
  if (a.ms !== b.ms) {
    return a.ms < b.ms ? -1 : 1;
  }
  if (a.counter !== b.counter) {
    return a.counter < b.counter ? -1 : 1;
  }
  // Plain code-unit order, so compare() agrees with the encoded string order.
  return a.node < b.node ? -1 : a.node > b.node ? 1 : 0;
};

// Encode and compare (useful when only encoded form available)
export const compareEncoded = (a: string, b: string): number => {
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
};

// Local event: tick the clock
export const tick = (clock: Hlc, nowMs: number): Hlc => {
  const ms = Math.max(clock.ms, nowMs);
  const counter = ms > clock.ms ? 0 : clock.counter + 1;
  
  if (counter > MAX_COUNTER) {
    throw new Error(`Counter overflow in tick`);
  }
  
  return {
    ms,
    counter,
    node: clock.node,
  };
};

// Receive remote HLC: advance our clock past both our own last value and the remote one.
// Standard HLC receive rule (Kulkarni et al., 2014).
export const receive = (clock: Hlc, remote: Hlc, nowMs: number): Hlc => {
  const ms = Math.max(clock.ms, remote.ms, nowMs);
  let counter: number;
  if (ms === clock.ms && ms === remote.ms) {
    counter = Math.max(clock.counter, remote.counter) + 1;
  } else if (ms === clock.ms) {
    counter = clock.counter + 1;
  } else if (ms === remote.ms) {
    counter = remote.counter + 1;
  } else {
    counter = 0;
  }

  if (counter > MAX_COUNTER) {
    throw new Error(`Counter overflow in receive`);
  }

  return { ms, counter, node: clock.node };
};
