import test from 'node:test';
import assert from 'node:assert/strict';
import { createEngine } from '../packages/engine/index.js';
import { canonicalJson, copyJson } from '../packages/engine/codec.js';
import { createReferenceSeed, createReferenceRandomIndex } from '../packages/engine/reference-rng.node.js';

// Synthetic resource/choice fixture, intentionally not a released game.
const initialState = { value: 7, active: 'a', stage: 'open', secret: { a: 'alpha', b: 'beta' }, choice: null };
const ownership = { a: 'controller-a', b: 'controller-b' };
const adapter = {
  validate: s => Number.isSafeInteger(s.value) && s.value >= 0 && s.value <= 100 &&
    ['a', 'b'].includes(s.active) && ['open', 'closed'].includes(s.stage),
  authorize: ({ state, context, command }) => context.system
    ? ['BOUNDARY'].includes(command.kind)
    : state.stage === 'open' && ownership[command.actorId] === context.controllerId &&
      command.actorId === state.active && ['SPEND', 'RANDOM', 'CHOOSE', 'ANSWER', 'LOCK_CHOICE', 'UNDO', 'INVALID', 'FAULT', 'PASS'].includes(command.kind),
  project: (s, controllerId) => ({
    value: s.value, stage: s.stage, active: s.active,
    secret: s.secret[Object.keys(ownership).find(key => ownership[key] === controllerId)] ?? null,
    choice: s.choice?.owner === controllerId ? s.choice : null
  }),
  canUndo: ({ state }) => state.stage === 'open',
  reduce({ state, context, command, sample, emit, reject }) {
    const publicEvent = (kind, payload) => emit({ kind, audience: { type: 'public' }, payload });
    const privateEvent = (kind, payload) => emit({ kind, audience: { type: 'controllers', ids: [context.controllerId] }, payload });
    let undo = 'allow';
    switch (command.kind) {
      case 'SPEND':
        if (!Number.isSafeInteger(command.payload.amount) || command.payload.amount < 1 || state.value < command.payload.amount) reject('INSUFFICIENT_RESOURCE');
        state.value -= command.payload.amount;
        publicEvent('RESOURCE_SPENT', { amount: command.payload.amount });
        break;
      case 'RANDOM': {
        // Durable logical slot is assigned by the adapter, not by commandId.
        const value = sample('logical-result-1', command.payload.changedDomain ? [4, 5, 7] : [4, 5, 6]);
        state.value += value;
        publicEvent('OUTCOME', { value });
        break;
      }
      case 'CHOOSE':
        if (state.choice) reject('CHOICE_PENDING');
        state.choice = { id: 'choice-1', owner: context.controllerId, options: ['x', 'y'] };
        privateEvent('CHOICE_OPEN', state.choice);
        publicEvent('CHOICE_STATUS', { pending: true });
        break;
      case 'ANSWER':
        if (!state.choice || state.choice.id !== command.payload.id || !state.choice.options.includes(command.payload.option)) reject('CHOICE_MISMATCH');
        state.choice = null;
        privateEvent('CHOICE_ANSWERED', { option: command.payload.option });
        publicEvent('CHOICE_STATUS', { pending: false });
        break;
      case 'LOCK_CHOICE':
        undo = 'lock';
        publicEvent('IRREVERSIBLE_CHOICE_COMMITTED', {});
        break;
      case 'BOUNDARY':
        state.active = 'b';
        undo = 'lock';
        publicEvent('BOUNDARY_ENTERED', {});
        break;
      case 'PASS':
        state.active = 'b';
        publicEvent('ACTOR_CHANGED', {});
        break;
      case 'INVALID':
        sample('invalid-test', [1, 2]);
        state.value = -100;
        publicEvent('INVALID', {});
        break;
      case 'FAULT':
        sample('fault-test', [1, 2]);
        throw new Error('Unexpected reducer fault');
      default: reject('INVALID_ACTION');
    }
    return { state, undo };
  }
};

function fixture(randomIndex = ({ upperBound }) => upperBound - 1) {
  return createEngine({ initialState, adapter, randomIndex });
}
function command(commandId, expectedRevision, kind, payload = {}, actorId = 'a') {
  return { commandId, expectedRevision, actorId, kind, payload };
}
const a = 'controller-a', b = 'controller-b';
function expectCode(receipt, code) { assert.equal(receipt.status, 'rejected'); assert.equal(receipt.code, code); }

test('canonical JSON stable ordering, safe integer and plain JSON constraint', () => {
  assert.equal(canonicalJson({ z: [1, 2], a: { y: true, b: null } }), '{"a":{"b":null,"y":true},"z":[1,2]}');
  for (const value of [NaN, Infinity, 1.2, undefined, new Date(), 1n, [, 1], JSON.parse('{"__proto__":1}')]) assert.throws(() => canonicalJson(value));
  const cycle = {}; cycle.self = cycle;
  assert.throws(() => canonicalJson(cycle));
});

test('commit is atomic, permission checked, stale and invalid command rejected', () => {
  const e = fixture();
  const base = e.checkpoint();
  expectCode(e.dispatch(b, command('a1', 0, 'SPEND', { amount: 1 })), 'NOT_AUTHORIZED');
  expectCode(e.dispatch(a, command('a1', 1, 'SPEND', { amount: 1 })), 'STALE_REVISION');
  expectCode(e.dispatch(a, command('a1', 0, 'SPEND', { amount: 8 })), 'INSUFFICIENT_RESOURCE');
  expectCode(e.dispatch(a, command('a1', 0, 'INVALID')), 'INVARIANT_FAILED');
  expectCode(e.dispatch(a, command('a1', 0, 'FAULT')), 'ENGINE_FAULT');
  expectCode(e.dispatch(a, { ...command('a1', 0, 'SPEND'), system: true }), 'INVALID_COMMAND');
  assert.deepEqual(e.checkpoint(), base);
  const receipt = e.dispatch(a, command('a1', 0, 'SPEND', { amount: 2 }));
  assert.deepEqual(receipt, { status: 'committed', commandId: 'a1', revision: 1 });
  assert.equal(e.view(a).state.value, 5);
  assert.equal(e.history(a)[0].kind, 'RESOURCE_SPENT');
  assert.equal(e.history(a)[0].id, '1:0');
});

test('identical retry gives original receipt; different payload or revision under same ID rejected', () => {
  const e = fixture();
  const original = command('spend-1', 0, 'SPEND', { amount: 1 });
  const result = e.dispatch(a, original);
  e.dispatch(a, command('spend-2', 1, 'SPEND', { amount: 1 }));
  const before = e.checkpoint();
  assert.deepEqual(e.dispatch(a, original), result);
  expectCode(e.dispatch(a, command('spend-1', 0, 'SPEND', { amount: 2 })), 'COMMAND_ID_CONFLICT');
  expectCode(e.dispatch(a, command('spend-1', 2, 'SPEND', { amount: 1 })), 'COMMAND_ID_CONFLICT');
  expectCode(e.dispatch(b, original), 'STALE_REVISION'); // no access to A's receipt
  assert.deepEqual(e.checkpoint(), before);
});

test('undo restores state, appends revision and preserves emitted events and RNG after unrelated action and new command ID', () => {
  let calls = 0;
  const e = fixture(() => { calls++; return 2; });
  e.dispatch(a, command('roll1', 0, 'RANDOM'));
  assert.equal(e.view(a).state.value, 13);
  const undo = e.dispatch(a, command('undo1', 1, 'UNDO'));
  assert.equal(undo.revision, 2);
  assert.equal(e.view(a).state.value, 7);
  assert.equal(e.checkpoint().ledger.length, 1);
  assert.deepEqual(e.history(a).map(event => event.kind), ['OUTCOME', 'UNDONE']);
  e.dispatch(a, command('nonrandom', 2, 'SPEND', { amount: 1 }));
  const retry = e.dispatch(a, command('new-roll-id', 3, 'RANDOM'));
  assert.equal(retry.status, 'committed');
  assert.equal(e.view(a).state.value, 12);
  assert.equal(calls, 1);
  assert.equal(e.checkpoint().journal.at(-1).randomRecords[0].reused, true);
  e.dispatch(a, command('undo2', 4, 'UNDO'));
  const before = e.checkpoint();
  expectCode(e.dispatch(a, command('changed', 5, 'RANDOM', { changedDomain: true })), 'RANDOM_SCOPE_CONFLICT');
  assert.deepEqual(e.checkpoint(), before);
  assert.equal(calls, 1);
  e.dispatch(a, command('undo3', 5, 'UNDO'));
  assert.equal(e.view(a).state.value, 7);
});

test('locked boundary and irreversible choice prevent crossing by undo or direct system impersonation', () => {
  const e = fixture();
  e.dispatch(a, command('s', 0, 'SPEND', { amount: 1 }));
  e.dispatch(a, command('locked', 1, 'LOCK_CHOICE'));
  expectCode(e.dispatch(a, command('u', 2, 'UNDO')), 'UNDO_BOUNDARY');
  e.dispatch(a, command('s2', 2, 'SPEND', { amount: 1 }));
  expectCode(e.dispatch(a, command('malicious', 3, 'BOUNDARY', {}, null)), 'INVALID_CONTEXT');
  const system = e.advance(command('system-1', 3, 'BOUNDARY', {}, null));
  assert.equal(system.status, 'committed');
  assert.equal(e.view(b).state.active, 'b');
  assert.equal(e.checkpoint().undoEpoch, 2);
  expectCode(e.dispatch(b, command('u2', 4, 'UNDO', {}, 'b')), 'UNDO_BOUNDARY');
});

test('owner restriction and private projection/history; choice answers validate and undo restores pending choice', () => {
  const e = fixture();
  e.dispatch(a, command('c', 0, 'CHOOSE'));
  assert.deepEqual(e.view(a).state.choice.options, ['x', 'y']);
  assert.equal(e.view(b).state.choice, null);
  assert.equal(e.view(b).state.secret, 'beta');
  assert.deepEqual(e.history(b).map(x => x.kind), ['CHOICE_STATUS']);
  assert.doesNotMatch(JSON.stringify(e.history(b)), /choice-1|alpha|"x"/);
  expectCode(e.dispatch(a, command('bad', 1, 'ANSWER', { id: 'bad', option: 'x' })), 'CHOICE_MISMATCH');
  e.dispatch(a, command('answer', 1, 'ANSWER', { id: 'choice-1', option: 'x' }));
  assert.equal(e.view(a).state.choice, null);
  e.dispatch(a, command('undo-answer', 2, 'UNDO'));
  assert.equal(e.view(a).state.choice.id, 'choice-1');
  e.dispatch(a, command('pass', 3, 'PASS'));
  expectCode(e.dispatch(b, command('undo-other', 4, 'UNDO', {}, 'b')), 'UNDO_NOT_OWNER');
});

test('same inputs produce equal authority checkpoints; returned data cannot mutate engine', () => {
  const one = fixture(), two = fixture();
  for (const engine of [one, two]) {
    engine.dispatch(a, command('s1', 0, 'SPEND', { amount: 2 }));
    engine.dispatch(a, command('r1', 1, 'RANDOM'));
    engine.dispatch(a, command('u1', 2, 'UNDO'));
    engine.dispatch(a, command('r2', 3, 'RANDOM'));
  }
  assert.equal(canonicalJson(one.checkpoint()), canonicalJson(two.checkpoint()));
  const saved = one.checkpoint(); saved.state.value = 0; saved.ledger.length = 0;
  const view = one.view(a); view.state.value = 0;
  assert.equal(one.view(a).state.value, 11);
  assert.equal(one.checkpoint().ledger.length, 1);
});

test('reference seed provider is deterministic, independent of order and matches independent HMAC vector', () => {
  const seed = '01'.repeat(32);
  const provider = createReferenceRandomIndex(seed);
  const input = { epoch: 2, slot: 'event_5', upperBound: 37 };
  // Independently calculated with .NET HMACSHA256: u32=739742458; u32 mod 37=15.
  assert.equal(provider(input), 15);
  assert.equal(provider({ epoch: 0, slot: 'single', upperBound: 1 }), 0);
  for (let i = 0; i < 100; i++) {
    const bound = i + 2;
    const result = provider({ epoch: 0, slot: 'other_' + i, upperBound: bound });
    assert.ok(result >= 0 && result < bound);
  }
  assert.equal(provider(input), 15);
  assert.equal(createReferenceRandomIndex(seed)(input), 15);
  assert.match(createReferenceSeed(), /^[0-9a-f]{64}$/);
  assert.throws(() => createReferenceRandomIndex('bad'));
  assert.throws(() => provider({ ...input, upperBound: 0 }));
});

test('invalid RNG and invalid event cause complete rejection before any commit', () => {
  const badRng = fixture(() => 10);
  const before = badRng.checkpoint();
  expectCode(badRng.dispatch(a, command('sample', 0, 'RANDOM')), 'BAD_RANDOM_PROVIDER');
  assert.deepEqual(badRng.checkpoint(), before);
  const emitBad = createEngine({ initialState, randomIndex: () => 0,
    adapter: { ...adapter, reduce({ state, sample, emit }) {
      state.value += sample('slot', [1, 2]);
      emit({ kind: 'OUTCOME', audience: { type: 'controllers', ids: [] }, payload: {} });
      return { state, undo: 'allow' };
    } }
  });
  const original = emitBad.checkpoint();
  expectCode(emitBad.dispatch(a, command('event', 0, 'RANDOM')), 'INVALID_EVENT_AUDIENCE');
  assert.deepEqual(emitBad.checkpoint(), original);
});

test('a copy is what writing the canonical text and reading it back gives, with the same refusals', () => {
  const slow = value => JSON.parse(canonicalJson(value)), shared = { q: 1 }, cycle = {}, extra = [1], hidden = {}, getter = {}, getterItem = [1], hiddenItem = [1];
  cycle.self = cycle; extra.k = 2;
  Object.defineProperty(hidden, 'x', { value: 1 }); Object.defineProperty(getter, 'x', { get: () => 1, enumerable: true });
  Object.defineProperty(getterItem, 0, { get: () => 1, enumerable: true }); Object.defineProperty(hiddenItem, 0, { value: 1, enumerable: false });
  const outcome = (copy, value) => { try { const made = copy(value); return JSON.stringify(made) + Object.is(made, 0) + (made && typeof made === 'object' ? Object.getPrototypeOf(made) === (Array.isArray(made) ? Array : Object).prototype : ''); } catch (error) { return error.constructor.name; } };
  for (const value of [{ b: [1, { z: 1, a: null }], a: 'x', 10: 1, 2: true }, Object.assign(Object.create(null), { b: 1, a: -0 }), { a: shared, b: shared }, [], {}, null, 'x', -0, [[-0]],
    cycle, extra, hidden, getter, getterItem, hiddenItem, [, 1], [undefined], { a: undefined }, 1.5, NaN, 1n, new Date(), new Map(), () => 1, { [Symbol('a')]: 1 }, JSON.parse('{"__proto__":1}'), { constructor: 1 }]) assert.equal(outcome(copyJson, value), outcome(slow, value));
  const source = { list: [{ n: 1 }] }, copy = copyJson(source); copy.list[0].n = 2; assert.equal(source.list[0].n, 1);
});
