// Core
export type { Hlc } from "./core/hlc";
export { tick, receive, encode, decode, compare, compareEncoded } from "./core/hlc";
export type { Op, Json } from "./core/ops";
export { compareOps, validateOp, makeOp, opKey } from "./core/ops";
export type { State } from "./core/merge";
export {
  emptyState,
  applyOp,
  materialize,
  mergeStates,
  mergeStatesDirect,
  docsOf,
} from "./core/merge";
export { generateId, generateNodeId } from "./core/ids";