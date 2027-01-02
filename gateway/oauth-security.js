// OAuth 2.1 security primitives for the AI Space Login Bridge.
// These helpers do not create an authorization server or issue tokens by themselves.
// Callers must still enforce D1 atomicity, client/owner binding, expiry and consent.
const encoder = new TextEncoder();
const ALLOWED_SCOPES = new Set([
  "workspace:read",
  "tasks:propose",
  "tools:read",
  "tools:execute",
  "offline_access"
]);

function toBase64Url(bytes) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function fromBase64Url(value) {
  if (typeof value !== "string" || !/^[A-Za-z0-9_-]+$/.test(value)) {
    throw new TypeError("Expected an unpadded base64url value.");
  }
  const base64 = value.replace(/-/g, "+").replace(/_/g, "/");
  const padded = base64 + "=".repeat((4 - base64.length % 4) % 4);
  const binary = atob(padded);
  return Uint8Array.from(binary, character => character.charCodeAt(0));
}

export function generateOpaqueSecret(byteLength = 32, cryptoImpl = globalThis.crypto) {
  if (!Number.isInteger(byteLength) || byteLength < 32 || byteLength > 64) {
    throw new RangeError("Secret length must be between 32 and 64 bytes.");
  }
  if (!cryptoImpl?.getRandomValues) throw new Error("A cryptographically secure random source is required.");
  const bytes = new Uint8Array(byteLength);
  cryptoImpl.getRandomValues(bytes);
  return toBase64Url(bytes);
}

export async function sha256Base64Url(value, cryptoImpl = globalThis.crypto) {
  if (typeof value !== "string" || !cryptoImpl?.subtle?.digest) {
    throw new TypeError("A string and WebCrypto SHA-256 implementation are required.");
  }
  const digest = await cryptoImpl.subtle.digest("SHA-256", encoder.encode(value));
  return toBase64Url(new Uint8Array(digest));
}

export async function hashOpaqueSecret(secret, cryptoImpl = globalThis.crypto) {
  if (typeof secret !== "string" || secret.length < 32 || secret.length > 256) {
    throw new TypeError("Opaque secret has an invalid length.");
  }
  return sha256Base64Url(secret, cryptoImpl);
}

export async function verifyPkceS256(verifier, challenge, cryptoImpl = globalThis.crypto) {
  if (typeof verifier !== "string" || verifier.length < 43 || verifier.length > 128 ||
      !/^[A-Za-z0-9._~-]+$/.test(verifier)) return false;
  if (typeof challenge !== "string" || !/^[A-Za-z0-9_-]{43}$/.test(challenge)) return false;
  const expected = fromBase64Url(await sha256Base64Url(verifier, cryptoImpl));
  const actual = fromBase64Url(challenge);
  if (expected.length !== actual.length) return false;
  let difference = 0;
  for (let i = 0; i < expected.length; i++) difference |= expected[i] ^ actual[i];
  return difference === 0;
}

export function validateRedirectUri(candidate, registeredUris) {
  if (typeof candidate !== "string" || !Array.isArray(registeredUris) ||
      !registeredUris.includes(candidate)) return false;
  try {
    const uri = new URL(candidate);
    if (uri.username || uri.password || uri.hash) return false;
    if (uri.protocol === "https:") return true;
    const host = uri.hostname.toLowerCase();
    return uri.protocol === "http:" &&
      (host === "localhost" || host === "127.0.0.1" || host === "[::1]");
  } catch {
    return false;
  }
}

export function normalizeRequestedScopes(value) {
  const scopes = Array.isArray(value)
    ? value
    : typeof value === "string" ? value.trim().split(/\s+/).filter(Boolean) : null;
  if (!scopes || scopes.length === 0 || scopes.some(scope => !ALLOWED_SCOPES.has(scope))) {
    throw new TypeError("One or more requested scopes are not allowed.");
  }
  return [...new Set(scopes)].sort();
}

export function isAllowedResource(candidate, canonicalResource) {
  if (typeof candidate !== "string" || typeof canonicalResource !== "string") return false;
  try {
    const actual = new URL(candidate);
    const expected = new URL(canonicalResource);
    return actual.href === expected.href &&
      actual.protocol === "https:" &&
      !actual.username && !actual.password && !actual.hash;
  } catch {
    return false;
  }
}

export const LOGIN_BRIDGE_SCOPES = Object.freeze([...ALLOWED_SCOPES]);
