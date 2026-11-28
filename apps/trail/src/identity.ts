import type { Checkin } from './logic';

export interface PublicProfile {
  id: string;
  name: string;
  color: string;
  publicKey: JsonWebKey;
}

export interface Identity extends PublicProfile {
  privateKey: JsonWebKey;
}

const ALG = 'ECDSA';
const CRV = 'P-256';

/**
 * Self-certifying id: base64url(SHA-256(x || y of the public key)), first 22 chars (~131 bits).
 * Because the id is derived from the key, swapping a member's public key in the synced member list
 * cannot be used to impersonate them: the new key no longer matches the id. (Review fix; see tasks.md 6.1.)
 */
export async function idForKey(publicKey: JsonWebKey): Promise<string> {
  const material = new TextEncoder().encode(`${publicKey.crv}:${publicKey.x}:${publicKey.y}`);
  const digest = await crypto.subtle.digest('SHA-256', material);
  return base64url(new Uint8Array(digest)).slice(0, 22);
}

/** True if this id really belongs to this public key. */
export async function keyMatchesId(id: string, publicKey: JsonWebKey): Promise<boolean> {
  try {
    return (await idForKey(publicKey)) === id;
  } catch {
    return false;
  }
}

/** New identity: id = 22-char random id, ECDSA P-256 key pair via crypto.subtle (exported as JWK). */
export async function createIdentity(name: string, color: string): Promise<Identity> {
  const keyPair = await crypto.subtle.generateKey(
    {
      name: ALG,
      namedCurve: CRV,
      hash: 'SHA-256',
    },
    true,
    ['sign', 'verify'],
  );
  const publicKey = await crypto.subtle.exportKey('jwk', keyPair.publicKey);
  const privateKey = await crypto.subtle.exportKey('jwk', keyPair.privateKey);
  const id = await idForKey(publicKey);
  return {
    id,
    name,
    color,
    publicKey,
    privateKey,
  };
}

/**
 * Deterministic serialisation of the signed fields (member, checkpoint, status, note, at, lat, lng, photo),
 * keys in fixed order, absent optional fields omitted. Same input → same string on every device.
 */
export function canonical(c: Omit<Checkin, 'id' | 'sig'>): string {
  const obj: Record<string, unknown> = {
    member: c.member,
    checkpoint: c.checkpoint,
    status: c.status,
    note: c.note,
    at: c.at,
  };
  if (c.lat !== undefined) {
    obj.lat = c.lat;
  }
  if (c.lng !== undefined) {
    obj.lng = c.lng;
  }
  if (c.photo !== undefined) {
    obj.photo = c.photo;
  }
  // JSON.stringify with sorted keys is deterministic
  return JSON.stringify(obj);
}

/** Base64url ECDSA-SHA256 signature over canonical(c). */
export async function sign(identity: Identity, c: Omit<Checkin, 'id' | 'sig'>): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(canonical(c));
  const key = await crypto.subtle.importKey(
    'jwk',
    identity.privateKey,
    { name: ALG, namedCurve: CRV, hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const signature = await crypto.subtle.sign(
    { name: ALG, hash: 'SHA-256' },
    key,
    data,
  );
  return base64url(new Uint8Array(signature));
}

/** True only if sig is a valid signature of canonical(c) by publicKey. Never throws. */
export async function verify(
  publicKey: JsonWebKey,
  c: Omit<Checkin, 'id' | 'sig'>,
  sig: string,
): Promise<boolean> {
  try {
    const encoder = new TextEncoder();
    const data = encoder.encode(canonical(c));
    const key = await crypto.subtle.importKey(
      'jwk',
      publicKey,
      { name: ALG, namedCurve: CRV, hash: 'SHA-256' },
      false,
      ['verify'],
    );
    const signature = base64urlDecode(sig);
    return await crypto.subtle.verify(
      { name: ALG, hash: 'SHA-256' },
      key,
      signature,
      data,
    );
  } catch {
    return false;
  }
}

/** Keep only check-ins whose `member` has a known public key and whose signature verifies. */
export async function verified(
  checkins: Checkin[],
  keys: Map<string, JsonWebKey>,
): Promise<{ ok: Checkin[]; rejected: number }> {
  const ok: Checkin[] = [];
  let rejected = 0;
  for (const ci of checkins) {
    if (!ci.sig) {
      rejected++;
      continue;
    }
    const key = keys.get(ci.member);
    if (!key || !(await keyMatchesId(ci.member, key))) {
      rejected++;
      continue;
    }
    const { sig, id: _id, ...content } = ci;
    const valid = await verify(key, content, sig);
    if (valid) {
      ok.push(ci);
    } else {
      rejected++;
    }
  }
  return { ok, rejected };
}

/** Friend codes for QR / links: base64url(JSON(PublicProfile)) and back (null if malformed). */
export function encodeProfile(p: PublicProfile): string {
  const encoder = new TextEncoder();
  return base64url(encoder.encode(JSON.stringify(p)));
}

export function decodeProfile(s: string): PublicProfile | null {
  try {
    const bytes = base64urlDecode(s);
    const decoder = new TextDecoder('utf-8');
    const jsonStr = decoder.decode(bytes);
    const json = JSON.parse(jsonStr);
    if (
      typeof json.id === 'string' &&
      typeof json.name === 'string' &&
      typeof json.color === 'string' &&
      json.publicKey &&
      typeof json.publicKey.kty === 'string' &&
      typeof json.publicKey.crv === 'string' &&
      typeof json.publicKey.x === 'string' &&
      typeof json.publicKey.y === 'string' &&
      typeof json.publicKey.d !== 'string' // must not have private key
    ) {
      return json as PublicProfile;
    }
    return null;
  } catch (e) {
    return null;
  }
}

/** Base64url encoding (no padding). */
function base64url(arr: ArrayBuffer | Uint8Array): string {
  const bytes = arr instanceof Uint8Array ? arr : new Uint8Array(arr);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]!);
  }
  const base64 = btoa(binary);
  return base64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '');
}

/** Base64url decoding (handles missing padding). */
function base64urlDecode(s: string): Uint8Array<ArrayBuffer> {
  const padded = s + '==='.slice((s.length + 3) % 4);
  const base64 = padded.replace(/-/g, '+').replace(/_/g, '/');
  const binary = atob(base64);
  const bytes = new Uint8Array(new ArrayBuffer(binary.length));
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}