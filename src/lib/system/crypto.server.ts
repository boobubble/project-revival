const encoder = new TextEncoder();
function base64(bytes: Uint8Array) {
  return btoa(String.fromCharCode(...bytes));
}
function bytes(value: string) {
  return Uint8Array.from(atob(value), (c) => c.charCodeAt(0));
}
export function encryptionReady(value: string | undefined): boolean {
  return decodeMasterKey(value) !== null;
}
// Accept two lossless encodings of the same 256-bit key; never derive a key
// from a password, rotate it, or silently trim/repair malformed input.
function decodeMasterKey(value: string | undefined): Uint8Array<ArrayBuffer> | null {
  if (!value) return null;
  if (/^[a-fA-F0-9]{64}$/.test(value))
    return Uint8Array.from(value.match(/.{2}/g) ?? [], (x) => parseInt(x, 16));
  if (!/^[A-Za-z0-9+/]{43}=$/.test(value)) return null;
  try {
    const raw = bytes(value);
    return raw.length === 32 && base64(raw) === value ? raw : null;
  } catch {
    return null;
  }
}
async function key(value: string | undefined) {
  const raw = decodeMasterKey(value);
  if (!raw)
    throw new Error(
      "Configure APP_CONFIG_ENCRYPTION_KEY in hosting settings: 32 random bytes encoded as 64 hexadecimal characters or canonical Base64.",
    );
  return crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt", "decrypt"]);
}
export async function encryptSecret(
  name: string,
  plaintext: string,
  master = process.env["APP_CONFIG_ENCRYPTION_KEY"],
) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encrypted = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: encoder.encode(`yaarzo:v1:${name}`) },
    await key(master),
    encoder.encode(plaintext),
  );
  return { name, ciphertext: base64(new Uint8Array(encrypted)), iv: base64(iv) };
}
export async function decryptSecret(
  record: { name: string; ciphertext: string; iv: string },
  master = process.env["APP_CONFIG_ENCRYPTION_KEY"],
) {
  return new TextDecoder().decode(
    await crypto.subtle.decrypt(
      {
        name: "AES-GCM",
        iv: bytes(record.iv),
        additionalData: encoder.encode(`yaarzo:v1:${record.name}`),
      },
      await key(master),
      bytes(record.ciphertext),
    ),
  );
}
export function maskSecret() {
  return "•••••••• (saved)";
}
