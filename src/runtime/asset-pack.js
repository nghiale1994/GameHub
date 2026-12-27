const id=x=>typeof x==='string'&&/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(x)&&x.length<=100;
const exact=(x,keys)=>x!==null&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).sort().join(',')===keys;
export function validateAssetPack(pack){
  if(!exact(pack,'approvalVersion,assets,packId,schemaVersion,version')||pack.schemaVersion!==1||!id(pack.packId)||typeof pack.version!=='string'||!/^\d+\.\d+\.\d+(?:-[a-z0-9]+(?:[.-][a-z0-9]+)*)?$/.test(pack.version)||!id(pack.approvalVersion)||!Array.isArray(pack.assets)||!pack.assets.length||pack.assets.length>4096)throw new TypeError('Invalid asset pack');
  const ids=new Set();for(const a of pack.assets){if(!exact(a,'file,id,sha256')||!id(a.id)||ids.has(a.id)||a.file!==`assets/${a.id}.png`||typeof a.sha256!=='string'||! /^[a-f0-9]{64}$/.test(a.sha256))throw new TypeError('Invalid approved asset entry');ids.add(a.id);}return pack;
}
/** Asset IDs, no guessed paths or fallbacks to review history. base is the
 * release directory (URL ending in slash), not a URL supplied by a player.
 * The address names the picture's own hash, which is what lets sw.js keep it. */
export function createAssetResolver(pack,base){
  validateAssetPack(pack);const url=new URL(base);if(!['http:','https:','file:'].includes(url.protocol)||!url.pathname.endsWith('/')||url.search||url.hash||url.username||url.password)throw new TypeError('Invalid release base');
  const table=new Map(pack.assets.map(a=>[a.id,Object.freeze({...a})]));
  return Object.freeze({ids:Object.freeze([...table.keys()]),resolve(assetId){const a=table.get(assetId);if(!a)throw new TypeError('Unknown approved asset: '+assetId);return {...a,url:new URL(a.file+'?v='+a.sha256.slice(0,10),url).href};}});
}
