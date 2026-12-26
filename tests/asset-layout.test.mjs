import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { createAssetResolver,validateAssetPack } from '../src/runtime/asset-pack.js';
import { axialBoardLayout } from '../src/runtime/board-layout.js';
import { outputs } from '../scripts/build.mjs';

const packBase=new URL('../src/games/dotw/0.1.0-dev.1/',import.meta.url);
test('approved original asset pack is exact, versioned and excluded from unregistered release output',async()=>{
  const pack=validateAssetPack(JSON.parse(await readFile(new URL('asset-pack.json',packBase),'utf8')));assert.equal(pack.assets.length,63);const r=createAssetResolver(pack,new URL('https://example.invalid/project/games/dotw/0.1.0-dev.1/'));
  for(const a of pack.assets){const bytes=await readFile(new URL(a.file,packBase));assert.equal(createHash('sha256').update(bytes).digest('hex'),a.sha256);assert.equal(bytes.subarray(0,8).toString('hex'),'89504e470d0a1a0a');assert.ok(r.resolve(a.id).url.startsWith('https://example.invalid/project/games/dotw/0.1.0-dev.1/assets/'));}
  assert.throws(()=>r.resolve('unknown'),/Unknown approved asset/);assert.throws(()=>createAssetResolver(pack,'https://example.invalid/a?secret=1'),/Invalid release base/);
  const bad=structuredClone(pack);bad.assets[0].file='../review.png';assert.throws(()=>validateAssetPack(bad),/Invalid approved asset entry/);assert.ok(!outputs.some(x=>x.startsWith('games/dotw/0.1.0-dev.1/')));assert.ok(outputs.includes('runtime/asset-pack.js'));assert.ok(outputs.includes('games/dotw/0.1.0/entry.js'));
});
test('pointy-top axial layout positions negative coordinates, holes and explicit markers without inventing edges',()=>{
  const tiles=[{id:'a',x:-1,y:0},{id:'b',x:0,y:0},{id:'c',x:0,y:1},{id:'d',x:2,y:-1}],geo=axialBoardLayout(tiles,[{id:'marker',from:'a',to:'b'}]);
  const a=geo.tiles[0],b=geo.tiles[1],c=geo.tiles[2];assert.equal(a.top,b.top);assert.ok(a.left<b.left&&c.top>b.top);assert.ok(Math.abs((a.left+b.left)/2-geo.markers[0].left)<1e-9);assert.equal(geo.markers.length,1);assert.equal(geo.markers[0].angle,0);assert.ok(geo.tiles.every(t=>t.left-t.width/2>=-1e-8&&t.left+t.width/2<=100+1e-8&&t.top-t.height/2>=-1e-8&&t.top+t.height/2<=100+1e-8));assert.throws(()=>axialBoardLayout(tiles,[{id:'bad',from:'a',to:'hole'}]),/Invalid projected edge marker/);
});
