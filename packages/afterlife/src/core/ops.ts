import { encode, decode, compare, compareEncoded, Hlc } from "./hlc";

// Json type for operation values
export type Json = null | number | string | boolean | Json[] | { [key: string]: Json };

// Operation type
export type Op = {
  id: string;
  hlc: string;
  device: string;
  collection: string;
  doc: string;
  field: string;
  value: Json;
};

// Compare two operations by (hlc, device, id) tuple
export const compareOps = (a: Op, b: Op): number => {
  // First compare by HLC
  const hlcCmp = compareEncoded(a.hlc, b.hlc);
  if (hlcCmp !== 0) return hlcCmp;
  
  // Then by device
  if (a.device < b.device) return -1;
  if (a.device > b.device) return 1;
  
  // Finally by id
  if (a.id < b.id) return -1;
  if (a.id > b.id) return 1;
  
  return 0;
};

// Check if a value is a valid HLC string (15-5-node format)
const isHlcString = (s: unknown): s is string => {
  if (typeof s !== "string") return false;
  const parts = s.split("-");
  if (parts.length !== 3) return false;
  const [msStr, counterStr, node] = parts;
  if (msStr === undefined || counterStr === undefined || node === undefined) return false;
  if (msStr.length !== 15 || counterStr.length !== 5) return false;
  if (!/^\d+$/.test(msStr) || !/^\d+$/.test(counterStr)) return false;
  return true;
};

// Validate that x is an Op
export const validateOp = (x: unknown): x is Op => {
  if (x === null || typeof x !== "object") return false;
  
  const op = x as Record<string, unknown>;
  
  // Check required fields
  if (typeof op.id !== "string") return false;
  if (!isHlcString(op.hlc)) return false;
  if (typeof op.device !== "string") return false;
  if (typeof op.collection !== "string") return false;
  if (typeof op.doc !== "string") return false;
  if (typeof op.field !== "string") return false;
  
  // Value can be any Json
  if (!isValidJson(op.value)) return false;
  
  return true;
};

// Check if value is valid Json
const isValidJson = (v: unknown): v is Json => {
  if (v === null) return true;
  if (typeof v === "number" || typeof v === "string" || typeof v === "boolean") return true;
  if (Array.isArray(v)) {
    return v.every((item) => isValidJson(item));
  }
  if (typeof v === "object") {
    for (const key in v) {
      if (Object.prototype.hasOwnProperty.call(v, key)) {
        if (!isValidJson((v as Record<string, unknown>)[key])) return false;
      }
    }
    return true;
  }
  return false;
};

// Create a new operation
export const makeOp = (params: {
  id: string;
  hlc: string;
  device: string;
  collection: string;
  doc: string;
  field: string;
  value: Json;
}): Op => ({
  id: params.id,
  hlc: params.hlc,
  device: params.device,
  collection: params.collection,
  doc: params.doc,
  field: params.field,
  value: params.value,
});

// Get the op key tuple (for comparison)
export const opKey = (op: Op): { hlc: string; device: string; id: string } => ({
  hlc: op.hlc,
  device: op.device,
  id: op.id,
});