/** Reference codec for JSON-only commands and state. No executable data. */
export function canonicalJson(value) {
  const seen = new Set();
  function encode(input) {
    if (input === null || typeof input === 'boolean' || typeof input === 'string') return JSON.stringify(input);
    if (typeof input === 'number' && Number.isSafeInteger(input)) return JSON.stringify(input);
    if (!input || typeof input !== 'object' || seen.has(input)) throw new TypeError('Expected acyclic JSON with safe integers');
    seen.add(input);
    let result;
    if (Array.isArray(input)) {
      if (Object.getPrototypeOf(input) !== Array.prototype || Object.keys(input).length !== input.length || Reflect.ownKeys(input).length !== input.length + 1) throw new TypeError('Sparse or non-JSON array');
      for (let i = 0; i < input.length; i++) if (!Object.hasOwn(Object.getOwnPropertyDescriptor(input, String(i)) ?? {}, 'value')) throw new TypeError('Expected data array');
      result = '[' + Array.from(input, encode).join(',') + ']';
    } else {
      if (![Object.prototype, null].includes(Object.getPrototypeOf(input))) throw new TypeError('Expected plain JSON object');
      const keys = Object.keys(input).sort();
      if (Reflect.ownKeys(input).length !== keys.length || keys.some(key => ['__proto__', 'constructor', 'prototype'].includes(key))) throw new TypeError('Unsafe key');
      result = '{' + keys.map(key => {
        const descriptor = Object.getOwnPropertyDescriptor(input, key);
        if (!Object.hasOwn(descriptor, 'value')) throw new TypeError('Expected data property');
        return JSON.stringify(key) + ':' + encode(descriptor.value);
      }).join(',') + '}';
    }
    seen.delete(input);
    return result;
  }
  return encode(value);
}
export const copyJson = value => JSON.parse(canonicalJson(value));
