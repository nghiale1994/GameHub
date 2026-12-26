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
const unsafeKeys = new Set(['__proto__', 'constructor', 'prototype']);
/** The same result and the same refusals as JSON.parse(canonicalJson(value)), without the
 * text in between: the authority copies its whole state for every offer it computes. */
export function copyJson(value) {
  const open = new Set();
  function copy(input) {
    if (input === null || typeof input === 'boolean' || typeof input === 'string') return input;
    if (typeof input === 'number' && Number.isSafeInteger(input)) return input === 0 ? 0 : input;
    if (!input || typeof input !== 'object' || open.has(input)) throw new TypeError('Expected acyclic JSON with safe integers');
    open.add(input);
    const prototype = Object.getPrototypeOf(input), names = Reflect.ownKeys(input);
    let result;
    if (Array.isArray(input)) {
      const length = input.length;
      if (prototype !== Array.prototype || names.length !== length + 1) throw new TypeError('Sparse or non-JSON array');
      result = new Array(length);
      for (let i = 0; i < length; i++) {
        const own = Object.getOwnPropertyDescriptor(input, i);
        if (!own || !own.enumerable) throw new TypeError('Sparse or non-JSON array');
        if (own.get || own.set || !Object.hasOwn(own, 'value')) throw new TypeError('Expected data array');
        result[i] = copy(own.value);
      }
    } else {
      if (prototype !== Object.prototype && prototype !== null) throw new TypeError('Expected plain JSON object');
      for (const name of names) if (typeof name !== 'string' || unsafeKeys.has(name)) throw new TypeError('Unsafe key');
      if (names.length > 1) names.sort();
      result = {};
      for (const name of names) {
        const own = Object.getOwnPropertyDescriptor(input, name);
        if (!own.enumerable) throw new TypeError('Unsafe key');
        if (!Object.hasOwn(own, 'value')) throw new TypeError('Expected data property');
        result[name] = copy(own.value);
      }
    }
    open.delete(input);
    return result;
  }
  return copy(value);
}
