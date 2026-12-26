import { canonicalJson, copyJson } from './codec.js';

const ID = /^[A-Za-z0-9_-]{1,100}$/;
const KIND = /^[A-Z][A-Z0-9_]{0,79}$/;
const validId = value => typeof value === 'string' && ID.test(value);
const validKind = value => typeof value === 'string' && KIND.test(value);
const fail = code => { throw new EngineReject(code); };
export class EngineReject extends Error {
  constructor(code) { super(code); this.name = 'EngineReject'; this.code = validKind(code) ? code : 'ENGINE_FAULT'; }
}

/**
 * Transport-neutral transaction reference. Authority only.
 * Adapter and randomIndex are trusted synchronous, deterministic callbacks.
 * Projected views/receipts, never checkpoint(), may be sent to clients.
 * No game-specific rules or host migration here. checkpoint()/restore() let the
 * authority keep a game across a reload; where it is stored is the caller's business.
 */
export function createEngine({ initialState, adapter, randomIndex }) {
  for (const method of ['validate', 'authorize', 'reduce', 'project']) {
    if (typeof adapter?.[method] !== 'function') throw new TypeError('Missing adapter.' + method);
  }
  if (typeof randomIndex !== 'function') throw new TypeError('Random index provider required');
  let state = copyJson(initialState);
  let revision = 0, undoEpoch = 0;
  let undoStack = [], ledger = new Map();
  const receipts = new Map(), journal = [];
  let dispatching = false;
  function validate(candidate) {
    if (adapter.validate(copyJson(candidate)) !== true) fail('INVARIANT_FAILED');
  }
  validate(state);

  function reject(commandId, code) { return { status: 'rejected', commandId, revision, code }; }
  function commandFrom(raw) {
    const command = copyJson(raw);
    if (!command || Object.keys(command).sort().join(',') !== 'actorId,commandId,expectedRevision,kind,payload' ||
      !validId(command.commandId) || !Number.isSafeInteger(command.expectedRevision) || command.expectedRevision < 0 ||
      !validKind(command.kind) || !(command.actorId === null || validId(command.actorId))) fail('INVALID_COMMAND');
    return command;
  }
  function canSee(event, controllerId) {
    return event.audience.type === 'public' || (event.audience.type === 'controllers' && event.audience.ids.includes(controllerId));
  }
  function normalizeEvent(event, nextRevision, i) {
    if (!event || !validKind(event.kind)) fail('INVALID_EVENT');
    const audience = event.audience;
    if (audience?.type !== 'public' && !(audience?.type === 'controllers' && Array.isArray(audience.ids) &&
      audience.ids.length && audience.ids.every(validId))) fail('INVALID_EVENT_AUDIENCE');
    return copyJson({ id: nextRevision + ':' + i, revision: nextRevision, kind: event.kind, audience, payload: event.payload });
  }
  function publicEvent(event) {
    const { audience, ...view } = event;
    return copyJson(view);
  }
  function commit(context, command, fingerprint, receiptKey) {
    const before = copyJson(state);
    let candidate, nextUndoStack = undoStack.slice(), nextLedger = new Map(ledger), nextEpoch = undoEpoch;
    const events = [], randomRecords = [];
    const nextRevision = revision + 1;

    if (command.kind === 'UNDO') {
      if (context.system) fail('UNDO_FORBIDDEN');
      const top = nextUndoStack.at(-1);
      if (!top) fail('UNDO_BOUNDARY');
      // An adapter may mark the latest step as one the whole table can take back.
      const shared = adapter.undoShared?.({ state: before }) === true;
      if (shared ? command.actorId !== context.controllerId : top.controllerId !== context.controllerId || top.actorId !== command.actorId) fail('UNDO_NOT_OWNER');
      if (typeof adapter.canUndo !== 'function' ||
          adapter.canUndo({ state: before, previousState: copyJson(top.before), context: copyJson(context), command: copyJson(command) }) !== true) fail('UNDO_FORBIDDEN');
      candidate = copyJson(top.before);
      nextUndoStack.pop();
      // Retain every previously committed random outcome and all historical events.
      events.push({ kind: 'UNDONE', audience: { type: 'public' }, payload: { revision: top.revision, ...(shared ? { actorId: context.controllerId } : {}) } });
    } else {
      const draft = copyJson(state);
      const closed = { value: false };
      const sample = (slot, candidates) => {
        if (closed.value) fail('TRANSACTION_CLOSED');
        if (!validId(slot) || !Array.isArray(candidates) || !candidates.length || candidates.length > 100000) fail('INVALID_RANDOM_SLOT');
        const domain = copyJson(candidates);
        const upperBound = domain.length;
        const domainKey = canonicalJson(domain);
        // Only the trusted adapter defines slot identity. An envelope/command ID is never a slot.
        const key = nextEpoch + ':' + slot;
        let record = nextLedger.get(key);
        const reused = !!record;
        if (record) {
          // Candidate-space remapping across undo is not decided: fail closed.
          if (record.domainKey !== domainKey) fail('RANDOM_SCOPE_CONFLICT');
        } else {
          const index = randomIndex({ epoch: nextEpoch, slot, upperBound });
          if (!Number.isSafeInteger(index) || index < 0 || index >= upperBound) fail('BAD_RANDOM_PROVIDER');
          record = { epoch: nextEpoch, slot, upperBound, domainKey, index, outcome: domain[index] };
          nextLedger.set(key, record);
        }
        randomRecords.push({ ...record, reused });
        return copyJson(record.outcome);
      };
      let result;
      try {
        result = adapter.reduce({
          state: draft, context: copyJson(context), command: copyJson(command),
          sample,
          emit(event) { if (closed.value) fail('TRANSACTION_CLOSED'); events.push(copyJson(event)); },
          reject: fail
        });
      } finally { closed.value = true; }

      if (!result || !['allow', 'lock'].includes(result.undo)) fail('UNDO_POLICY_REQUIRED');
      if (context.system && result.undo !== 'lock') fail('SYSTEM_UNDO_POLICY_REQUIRED');
      candidate = copyJson(result.state);
      if (result.undo === 'lock') {
        nextUndoStack = [];
        nextEpoch++;
      } else {
        nextUndoStack.push({ revision: nextRevision, controllerId: context.controllerId, actorId: command.actorId, before });
      }
    }

    validate(candidate);
    const normalized = events.map((event, i) => normalizeEvent(event, nextRevision, i));
    const receipt = { status: 'committed', commandId: command.commandId, revision: nextRevision };
    const record = copyJson({
      revision: nextRevision, context, command, events: normalized, randomRecords,
      undoEpoch: nextEpoch, receipt
    });
    // Nothing mutates authoritative data before all validation/serialization succeeds.
    state = candidate;
    revision = nextRevision;
    undoStack = nextUndoStack;
    ledger = nextLedger;
    undoEpoch = nextEpoch;
    journal.push(record);
    receipts.set(receiptKey, { fingerprint, receipt });
    return copyJson(receipt);
  }

  function process(context, raw) {
    if (dispatching) return reject(null, 'TRANSACTION_BUSY');
    let command;
    dispatching = true;
    try {
      command = commandFrom(raw);
      if ((!context.system && !validId(context.controllerId)) || (context.system ? command.actorId !== null : command.actorId === null)) fail('INVALID_CONTEXT');
      const key = (context.system ? 'system:' : 'controller:' + context.controllerId + ':') + command.commandId;
      const fingerprint = canonicalJson(command);
      // An identical retry returns the original receipt even if its revision is now stale.
      const previous = receipts.get(key);
      if (previous) {
        if (previous.fingerprint !== fingerprint) fail('COMMAND_ID_CONFLICT');
        return copyJson(previous.receipt);
      }
      if (command.expectedRevision !== revision) fail('STALE_REVISION');
      const allowed = adapter.authorize({ state: copyJson(state), context: copyJson(context), command: copyJson(command) });
      if (allowed !== true) fail('NOT_AUTHORIZED');
      return commit(context, command, fingerprint, key);
    } catch (error) {
      return reject(command?.commandId ?? null, error instanceof EngineReject ? error.code :
        error instanceof TypeError && !command ? 'INVALID_COMMAND' : 'ENGINE_FAULT');
    } finally { dispatching = false; }
  }

  return Object.freeze({
    dispatch(controllerId, command) { return process({ controllerId, system: false }, command); },
    // Expose solely on trusted coordinator, never on a room/client command endpoint.
    advance(command) { return process({ controllerId: null, system: true }, command); },
    view(controllerId) {
      if (!validId(controllerId)) throw new TypeError('Authenticated controller required');
      return { revision, state: copyJson(adapter.project(copyJson(state), controllerId)) };
    },
    history(controllerId, afterRevision = 0) {
      if (!validId(controllerId) || !Number.isSafeInteger(afterRevision) || afterRevision < 0) throw new TypeError('Invalid view request');
      return journal.filter(record => record.revision > afterRevision).flatMap(record =>
        record.events.filter(event => canSee(event, controllerId)).map(publicEvent));
    },
    // The whole game including hidden cards: for the authority's own save, NEVER a client view.
    checkpoint() {
      return copyJson({ revision, state, undoEpoch, undoStack, ledger: [...ledger.values()], journal,
        receipts: [...receipts.entries()] });
    },
    // Only into a new engine built from the same members, settings and seed, before any command.
    restore(raw) {
      if (revision !== 0 || dispatching) throw new TypeError('Engine already in use');
      const saved = copyJson(raw), list = value => Array.isArray(value);
      if (!saved || !Number.isSafeInteger(saved.revision) || saved.revision < 0 || !Number.isSafeInteger(saved.undoEpoch) || saved.undoEpoch < 0 ||
        ![saved.undoStack, saved.ledger, saved.journal, saved.receipts].every(list) || saved.journal.length !== saved.revision ||
        saved.journal.some((record, i) => record.revision !== i + 1)) throw new TypeError('Invalid checkpoint');
      validate(saved.state);
      state = saved.state; revision = saved.revision; undoEpoch = saved.undoEpoch; undoStack = saved.undoStack;
      ledger = new Map(saved.ledger.map(record => [record.epoch + ':' + record.slot, record]));
      journal.push(...saved.journal);
      for (const [key, value] of saved.receipts) receipts.set(key, value);
    }
  });
}
