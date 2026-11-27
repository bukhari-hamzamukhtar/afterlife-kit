import { describe, it, expect } from "vitest";
import * as fc from "fast-check";
import {
  Op,
  compareOps,
  makeOp,
  validateOp,
  Json,
} from "../src/core/ops";
import {
  emptyState,
  materialize,
  mergeStates,
  mergeStatesDirect,
  docsOf,
  State,
} from "../src/core/merge";
import { generateId, generateNodeId } from "../src/core/ids";

// Helper to create valid random ops (only alphanumeric chars)
const validNode = fc.string({ minLength: 1, maxLength: 8 }).map((s) => {
  return s.replace(/[^a-zA-Z0-9]/g, "") || "node001";
});

const randomOp = (device: string, seed: number): Op => {
  const collections = ["customers", "payments", "records"];
  const fields = ["name", "amount", "paid", "_deleted"];
  
  return makeOp({
    id: generateId(),
    hlc: `00000000000${seed.toString().padStart(6, "0")}-00001-${device}`,
    device,
    collection: collections[Math.floor(Math.random() * collections.length)],
    doc: `doc-${Math.floor(Math.random() * 10)}`,
    field: fields[Math.floor(Math.random() * fields.length)],
    value: `value-${seed}` as Json,
  });
};

// Helper function for type safety
function getOpAt<T>(arr: T[], index: number): T | undefined {
  return arr[index];
}

describe("Merge correctness properties", () => {
  // Property 4: Order independence
  // For any list of ops and any permutation of it, materialize gives equal states
  it("property 4: materialize is order-independent", () => {
    // Simple test with known values
    const ops: Op[] = [
      makeOp({
        id: "op-1",
        hlc: "000000000000001-00001-node001",
        device: "node001",
        collection: "customers",
        doc: "doc1",
        field: "name",
        value: "Alice" as Json,
      }),
      makeOp({
        id: "op-2",
        hlc: "000000000000002-00001-node001",
        device: "node001",
        collection: "customers",
        doc: "doc1",
        field: "name",
        value: "Bob" as Json,
      }),
    ];
    
    const state1 = materialize(ops);
    const shuffled = [...ops].sort(() => Math.random() - 0.5);
    const state2 = materialize(shuffled);
    
    expect(statesEqual(state1, state2)).toBe(true);
    
    // Also verify we can iterate
    const docs = docsOf(state1, "customers");
    expect(docs.length).toBe(1);
    if (docs[0]) {
      expect(docs[0].name).toBe("Bob"); // Last writer wins
    }
  });

  // Property 5: Idempotence
  // materialize(ops ++ ops) == materialize(ops)
  it("property 5: materialize is idempotent", () => {
    fc.assert(
      fc.property(
        fc.array(
          fc.tuple(
            validNode,
            fc.integer({ min: 1, max: 10000 })
          ),
          { minLength: 1, maxLength: 20 }
        ),
        (opsData) => {
          const ops: Op[] = opsData.map(([device, seed]) => randomOp(device, seed));
          
          const state1 = materialize(ops);
          const state2 = materialize([...ops, ...ops]);
          
          expect(statesEqual(state1, state2)).toBe(true);
        }
      ),
      { numRuns: 200 }
    );
  });

  // Property 6a: Join laws - commutativity
  it("property 6a: mergeStates is commutative", () => {
    fc.assert(
      fc.property(
        fc.array(
          fc.tuple(
            validNode,
            fc.integer({ min: 1, max: 10000 })
          ),
          { minLength: 1, maxLength: 10 }
        ),
        fc.array(
          fc.tuple(
            validNode,
            fc.integer({ min: 1, max: 10000 })
          ),
          { minLength: 1, maxLength: 10 }
        ),
        (dataA, dataB) => {
          const opsA: Op[] = dataA.map(([device, seed]) => randomOp(device, seed));
          const opsB: Op[] = dataB.map(([device, seed]) => randomOp(device, seed));
          
          const stateA = materialize(opsA);
          const stateB = materialize(opsB);
          
          // mergeStates should be commutative
          const mergedAB = mergeStates(stateA, stateB, opsA, opsB);
          const mergedBA = mergeStates(stateB, stateA, opsB, opsA);
          
          expect(statesEqual(mergedAB, mergedBA)).toBe(true);
        }
      ),
      { numRuns: 200 }
    );
  });

  // Property 6b: Join laws - associativity
  it("property 6b: mergeStates is associative", () => {
    fc.assert(
      fc.property(
        fc.array(
          fc.tuple(
            validNode,
            fc.integer({ min: 1, max: 10000 })
          ),
          { minLength: 1, maxLength: 8 }
        ),
        fc.array(
          fc.tuple(
            validNode,
            fc.integer({ min: 1, max: 10000 })
          ),
          { minLength: 1, maxLength: 8 }
        ),
        fc.array(
          fc.tuple(
            validNode,
            fc.integer({ min: 1, max: 10000 })
          ),
          { minLength: 1, maxLength: 8 }
        ),
        (dataA, dataB, dataC) => {
          const opsA: Op[] = dataA.map(([device, seed]) => randomOp(device, seed));
          const opsB: Op[] = dataB.map(([device, seed]) => randomOp(device, seed));
          const opsC: Op[] = dataC.map(([device, seed]) => randomOp(device, seed));
          
          const stateA = materialize(opsA);
          const stateB = materialize(opsB);
          const stateC = materialize(opsC);
          
          // (A merged B) merged C
          const mergedLeft = mergeStates(mergeStates(stateA, stateB, opsA, opsB), stateC, [...opsA, ...opsB], opsC);
          // A merged (B merged C)
          const mergedRight = mergeStates(stateA, mergeStates(stateB, stateC, opsB, opsC), opsA, [...opsB, ...opsC]);
          
          expect(statesEqual(mergedLeft, mergedRight)).toBe(true);
        }
      ),
      { numRuns: 200 }
    );
  });

  // Property 6c: mergeStatesDirect is also commutative and associative
  it("property 6c: mergeStatesDirect is commutative", () => {
    fc.assert(
      fc.property(
        fc.array(
          fc.tuple(
            validNode,
            fc.integer({ min: 1, max: 10000 })
          ),
          { minLength: 1, maxLength: 10 }
        ),
        fc.array(
          fc.tuple(
            validNode,
            fc.integer({ min: 1, max: 10000 })
          ),
          { minLength: 1, maxLength: 10 }
        ),
        (dataA, dataB) => {
          const opsA: Op[] = dataA.map(([device, seed]) => randomOp(device, seed));
          const opsB: Op[] = dataB.map(([device, seed]) => randomOp(device, seed));
          
          const stateA = materialize(opsA);
          const stateB = materialize(opsB);
          
          const mergedAB = mergeStatesDirect(stateA, stateB);
          const mergedBA = mergeStatesDirect(stateB, stateA);
          
          expect(statesEqual(mergedAB, mergedBA)).toBe(true);
        }
      ),
      { numRuns: 200 }
    );
  });

  // Property 7: Last-writer-wins
  // For any ops on one field, the visible value equals the value of the maximal op
  it("property 7: last-writer-wins", () => {
    fc.assert(
      fc.property(
        fc.array(
          fc.tuple(
            validNode,
            fc.integer({ min: 1, max: 100000 }),
            fc.string({ minLength: 1, maxLength: 20 })
          ),
          { minLength: 2, maxLength: 10 }
        ),
        fc.string({ minLength: 1, maxLength: 20 }),
        fc.string({ minLength: 1, maxLength: 20 }),
        fc.string({ minLength: 1, maxLength: 20 }),
        (opData, collection, doc, field) => {
          const ops: Op[] = opData.map(([device, ms, value]) =>
            makeOp({
              id: generateId(),
              hlc: `00000000000${ms.toString().padStart(6, "0")}-00001-${device}`,
              device,
              collection,
              doc,
              field,
              value: value as Json,
            })
          );
          
          const state = materialize(ops);
          const collectionMap = state.get(collection);
          const docMap = collectionMap?.get(doc);
          const fieldEntry = docMap?.get(field);
          
          if (fieldEntry === undefined) {
            expect.fail("Expected field entry to exist");
            return;
          }
          
          // Find the maximal op by compareOps
          if (ops.length > 0 && ops[0]) {
            let maxOp = ops[0];
            for (const op of ops) {
              if (compareOps(op, maxOp) > 0) {
                maxOp = op;
              }
            }
            
            // The visible value should be from the max op
            if (maxOp) {
              expect(fieldEntry.value).toBe(maxOp.value);
            }
          }
        }
      ),
      { numRuns: 200 }
    );
  });

  // Property 8: Tombstones
  // A doc is visible iff its winning _deleted value is not true
  it("property 8: tombstones work correctly", () => {
    fc.assert(
      fc.property(
        fc.array(
          fc.tuple(
            validNode,
            fc.integer({ min: 1, max: 100000 }),
            fc.boolean()
          ),
          { minLength: 1, maxLength: 10 }
        ),
        fc.string({ minLength: 1, maxLength: 20 }),
        fc.string({ minLength: 1, maxLength: 20 }),
        (opData, collection, doc) => {
          const ops: Op[] = opData.map(([device, ms, isDelete]) =>
            makeOp({
              id: generateId(),
              hlc: `00000000000${ms.toString().padStart(6, "0")}-00001-${device}`,
              device,
              collection,
              doc,
              field: "_deleted",
              value: isDelete,
            })
          );
          
          const state = materialize(ops);
          const docs = docsOf(state, collection);
          
          // Check if doc is in results
          const docInResults = docs.some((d) => d.id === doc);
          
          // Find the winning _deleted value
          const deletedEntry = state.get(collection)?.get(doc)?.get("_deleted");
          const shouldBeVisible = deletedEntry === undefined || deletedEntry.value !== true;
          
          expect(docInResults).toBe(shouldBeVisible);
        }
      ),
      { numRuns: 200 }
    );
  });
});

// Helper to compare states (simple equality)
function statesEqual(a: State, b: State): boolean {
  if (a.size !== b.size) return false;
  
  for (const [coll, docMapA] of a) {
    const docMapB = b.get(coll);
    if (!docMapB) return false;
    if (!docMapsEqual(docMapA, docMapB)) return false;
  }
  
  return true;
}

function docMapsEqual(a: Map<string, Map<string, { value: Json; opKey: { hlc: string; device: string; id: string } }>>, b: Map<string, Map<string, { value: Json; opKey: { hlc: string; device: string; id: string } }>>): boolean {
  if (a.size !== b.size) return false;
  
  for (const [doc, fieldsA] of a) {
    const fieldsB = b.get(doc);
    if (!fieldsB) return false;
    if (!fieldMapsEqual(fieldsA, fieldsB)) return false;
  }
  
  return true;
}

function fieldMapsEqual(a: Map<string, { value: Json; opKey: { hlc: string; device: string; id: string } }>, b: Map<string, { value: Json; opKey: { hlc: string; device: string; id: string } }>): boolean {
  if (a.size !== b.size) return false;
  
  for (const [field, entryA] of a) {
    const entryB = b.get(field);
    if (!entryB) return false;
    if (entryA.value !== entryB.value) return false;
    // opKey should match - checking the tuple
    if (entryA.opKey.hlc !== entryB.opKey.hlc) return false;
    if (entryA.opKey.device !== entryB.opKey.device) return false;
    if (entryA.opKey.id !== entryB.opKey.id) return false;
  }
  
  return true;
}