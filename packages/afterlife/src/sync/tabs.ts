import { validateOp } from "../core/ops";
import type { Store } from "../store/store";

export interface TabSync {
  close(): void;
}

/** Shares newly written ops with other open tabs of the same app and space. No-op where BroadcastChannel is missing. */
export function tabChannel(name: string, store: Store): TabSync {
  if (typeof BroadcastChannel === "undefined") return { close() {} };
  const channel = new BroadcastChannel(name);
  channel.onmessage = (event: MessageEvent<unknown>) => {
    const data = event.data as { type?: unknown; ops?: unknown } | null;
    if (data?.type === "ops" && Array.isArray(data.ops)) void store.ingest(data.ops.filter(validateOp));
  };
  const unsub = store.onLocalOps((ops) => channel.postMessage({ type: "ops", ops }));
  return {
    close() {
      unsub();
      channel.close();
    },
  };
}
