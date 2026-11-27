// Generate a unique ID
// Using crypto.randomUUID() for UUID v4
export const generateId = (): string => {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  // Fallback for environments without crypto.randomUUID()
  // This is not as secure but should work for testing
  return `id-${Date.now()}-${Math.random().toString(36).slice(2, 15)}`;
};

// Generate a random node ID for HLC (for testing)
export const generateNodeId = (length: number = 8): string => {
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
  let result = "";
  for (let i = 0; i < length; i++) {
    result += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return result;
};
const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";

/** Random id for documents, ops, devices and spaces: 22 alphanumeric chars (~131 bits). No "-", so safe in HLC node ids. */
export const newId = (): string => {
  const bytes = new Uint8Array(22);
  crypto.getRandomValues(bytes);
  let s = "";
  for (const b of bytes) s += ALPHABET[b % 62];
  return s;
};
