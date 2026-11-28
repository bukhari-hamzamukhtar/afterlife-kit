import { useSyncExternalStore } from "react";
import { createIdentity, decodeProfile, encodeProfile, type Identity, type PublicProfile } from "./identity";

/* This device's identity and its friend list live only on this device (localStorage).
   The private key never goes into the synced op-log. */

const ME = "trail:identity";
const FRIENDS = "trail:friends";
const subs = new Set<() => void>();
const read = <T,>(k: string, d: T): T => {
  try {
    const v = localStorage.getItem(k);
    return v ? (JSON.parse(v) as T) : d;
  } catch {
    return d;
  }
};
let me: Identity | null = read<Identity | null>(ME, null);
let friends: PublicProfile[] = read<PublicProfile[]>(FRIENDS, []);
const emit = () => subs.forEach((f) => f());
const sub = (f: () => void) => {
  subs.add(f);
  return () => {
    subs.delete(f);
  };
};

export const publicOf = (i: Identity): PublicProfile => ({ id: i.id, name: i.name, color: i.color, publicKey: i.publicKey });

export async function makeMe(name: string, color: string) {
  me = await createIdentity(name.trim(), color);
  localStorage.setItem(ME, JSON.stringify(me));
  emit();
  return me;
}

export function useMe(): Identity | null {
  return useSyncExternalStore(sub, () => me, () => null);
}

export function useFriends(): PublicProfile[] {
  return useSyncExternalStore(sub, () => friends, () => friends);
}

export function addFriend(p: PublicProfile): "added" | "self" | "known" {
  if (me && p.id === me.id) return "self";
  if (friends.some((f) => f.id === p.id)) return "known";
  friends = [...friends, p];
  localStorage.setItem(FRIENDS, JSON.stringify(friends));
  emit();
  return "added";
}

export function removeFriend(id: string) {
  friends = friends.filter((f) => f.id !== id);
  localStorage.setItem(FRIENDS, JSON.stringify(friends));
  emit();
}

/** A link that adds me as a friend when opened (also what my QR code contains). */
export function friendLink(p: PublicProfile) {
  const u = new URL(location.origin);
  u.searchParams.set("friend", encodeProfile(p));
  return u.toString();
}

/** Accept a scanned QR / pasted link / raw code. */
export function parseFriend(input: string): PublicProfile | null {
  const s = input.trim();
  try {
    const u = new URL(s);
    const code = u.searchParams.get("friend");
    if (code) return decodeProfile(code);
  } catch {
    /* not a URL */
  }
  return decodeProfile(s);
}

/** On launch: ?friend=<code> in the URL adds that person, then the param is removed. */
export function consumeFriendParam(): PublicProfile | null {
  const u = new URL(location.href);
  const code = u.searchParams.get("friend");
  if (!code) return null;
  u.searchParams.delete("friend");
  history.replaceState(history.state, "", u.toString());
  const p = decodeProfile(code);
  if (p) addFriend(p);
  return p;
}
