// Shared types used across the kit

/** JSON-compatible value type */
export type Json = null | number | string | boolean | Json[] | { [key: string]: Json };

/** Operation type */
export type Op = {
  id: string;
  hlc: string;
  device: string;
  collection: string;
  doc: string;
  field: string;
  value: Json;
};

/** A materialized document from the store */
export type Doc<T extends Record<string, Json> = Record<string, Json>> = { id: string } & T;