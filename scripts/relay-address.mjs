/** Checks a published relay by letting two connections find each other, then writes its
 * address into src/hub/connection.json for the next build.
 *   node scripts/relay-address.mjs https://gamehub-relay.your-name.workers.dev
 *   node scripts/relay-address.mjs            (only checks that an address is set) */
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { randomToken } from '../packages/engine/sha256.js';
import { connectionFile } from './build.mjs';

const file = new URL('../src/hub/connection.json', import.meta.url);
export const relayAddress = text => { const url = new URL(/^[a-z]+:\/\//i.test(text.trim()) ? text.trim() : 'https://' + text.trim()); return url.protocol.replace('http', 'ws') + '//' + url.host; };
export async function checkRelay(relay, origin = 'https://relay-check.github.io', wait = 15000) {
  const room = relay + '/v1/rooms/' + randomToken(16) + '?as=', sockets = [];
  const open = (as, first) => new Promise((resolve, reject) => {
    const ws = new WebSocket(room + as, { headers: { Origin: origin } }), got = []; sockets.push(ws);
    const next = test => new Promise(done => { const look = () => { const hit = got.find(test); if (hit !== undefined) { ws.removeEventListener('message', look); done(hit); } }; ws.addEventListener('message', look); look(); });
    ws.addEventListener('message', event => got.push(event.data));
    ws.onopen = () => { if (first) ws.send(first); resolve({ ws, next }); };
    ws.onerror = () => reject(new Error('The relay did not accept the connection'));
  });
  const talk = async () => {
    const host = await open('host', '!claim ' + randomToken(32)); await host.next(x => x === '!claimed');
    const guest = await open('guest'); await guest.next(x => x === '!host-on');
    guest.ws.send('hello'); const asked = await host.next(x => x.endsWith(' hello'));
    host.ws.send(asked.split(' ')[0] + ' welcome'); await guest.next(x => x === 'welcome');
    const closed = new Promise(resolve => { guest.ws.onclose = event => resolve(event.code); });
    host.ws.send('!end'); if (await closed !== 4004) throw new Error('The relay did not close the room');
  };
  let timer;
  try { await Promise.race([talk(), new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('The relay did not answer in time')), wait); })]); }
  finally { clearTimeout(timer); for (const ws of sockets) ws.close(); }
}
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const text = process.argv[2];
  try {
    if (text) {
      const relay = relayAddress(text), bytes = connectionFile(relay);
      await checkRelay(relay); await writeFile(file, bytes);
      console.log('Relay works. Address saved in src/hub/connection.json: ' + relay);
    } else {
      const { relay } = JSON.parse(await readFile(file, 'utf8'));
      if (!relay?.startsWith('wss://')) throw new Error('No relay address in src/hub/connection.json. Run deploy.cmd first.');
      console.log('Relay address: ' + relay);
    }
  } catch (error) { console.error(error.message); process.exitCode = 1; }
}
