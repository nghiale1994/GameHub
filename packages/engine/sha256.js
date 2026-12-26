/** Small synchronous SHA-256 and HMAC. The room authority runs both in Node and in the
 * host's browser, where the built-in digest is asynchronous only. Checked against Node's own. */
const K = new Uint32Array(64), START = new Uint32Array(8);
{
  const root = (n, p) => { const x = n ** p; return ((x - Math.floor(x)) * 2 ** 32) >>> 0; };
  let count = 0;
  for (let n = 2; count < 64; n++) {
    let prime = true;
    for (let d = 2; d * d <= n; d++) if (n % d === 0) { prime = false; break; }
    if (!prime) continue;
    if (count < 8) START[count] = root(n, 1 / 2);
    K[count++] = root(n, 1 / 3);
  }
}
const bytesOf = value => typeof value === 'string' ? new TextEncoder().encode(value) : value;

export function sha256(value) {
  const data = bytesOf(value), size = Math.ceil((data.length + 9) / 64) * 64;
  const block = new Uint8Array(size), view = new DataView(block.buffer), h = START.slice(), w = new Uint32Array(64);
  block.set(data); block[data.length] = 0x80;
  view.setUint32(size - 8, Math.floor(data.length / 2 ** 29)); view.setUint32(size - 4, (data.length << 3) >>> 0);
  for (let at = 0; at < size; at += 64) {
    for (let i = 0; i < 16; i++) w[i] = view.getUint32(at + i * 4);
    for (let i = 16; i < 64; i++) {
      const a = w[i - 15], b = w[i - 2];
      w[i] = w[i - 16] + w[i - 7] + ((a >>> 7 | a << 25) ^ (a >>> 18 | a << 14) ^ a >>> 3) + ((b >>> 17 | b << 15) ^ (b >>> 19 | b << 13) ^ b >>> 10);
    }
    let [a, b, c, d, e, f, g, z] = h;
    for (let i = 0; i < 64; i++) {
      const t = (z + ((e >>> 6 | e << 26) ^ (e >>> 11 | e << 21) ^ (e >>> 25 | e << 7)) + (e & f ^ ~e & g) + K[i] + w[i]) | 0;
      const u = (((a >>> 2 | a << 30) ^ (a >>> 13 | a << 19) ^ (a >>> 22 | a << 10)) + (a & b ^ a & c ^ b & c)) | 0;
      z = g; g = f; f = e; e = (d + t) | 0; d = c; c = b; b = a; a = (t + u) | 0;
    }
    h[0] += a; h[1] += b; h[2] += c; h[3] += d; h[4] += e; h[5] += f; h[6] += g; h[7] += z;
  }
  const out = new Uint8Array(32), result = new DataView(out.buffer);
  h.forEach((x, i) => result.setUint32(i * 4, x));
  return out;
}

export function hmacSha256(key, message) {
  const data = bytesOf(message), block = new Uint8Array(64);
  block.set(key.length > 64 ? sha256(key) : key);
  const inner = new Uint8Array(64 + data.length), outer = new Uint8Array(96);
  for (let i = 0; i < 64; i++) { inner[i] = block[i] ^ 0x36; outer[i] = block[i] ^ 0x5c; }
  inner.set(data, 64); outer.set(sha256(inner), 64);
  return sha256(outer);
}
export const toHex = bytes => Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
export const fromHex = text => Uint8Array.from(text.match(/../g) ?? [], x => parseInt(x, 16));
export const randomBytes = size => globalThis.crypto.getRandomValues(new Uint8Array(size));
export const randomToken = size => btoa(String.fromCharCode(...randomBytes(size))).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
