import { describe, it } from 'vitest';
import * as fc from 'fast-check';
import {
  orderCheckpoints,
  nextCheckpoint,
  memberState,
  project,
  GRACE_MS,
  type Checkpoint,
  type Checkin,
} from '../src/logic';

describe('Ghost Trail logic properties', () => {
  // ties are skipped because the spec leaves them open
  const latestByTime = (cis: Checkin[]): Checkin | undefined => {
    const top = Math.max(...cis.map((c) => c.at));
    const atTop = cis.filter((c) => c.at === top);
    return atTop.length === 1 ? atTop[0] : undefined;
  };

  const genCheckpoint = (): fc.Arbitrary<Checkpoint> =>
    fc.record({
      id: fc.string({ minLength: 5, maxLength: 20, charFrequency: { 'cp-': 1 } }),
      name: fc.string({ minLength: 1, maxLength: 20 }),
      eta: fc.integer({ min: 0, max: 1_000_000 }),
      lat: fc.option(fc.double({ min: -90, max: 90 }), { defaultNull: true }),
      lng: fc.option(fc.double({ min: -180, max: 180 }), { defaultNull: true }),
    });

  const genCheckin = (): fc.Arbitrary<Checkin> =>
    fc.record({
      id: fc.string({ minLength: 5, maxLength: 20, charFrequency: { 'ci-': 1 } }),
      member: fc.string({ minLength: 1, maxLength: 20 }),
      checkpoint: fc.string({ minLength: 0, maxLength: 20 }),
      status: fc.constantFrom<'ok' | 'help' | 'turned-back'>('ok', 'help', 'turned-back'),
      note: fc.string({ minLength: 0, maxLength: 100 }),
      at: fc.integer({ min: 0, max: 1_000_000 }),
      lat: fc.option(fc.double({ min: -90, max: 90 }), { defaultNull: true }),
      lng: fc.option(fc.double({ min: -180, max: 180 }), { defaultNull: true }),
    });

  // Property 1: Order independence
  it('property 1: memberState is invariant under permutation of checkpoints and checkins', () => {
    const prop = fc.property(
      fc.array(genCheckpoint(), { minLength: 0, maxLength: 10 }),
      fc.array(genCheckin(), { minLength: 0, maxLength: 10 }),
      fc.integer({ min: 0, max: 1_000_000 }),
      (cps, cis, now) => {
        const member = cis.length > 0 ? cis[0].member : 'member-1';
        const filteredCps = cps.filter((cp) => cp.id.startsWith('cp-'));
        const filteredCis = cis.filter((ci) => ci.member === member);

        const state1 = memberState(member, filteredCps, filteredCis, now);
        const shuffledCps = [...filteredCps].sort(() => Math.random() - 0.5);
        const shuffledCis = [...filteredCis].sort(() => Math.random() - 0.5);
        const state2 = memberState(member, shuffledCps, shuffledCis, now);
        expect(JSON.stringify(state1)).toBe(JSON.stringify(state2));
      }
    );
    fc.assert(prop, { numRuns: 200 });
  });

  // Property 2: Help wins
  it('property 2: if latest check-in is help, state is help', () => {
    const prop = fc.property(
      fc.array(genCheckpoint(), { minLength: 0, maxLength: 10 }),
      fc.array(genCheckin(), { minLength: 1, maxLength: 10 }),
      fc.integer({ min: 0, max: 1_000_000 }),
      (cps, cis, now) => {
        const member = cis[0].member;
        const memberCis = cis.filter((ci) => ci.member === member);
        const lastCi = latestByTime(memberCis);
        if (!lastCi) return;
        if (lastCi.status === 'help') {
          const state = memberState(member, cps, cis, now);
          expect(state.kind).toBe('help');
          expect(state.at.id).toBe(lastCi.id);
        }
      }
    );
    fc.assert(prop, { numRuns: 200 });
  });

  // Property 3: Turned back is never overdue
  it('property 3: if latest check-in is turned-back, state is safe-out', () => {
    const prop = fc.property(
      fc.array(genCheckpoint(), { minLength: 0, maxLength: 10 }),
      fc.array(genCheckin(), { minLength: 1, maxLength: 10 }),
      fc.integer({ min: 0, max: 1_000_000 }),
      (cps, cis, now) => {
        const member = cis[0].member;
        const memberCis = cis.filter((ci) => ci.member === member);
        const lastCi = latestByTime(memberCis);
        if (!lastCi) return;
        if (lastCi.status === 'turned-back') {
          const state = memberState(member, cps, cis, now);
          expect(state.kind).toBe('safe-out');
        }
      }
    );
    fc.assert(prop, { numRuns: 200 });
  });

  // Property 4: Monotone in time
  it('property 4: if overdue at now, overdue or same terminal at later time; lateBy grows exactly', () => {
    const prop = fc.property(
      fc.array(genCheckpoint(), { minLength: 1, maxLength: 10 }),
      fc.array(genCheckin(), { minLength: 1, maxLength: 10 }),
      fc.integer({ min: 0, max: 500_000 }),
      fc.integer({ min: 1000, max: 500_000 }),
      (cps, cis, now, delta) => {
        const later = now + delta;
        const member = cis[0].member;
        const stateNow = memberState(member, cps, cis, now);
        const stateLater = memberState(member, cps, cis, later);
        if (stateNow.kind === 'overdue') {
          expect(stateLater.kind).toBe('overdue');
          expect(stateLater.lateBy).toBe(stateNow.lateBy + delta);
        }
      }
    );
    fc.assert(prop, { numRuns: 200 });
  });

  // Property 5: Checking in clears overdue
  it('property 5: adding ok check-in at overdue checkpoint clears overdue', () => {
    const prop = fc.property(
      fc.array(genCheckpoint(), { minLength: 2, maxLength: 10 }),
      fc.array(genCheckin(), { minLength: 1, maxLength: 10 }),
      fc.integer({ min: 0, max: 500_000 }),
      fc.integer({ min: 0, max: 500_000 }),
      (cps, cis, baseAt, offset) => {
        const member = cis.length > 0 ? cis[0].member : 'member-1';
        const filteredCps = cps.filter((cp) => cp.id.startsWith('cp-'));
        const filteredCis = cis.filter((ci) => ci.member === member);
        let state = memberState(member, filteredCps, filteredCis, baseAt);
        if (state.kind === 'overdue' && state.next) {
          const newCi: Checkin = {
            id: `ci-${filteredCis.length}`,
            member,
            checkpoint: state.next.id,
            status: 'ok',
            note: '',
            at: baseAt,
          };
          const newState = memberState(member, filteredCps, [...filteredCis, newCi], baseAt);
          expect(newState.kind).not.toBe('overdue');
        }
      }
    );
    fc.assert(prop, { numRuns: 200 });
  });

  // Property 6: Next checkpoint is after the last reached
  it('property 6: nextCheckpoint is the earliest checkpoint after the furthest reached', () => {
    const prop = fc.property(
      fc.uniqueArray(genCheckpoint(), { minLength: 2, maxLength: 10, selector: (cp) => cp.id }).chain((cps) => {
        const checkpointIds = cps.map((cp) => cp.id);
        return fc
          .array(
            fc.record({
              id: fc.string({ minLength: 5, maxLength: 20, charFrequency: { 'ci-': 1 } }),
              member: fc.constantFrom('m'),
              checkpoint: fc.constantFrom(...checkpointIds),
              status: fc.constantFrom<'ok' | 'help' | 'turned-back'>('ok', 'help', 'turned-back'),
              note: fc.string({ minLength: 0, maxLength: 100 }),
              at: fc.integer({ min: 0, max: 1_000_000 }),
              lat: fc.option(fc.double({ min: -90, max: 90 }), { defaultNull: true }),
              lng: fc.option(fc.double({ min: -180, max: 180 }), { defaultNull: true }),
            }),
            { minLength: 0, maxLength: 10 }
          )
          .map((cis) => ({ cps, cis }));
      }),
      ({ cps, cis }) => {
        const ordered = orderCheckpoints(cps);
        // Inline reachedIndex: largest index in ordered of any checkpoint that a check-in points at, or -1 if none
        let reachedIdx = -1;
        for (const ci of cis) {
          if (ci.member !== 'm' || ci.checkpoint === '') continue;
          const i = ordered.findIndex((cp) => cp.id === ci.checkpoint);
          if (i > reachedIdx) reachedIdx = i;
        }
        const next = nextCheckpoint('m', cps, cis);
        if (reachedIdx === ordered.length - 1) {
          expect(next).toBeNull();
        } else {
          expect(next).not.toBeNull();
          expect(ordered.findIndex((cp) => cp.id === next!.id)).toBe(reachedIdx + 1);
        }
      }
    );
    fc.assert(prop, { numRuns: 200 });
  });

  // Property 7: Projection stays in the box
  it('property 7: every projected point lies within padding bounds', () => {
    const prop = fc.property(
      fc.array(
        fc.record({
          lat: fc.double({ min: -89, max: 89 }).filter((v) => !Number.isNaN(v)),
          lng: fc.double({ min: -179, max: 179 }).filter((v) => !Number.isNaN(v)),
        }),
        { minLength: 1, maxLength: 20 }
      ),
      fc.integer({ min: 100, max: 1000 }),
      fc.integer({ min: 100, max: 1000 }),
      fc.integer({ min: 0, max: 50 }),
      (points, width, height, pad) => {
        const projectFn = project(points, width, height, pad);
        for (const p of points) {
          const proj = projectFn(p);
          expect(proj.x).toBeGreaterThanOrEqual(pad - 1e-10);
          expect(proj.x).toBeLessThanOrEqual(width - pad + 1e-10);
          expect(proj.y).toBeGreaterThanOrEqual(pad - 1e-10);
          expect(proj.y).toBeLessThanOrEqual(height - pad + 1e-10);
        }
      }
    );
    fc.assert(prop, { numRuns: 200 });
  });
});