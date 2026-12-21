/**
 * Seguridad y hashing de PIN (SHA-256) con respaldo puro en JavaScript
 * para entornos locales sin crypto.subtle (ej. file:// o contextos no seguros).
 * Nunca almacena ni muestra PINs en texto plano.
 */

const PIN_SALT = 'candyfe-pos-co49::';
export const MAX_PIN_ATTEMPTS = 5;
export const LOCKOUT_DURATION_MS = 30_000;

/**
 * Implementación compacta de SHA-256 en JS puro (UTF-8).
 */
function sha256PureJs(message: string): string {
  const K = [
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ];

  const encoder = new TextEncoder();
  const data = Array.from(encoder.encode(message));
  const bitLen = data.length * 8;
  data.push(0x80);
  while (data.length % 64 !== 56) {
    data.push(0);
  }

  const highBits = Math.floor(bitLen / 0x100000000);
  const lowBits = bitLen >>> 0;
  for (let i = 3; i >= 0; i--) data.push((highBits >>> (i * 8)) & 0xff);
  for (let i = 3; i >= 0; i--) data.push((lowBits >>> (i * 8)) & 0xff);

  let h0 = 0x6a09e667;
  let h1 = 0xbb67ae85;
  let h2 = 0x3c6ef372;
  let h3 = 0xa54ff53a;
  let h4 = 0x510e527f;
  let h5 = 0x9b05688c;
  let h6 = 0x1f83d9ab;
  let h7 = 0x5be0cd19;

  const rotr = (n: number, b: number) => (n >>> b) | (n << (32 - b));
  const w = new Array<number>(64);

  for (let offset = 0; offset < data.length; offset += 64) {
    for (let i = 0; i < 16; i++) {
      w[i] =
        (data[offset + i * 4] << 24) |
        (data[offset + i * 4 + 1] << 16) |
        (data[offset + i * 4 + 2] << 8) |
        data[offset + i * 4 + 3];
    }
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0;
    }

    let a = h0;
    let b = h1;
    let c = h2;
    let d = h3;
    let e = h4;
    let f = h5;
    let g = h6;
    let h = h7;

    for (let i = 0; i < 64; i++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + K[i] + w[i]) | 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) | 0;

      h = g;
      g = f;
      f = e;
      e = (d + temp1) | 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) | 0;
    }

    h0 = (h0 + a) | 0;
    h1 = (h1 + b) | 0;
    h2 = (h2 + c) | 0;
    h3 = (h3 + d) | 0;
    h4 = (h4 + e) | 0;
    h5 = (h5 + f) | 0;
    h6 = (h6 + g) | 0;
    h7 = (h7 + h) | 0;
  }

  return [h0, h1, h2, h3, h4, h5, h6, h7]
    .map((val) => (val >>> 0).toString(16).padStart(8, '0'))
    .join('');
}

/**
 * Calcula de forma síncrona el hash SHA-256 con sal de un PIN numérico.
 */
export function hashPinSync(pin: string): string {
  return sha256PureJs(`${PIN_SALT}${pin.trim()}`);
}

/**
 * Calcula el hash SHA-256 usando Web Crypto API si está disponible;
 * si no (entornos sin crypto.subtle), cae al fallback JS puro (idéntico resultado).
 */
export async function hashPin(pin: string): Promise<string> {
  const salted = `${PIN_SALT}${pin.trim()}`;
  try {
    const subtle = typeof globalThis !== 'undefined' ? globalThis.crypto?.subtle : undefined;
    if (subtle && typeof subtle.digest === 'function') {
      const encoded = new TextEncoder().encode(salted);
      const buffer = await subtle.digest('SHA-256', encoded);
      return Array.from(new Uint8Array(buffer))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
    }
  } catch {
    // Fallback a JS puro si SubtleCrypto falla
  }
  return sha256PureJs(salted);
}

export function isValidPinHash(hash?: string): boolean {
  return typeof hash === 'string' && /^[a-f0-9]{64}$/i.test(hash);
}

export async function verifyPinAgainstHash(pin: string, expectedHash?: string): Promise<boolean> {
  if (!expectedHash || !pin.trim()) return false;
  const computed = await hashPin(pin);
  return computed.toLowerCase() === expectedHash.toLowerCase();
}

export function verifyPinSync(pin: string, expectedHash?: string): boolean {
  if (!expectedHash || !pin.trim()) return false;
  return hashPinSync(pin).toLowerCase() === expectedHash.toLowerCase();
}

export interface PinLockoutState {
  failedAttempts: number;
  lockedUntil: number;
}

export function registerFailedPinAttempt(
  state: PinLockoutState,
  now = Date.now()
): PinLockoutState {
  const nextAttempts = state.failedAttempts + 1;
  if (nextAttempts >= MAX_PIN_ATTEMPTS) {
    return {
      failedAttempts: 0,
      lockedUntil: now + LOCKOUT_DURATION_MS,
    };
  }
  return {
    failedAttempts: nextAttempts,
    lockedUntil: 0,
  };
}

export function getRemainingLockoutSeconds(state: PinLockoutState, now = Date.now()): number {
  if (state.lockedUntil <= now) return 0;
  return Math.ceil((state.lockedUntil - now) / 1000);
}
