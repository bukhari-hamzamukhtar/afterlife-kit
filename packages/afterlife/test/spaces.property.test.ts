import { describe, it, expect } from "vitest";
import * as fc from "fast-check";
import { removeSpaceEntry, decideOnOpen, type OpenDecision } from "../src/sync/space";

// Helper to generate valid space ids (22-char strings of [A-Za-z0-9_-])
const idChar = fc.constantFrom(...'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_-'.split(''));
const spaceId = fc.string({ unit: idChar, minLength: 22, maxLength: 22 });
const fresh = () => ({ id: 'FRESHFRESHFRESHFRESH00', name: 'Fresh' });

// Helper to generate random space entries
const entries = fc.uniqueArray(fc.record({ id: spaceId, name: fc.string() }), { minLength: 1, maxLength: 8, selector: (s) => s.id });

describe("Space removal correctness properties", () => {
  // Property 1: Never empty
  // for any list, current in it, and id either taken from the list or a fresh spaceId, 
  // the result list is non-empty and contains result.current
  it("property 1: removeSpaceEntry never returns an empty list", () => {
    fc.assert(
      fc.property(
        entries,
        fc.nat(),
        spaceId,
        (spaces, currentIdx, id) => {
          const current = currentIdx < spaces.length ? spaces[currentIdx].id : spaces[0].id;
          const result = removeSpaceEntry(spaces, current, id, fresh);

          expect(result.spaces.length).toBeGreaterThan(0);
          expect(result.spaces.some(s => s.id === result.current)).toBe(true);
        }
      ),
      { numRuns: 300 }
    );
  });

  // Property 2: Only the target goes
  // when id is in the list and the list has more than one entry, 
  // result.spaces deep-equals the input filtered by s.id !== id (same order); 
  // when id !== current, result.current === current
  it("property 2: removeSpaceEntry removes only the target id", () => {
    fc.assert(
      fc.property(
        entries,
        fc.nat(),
        spaceId,
        (spaces, currentIdx, id) => {
          const current = currentIdx < spaces.length ? spaces[currentIdx].id : spaces[0].id;
          const result = removeSpaceEntry(spaces, current, id, fresh);

          const idIsInList = spaces.some(s => s.id === id);
          const expectedLength = spaces.length - (idIsInList ? 1 : 0);

          expect(result.spaces.length).toBe(expectedLength);

          if (idIsInList) {
            const expectedSpaces = spaces.filter(s => s.id !== id);
            expect(result.spaces).toEqual(expectedSpaces);
            if (id !== current) {
              expect(result.current).toBe(current);
            }
          } else {
            expect(result.spaces).toEqual(spaces);
            expect(result.current).toBe(current);
          }
        }
      ),
      { numRuns: 300 }
    );
  });

  // Property 3: Unknown id
  // when id is not in the list, result.spaces deep-equals the input and result.current === current
  it("property 3: removeSpaceEntry with unknown id returns unchanged", () => {
    fc.assert(
      fc.property(
        entries,
        fc.nat(),
        spaceId,
        (spaces, currentIdx, id) => {
          // Ensure id is not in spaces
          const validSpaces = spaces.filter(s => s.id !== id);
          if (validSpaces.length === 0) return;

          const current = currentIdx < validSpaces.length ? validSpaces[currentIdx].id : validSpaces[0].id;
          const result = removeSpaceEntry(validSpaces, current, id, fresh);

          expect(result.spaces).toEqual(validSpaces);
          expect(result.current).toBe(current);
        }
      ),
      { numRuns: 300 }
    );
  });

  // Property 4: Real data is safe
  // for decideOnOpen with spaces = a unique list of ids, practice = a subset of them (fc.subarray), 
  // current from the list, hasData and fromLink booleans: 
  // when the action is fresh, every id in remove is in spaces and is either in practice or equals current with hasData false
  it("property 4: decideOnOpen remove only contains practice spaces", () => {
    fc.assert(
      fc.property(
        entries,
        entries,
        fc.nat(),
        fc.boolean(),
        fc.boolean(),
        (allSpaces, practiceArb, currentIdx, hasData, fromLink) => {
          const spaces = allSpaces.map(s => s.id);
          const practice = practiceArb.map(s => s.id);
          const current = currentIdx < spaces.length ? spaces[currentIdx] : spaces[0];
          
          const result = decideOnOpen({
            current,
            spaces,
            practice,
            hasData,
            fromLink
          });

          if (result.action === "fresh") {
            // Every id in remove should be in spaces
            result.remove.forEach(id => {
              expect(spaces.includes(id)).toBe(true);
            });

            // remove should only contain practice spaces or current when !hasData
            result.remove.forEach(id => {
              expect(practice.includes(id) || (id === current && !hasData)).toBe(true);
            });
          }
        }
      ),
      { numRuns: 300 }
    );
  });

  // Property 5: Links and real data are kept
  // the action is keep exactly when fromLink is true or (current is not in practice and hasData is true)
  it("property 5: decideOnOpen keeps links and real data", () => {
    fc.assert(
      fc.property(
        entries,
        entries,
        fc.nat(),
        fc.boolean(),
        fc.boolean(),
        (allSpaces, practiceArb, currentIdx, hasData, fromLink) => {
          const spaces = allSpaces.map(s => s.id);
          const practice = practiceArb.map(s => s.id);
          const current = currentIdx < spaces.length ? spaces[currentIdx] : spaces[0];
          
          const result = decideOnOpen({
            current,
            spaces,
            practice,
            hasData,
            fromLink
          });

          const currentIsPractice = practice.includes(current);
          const shouldKeep = fromLink || (!currentIsPractice && hasData);

          expect(result.action).toBe(shouldKeep ? "keep" : "fresh");
        }
      ),
      { numRuns: 300 }
    );
  });
});
