import { fromHex, hmacSha256, randomBytes, toHex } from './sha256.js';

/**
 * The same stream in Node and in the host's browser: a saved seed always gives the same game.
 * A stable authority assigned epoch+slot determines an unbiased index.
 * Never send seed or private candidate domains to players.
 */
export const REFERENCE_RNG_ALGORITHM = 'HMAC_SHA256_SLOT_V0';
export const createReferenceSeed = () => toHex(randomBytes(32));

export function createReferenceRandomIndex(seed) {
  if (typeof seed !== 'string' || !/^[0-9a-f]{64}$/.test(seed)) throw new TypeError('Expected 32-byte lowercase hex seed');
  const key = fromHex(seed);
  return ({ epoch, slot, upperBound }) => {
    if (!Number.isSafeInteger(epoch) || epoch < 0 || typeof slot !== 'string' || !/^[A-Za-z0-9_-]{1,100}$/.test(slot) ||
      !Number.isSafeInteger(upperBound) || upperBound < 1 || upperBound > 100000) throw new TypeError('Invalid RNG domain');
    const limit = Math.floor(2 ** 32 / upperBound) * upperBound;
    for (let attempt = 0; attempt < 10000; attempt++) {
      // ASCII fields with unambiguous separators; independent of command ID and call order.
      const message = ['GAMEHUB/RNG/SLOT/V0', epoch, slot, upperBound, attempt].join('|');
      const digest = hmacSha256(key, message), sample = new DataView(digest.buffer).getUint32(0);
      if (sample < limit) return sample % upperBound;
    }
    throw new Error('Reference RNG rejection budget exhausted');
  };
}
