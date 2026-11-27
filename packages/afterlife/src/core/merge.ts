import { Op, compareOps, Json } from "./ops";

// State is a nested map: collection -> doc -> field -> { value, opKey }
// opKey is { hlc, device, id } - the tuple used for conflict resolution
export type State = Map<string, Map<string, Map<string, { value: Json; opKey: { hlc: string; device: string; id: string } }>>>;

// Create an empty state
export const emptyState = (): State => new Map();

// Helper to compare op with entry
function compareOpWithEntry(op: Op, entry: { value: Json; opKey: { hlc: string; device: string; id: string } }): number {
  const entryOp: Op = {
    id: entry.opKey.id,
    hlc: entry.opKey.hlc,
    device: entry.opKey.device,
    collection: op.collection,
    doc: op.doc,
    field: op.field,
    value: entry.value,
  };
  return compareOps(op, entryOp);
}

// Apply a single operation to state - mutates and returns state
export const applyOp = (state: State, op: Op): State => {
  const collection = op.collection;
  const doc = op.doc;
  const field = op.field;
  const opKey = { hlc: op.hlc, device: op.device, id: op.id };
  
  let collectionMap = state.get(collection);
  if (collectionMap === undefined) {
    collectionMap = new Map();
    state.set(collection, collectionMap);
  }
  
  let docMap = collectionMap.get(doc);
  if (docMap === undefined) {
    docMap = new Map();
    collectionMap.set(doc, docMap);
  }
  
  const existingEntry = docMap.get(field);
  
  // Only update if this op is greater (or no existing entry)
  if (existingEntry === undefined || compareOpWithEntry(op, existingEntry) > 0) {
    docMap.set(field, { value: op.value, opKey });
  }
  
  return state;
};

// Materialize state from a list of operations
// Fold applyOp over ops in any order (merge is order-independent)
export const materialize = (ops: Op[]): State => {
  const state = emptyState();
  for (const op of ops) {
    applyOp(state, op);
  }
  return state;
};

// Merge two states using the provided ops for comparison
export const mergeStates = (a: State, b: State, opsA: Op[], opsB: Op[]): State => {
  const combinedOps = [...opsA, ...opsB];
  return materialize(combinedOps);
};

// Alternative: merge two states directly by comparing their stored opKeys
export const mergeStatesDirect = (a: State, b: State): State => {
  const result = emptyState();
  
  // Copy all from a
  for (const [collection, docMap] of a) {
    if (docMap instanceof Map) {
      const newDocMap = new Map();
      for (const [doc, fieldMap] of docMap) {
        if (fieldMap instanceof Map) {
          const newFieldMap = new Map();
          for (const [field, entry] of fieldMap) {
            newFieldMap.set(field, entry);
          }
          newDocMap.set(doc, newFieldMap);
        }
      }
      result.set(collection, newDocMap);
    }
  }
  
  // Merge from b
  for (const [collection, docMap] of b) {
    if (!(docMap instanceof Map)) continue;
    
    let existingDocMap = result.get(collection);
    if (existingDocMap === undefined) {
      const newDocMap = new Map();
      for (const [doc, fieldMap] of docMap) {
        if (fieldMap instanceof Map) {
          const newFieldMap = new Map();
          for (const [field, entry] of fieldMap) {
            newFieldMap.set(field, entry);
          }
          newDocMap.set(doc, newFieldMap);
        }
      }
      result.set(collection, newDocMap);
    } else {
      if (existingDocMap instanceof Map) {
        for (const [doc, fieldMap] of docMap) {
          if (!(fieldMap instanceof Map)) continue;
          
          let existingFieldMap = existingDocMap.get(doc);
          if (existingFieldMap === undefined) {
            const newFieldMap = new Map();
            for (const [field, entry] of fieldMap) {
              if (entry == null || typeof entry !== 'object') continue;
              newFieldMap.set(field, entry);
            }
            existingDocMap.set(doc, newFieldMap);
          } else {
            if (existingFieldMap instanceof Map) {
              for (const [field, entry] of fieldMap) {
                if (entry == null || typeof entry !== 'object') continue;
                
                const existingEntry = existingFieldMap.get(field);
                if (existingEntry === undefined) {
                  existingFieldMap.set(field, entry);
                } else {
                  if (entry.opKey && existingEntry.opKey) {
                    // Compare the opKeys
                    const entryOp: Op = {
                      id: entry.opKey.id,
                      hlc: entry.opKey.hlc,
                      device: entry.opKey.device,
                      collection: collection,
                      doc: doc,
                      field: field,
                      value: entry.value,
                    };
                    const existingOp: Op = {
                      id: existingEntry.opKey.id,
                      hlc: existingEntry.opKey.hlc,
                      device: existingEntry.opKey.device,
                      collection: collection,
                      doc: doc,
                      field: field,
                      value: existingEntry.value,
                    };
                    
                    if (compareOps(entryOp, existingOp) > 0) {
                      existingFieldMap.set(field, entry);
                    }
                  }
                }
              }
            }
          }
        }
      }
    }
  }
  
  return result;
};

// Get all docs from a collection (excluding deleted ones)
export const docsOf = (state: State, collection: string): Array<{ id: string } & Record<string, Json>> => {
  const collectionMap = state.get(collection);
  if (collectionMap === undefined || !(collectionMap instanceof Map)) return [];
  
  const docs: Array<{ id: string } & Record<string, Json>> = [];
  
  for (const [docId, fieldMap] of collectionMap) {
    if (!(fieldMap instanceof Map)) continue;
    
    // Check if document is deleted
    const deletedEntry = fieldMap.get("_deleted");
    if (deletedEntry !== undefined && deletedEntry.value === true) {
      continue; // Skip deleted docs
    }
    
    // Build doc object
    const doc: { id: string } & Record<string, Json> = { id: docId };
    
    for (const [field, { value }] of fieldMap) {
      doc[field] = value;
    }
    
    docs.push(doc);
  }
  
  return docs;
};