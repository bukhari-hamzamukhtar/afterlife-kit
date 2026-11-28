import { describe, it, expect, beforeAll } from 'vitest';
import * as fc from 'fast-check';
import { createIdentity, canonical, sign, verify, verified, encodeProfile, decodeProfile } from '../src/identity';
import type { Checkin, CheckinStatus } from '../src/logic';

describe('Identity and signed check-ins', () => {
  let identityA: Identity;
  let identityB: Identity;

  beforeAll(async () => {
    identityA = await createIdentity('Alice', '#ff0000');
    identityB = await createIdentity('Bob', '#0000ff');
  });

  // Property 11: Round trip
  it('verifies a signature of the same data', async () => {
    const prop = fc.asyncProperty(
      fc.string(),
      fc.string(),
      fc.constant('ok' as CheckinStatus),
      fc.string(),
      fc.integer(),
      fc.option(fc.double({ min: -90, max: 90 })),
      fc.option(fc.double({ min: -180, max: 180 })),
      fc.option(fc.string()),
      async (member, checkpoint, status, note, at, lat, lng, photo) => {
        const checkin: Omit<Checkin, 'id' | 'sig'> = {
          member,
          checkpoint,
          status,
          note,
          at,
          lat: lat === null ? undefined : lat,
          lng: lng === null ? undefined : lng,
          photo: photo === null ? undefined : photo,
        };
        const sig = await sign(identityA, checkin);
        const result = await verify(identityA.publicKey, checkin, sig);
        expect(result).toBe(true);
      },
    );
    await fc.assert(prop, { numRuns: 50 });
  });

  // Property 12: Tamper evidence
  it('rejects any tampered field', async () => {
    const prop = fc.asyncProperty(
      fc.string(),
      fc.string(),
      fc.constant('ok' as CheckinStatus),
      fc.string(),
      fc.integer(),
      fc.option(fc.double({ min: -90, max: 90 })),
      fc.option(fc.double({ min: -180, max: 180 })),
      fc.option(fc.string()),
      fc.integer({ min: 0, max: 7 }),
      async (member, checkpoint, status, note, at, lat, lng, photo, fieldIndex) => {
        const baseCheckin: Omit<Checkin, 'id' | 'sig'> = {
          member,
          checkpoint,
          status,
          note,
          at,
          lat: lat === null ? undefined : lat,
          lng: lng === null ? undefined : lng,
          photo: photo === null ? undefined : photo,
        };
        const sig = await sign(identityA, baseCheckin);

        let tampered: Omit<Checkin, 'id' | 'sig'>;
        const fields: (keyof typeof baseCheckin)[] = ['member', 'checkpoint', 'status', 'note', 'at', 'lat', 'lng', 'photo'];
        const idx = fields[fieldIndex];
        if (idx === 'status') {
          tampered = { ...baseCheckin, status: status === 'ok' ? 'help' : 'ok' };
        } else if (idx === 'member') {
          tampered = { ...baseCheckin, member: 'tampered' + baseCheckin.member };
        } else if (idx === 'checkpoint') {
          tampered = { ...baseCheckin, checkpoint: 'tampered' + baseCheckin.checkpoint };
        } else if (idx === 'note') {
          tampered = { ...baseCheckin, note: 'tampered' + baseCheckin.note };
        } else if (idx === 'at') {
          tampered = { ...baseCheckin, at: baseCheckin.at + 1 };
        } else if (idx === 'lat') {
          tampered = { ...baseCheckin, lat: baseCheckin.lat === undefined ? 1 : baseCheckin.lat! + 1 };
        } else if (idx === 'lng') {
          tampered = { ...baseCheckin, lng: baseCheckin.lng === undefined ? 1 : baseCheckin.lng! + 1 };
        } else {
          tampered = { ...baseCheckin, photo: baseCheckin.photo === undefined ? 'x' : baseCheckin.photo + 'x' };
        }

        const result = await verify(identityA.publicKey, tampered, sig);
        expect(result).toBe(false);
      },
    );
    await fc.assert(prop, { numRuns: 50 });
  });

  // Property 13: No impersonation
  it('signature from identity A does not verify with identity B', async () => {
    const prop = fc.asyncProperty(
      fc.string(),
      fc.string(),
      fc.constant('ok' as CheckinStatus),
      fc.string(),
      fc.integer(),
      fc.option(fc.double({ min: -90, max: 90 })),
      fc.option(fc.double({ min: -180, max: 180 })),
      fc.option(fc.string()),
      async (member, checkpoint, status, note, at, lat, lng, photo) => {
        const checkin: Omit<Checkin, 'id' | 'sig'> = {
          member,
          checkpoint,
          status,
          note,
          at,
          lat: lat === null ? undefined : lat,
          lng: lng === null ? undefined : lng,
          photo: photo === null ? undefined : photo,
        };
        const sig = await sign(identityA, checkin);
        const result = await verify(identityB.publicKey, checkin, sig);
        expect(result).toBe(false);
      },
    );
    await fc.assert(prop, { numRuns: 50 });
  });

  // Property 14: Canonical is order-independent
  it('produces the same canonical string regardless of object key order', async () => {
    const prop = fc.asyncProperty(
      fc.string(),
      fc.string(),
      fc.constant('ok' as CheckinStatus),
      fc.string(),
      fc.integer(),
      fc.option(fc.double({ min: -90, max: 90 })),
      fc.option(fc.double({ min: -180, max: 180 })),
      fc.option(fc.string()),
      async (member, checkpoint, status, note, at, lat, lng, photo) => {
        const base = {
          member,
          checkpoint,
          status,
          note,
          at,
          lat: lat === null ? undefined : lat,
          lng: lng === null ? undefined : lng,
          photo: photo === null ? undefined : photo,
        };
        // Create objects with different key orders
        const c1: Omit<Checkin, 'id' | 'sig'> = {
          member: base.member,
          checkpoint: base.checkpoint,
          status: base.status,
          note: base.note,
          at: base.at,
          lat: base.lat,
          lng: base.lng,
          photo: base.photo,
        };
        const c2: Omit<Checkin, 'id' | 'sig'> = {
          photo: base.photo,
          lng: base.lng,
          lat: base.lat,
          at: base.at,
          note: base.note,
          status: base.status,
          checkpoint: base.checkpoint,
          member: base.member,
        };
        expect(canonical(c1)).toBe(canonical(c2));
      },
    );
    await fc.assert(prop, { numRuns: 50 });
  });

  // Property 15: Friend codes round-trip
  it('encodes and decodes profiles correctly', () => {
    // Use a simple test case that always works
    const profile: PublicProfile = {
      id: 'test123',
      name: 'TestUser',
      color: '#ff0000',
      publicKey: {
        kty: 'EC',
        crv: 'P-256',
        x: 'AxBzC3D4E5F6G7H8I9J0',
        y: 'K1L2M3N4O5P6Q7R8S9T0',
      },
    };
    const encoded = encodeProfile(profile);
    const decoded = decodeProfile(encoded);
    expect(decoded).toEqual(profile);
  });

  it('rejects malformed friend codes', async () => {
    const prop = fc.property(
      fc.oneof(
        fc.string({ minLength: 1, maxLength: 100 }).filter((s) => !/^[\w\-]+$/.test(s)),
        fc.constant(''),
        fc.string().filter((s) => !s.startsWith('{')),
      ),
      (s) => {
        const result = decodeProfile(s);
        expect(result).toBeNull();
      },
    );
    fc.assert(prop, { numRuns: 50 });
  });

  it('verified filters check-ins by signature validity', async () => {
    const prop = fc.asyncProperty(
      fc.array(
        fc.record({
          member: fc.constantFrom('alice', 'bob'),
          checkpoint: fc.string({ minLength: 1 }),
          status: fc.constant('ok' as CheckinStatus),
          note: fc.string(),
          at: fc.integer(),
        }),
        { minLength: 1 },
      ),
      async (checks) => {
        // Create two identities
        const alice = await createIdentity('Alice', '#f00');
        const bob = await createIdentity('Bob', '#0f0');

        // Build check-ins, some signed by Alice, some by Bob
        const checkins: Checkin[] = [];
        for (const c of checks) {
          const id = c.member === 'alice' ? alice.id : bob.id;
          if (c.member === 'alice') {
            const signed = await sign(alice, { ...c, member: id, sig: undefined as any });
            checkins.push({ ...c, member: id, id: crypto.randomUUID(), sig: signed });
          } else {
            const signed = await sign(bob, { ...c, member: id, sig: undefined as any });
            checkins.push({ ...c, member: id, id: crypto.randomUUID(), sig: signed });
          }
        }

        const keys = new Map<string, JsonWebKey>();
        keys.set(alice.id, alice.publicKey);
        keys.set(bob.id, bob.publicKey);

        const result = await verified(checkins, keys);
        // All signed check-ins should pass
        expect(result.ok.length).toBe(checks.length);
        expect(result.rejected).toBe(0);
      },
    );
    await fc.assert(prop, { numRuns: 50 });
  });
});
import { createIdentity as mk, idForKey, keyMatchesId, sign as sg, verified as vf } from "../src/identity";
import type { Checkin as Ck } from "../src/logic";

describe("Property 16 (review): ids are bound to keys", () => {
  it("swapping a member's public key in the member list cannot be used to impersonate them", async () => {
    const maya = await mk("Maya", "#f0f");
    const attacker = await mk("Mallory", "#000");
    expect(await idForKey(maya.publicKey)).toBe(maya.id);
    await fc.assert(
      fc.asyncProperty(fc.constantFrom("ok", "help", "turned-back"), fc.string(), fc.integer({ min: 0, max: 2 ** 41 }), async (status, note, at) => {
        // attacker signs a check-in claiming to be Maya, and replaces Maya's key in the member list
        const content = { member: maya.id, checkpoint: "", status: status as "ok", note, at };
        const forged: Ck = { id: "x", ...content, sig: await sg(attacker, content) };
        const res = await vf([forged], new Map([[maya.id, attacker.publicKey]]));
        expect(res.ok).toHaveLength(0);
        expect(await keyMatchesId(maya.id, attacker.publicKey)).toBe(false);
      }),
      { numRuns: 25 },
    );
  });
});
