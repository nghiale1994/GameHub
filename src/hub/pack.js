/** A room's save as short text: gzip, then base64. */
async function through(bytes, stream) { return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer()); }
export async function pack(value) {
  const bytes = await through(new TextEncoder().encode(JSON.stringify(value)), new CompressionStream('gzip'));
  let text = ''; for (let i = 0; i < bytes.length; i += 8192) text += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(text);
}
export const unpack = async text => JSON.parse(new TextDecoder().decode(await through(Uint8Array.from(atob(text), c => c.charCodeAt(0)), new DecompressionStream('gzip'))));
