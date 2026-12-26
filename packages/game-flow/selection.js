import { copyJson } from '../engine/codec.js';

const ID = /^[A-Za-z0-9_-]{1,100}$/;
const id = value => typeof value === 'string' && ID.test(value);
const uniqueIds = values => Array.isArray(values) && values.length > 0 && values.every(id) &&
  new Set(values).size === values.length;
export class FlowError extends Error {
  constructor(code) { super(code); this.name = 'FlowError'; this.code = code; }
}
const fail = code => { throw new FlowError(code); };
const require = (condition, code) => { if (!condition) fail(code); };

// Authority-only, JSON-only primitives. Game adapter owns the phase transitions,
// option generation, visibility policy, transaction and undo boundary.
export function createSealedSelection({ selectionId, participants, allowRevisions = false }) {
  require(id(selectionId) && typeof allowRevisions === 'boolean' && Array.isArray(participants), 'INVALID_SELECTION');
  require(uniqueIds(participants.map(p => p?.actorId)) && participants.every(p => uniqueIds(p?.options)), 'INVALID_SELECTION');
  return {
    selectionId, allowRevisions, phase: 'collecting',
    participants: participants.map(p => ({ actorId: p.actorId, options: [...p.options], selected: null }))
  };
}

export function validateSelection(selection) {
  return !!selection && id(selection.selectionId) && typeof selection.allowRevisions === 'boolean' &&
    ['collecting', 'revealed'].includes(selection.phase) && Array.isArray(selection.participants) &&
    uniqueIds(selection.participants.map(p => p?.actorId)) && selection.participants.every(p =>
      uniqueIds(p.options) && (p.selected === null || p.options.includes(p.selected))) &&
    (selection.phase !== 'revealed' || selection.participants.every(p => p.selected !== null));
}
export function selectionReady(selection) {
  require(validateSelection(selection), 'INVALID_SELECTION');
  return selection.participants.every(p => p.selected !== null);
}
export function submitSealedSelection(selection, { selectionId, actorId, optionId }) {
  require(validateSelection(selection), 'INVALID_SELECTION');
  require(selection.phase === 'collecting' && selection.selectionId === selectionId, 'SELECTION_CLOSED');
  const next = copyJson(selection);
  const row = next.participants.find(p => p.actorId === actorId);
  require(!!row, 'NOT_CHOICE_OWNER');
  require(row.options.includes(optionId), 'INVALID_OPTION');
  require(row.selected === null || selection.allowRevisions, 'ALREADY_SELECTED');
  row.selected = optionId;
  return next;
}
export function revealSealedSelection(selection) {
  require(validateSelection(selection), 'INVALID_SELECTION');
  require(selection.phase === 'collecting', 'SELECTION_CLOSED');
  require(selectionReady(selection), 'SELECTION_INCOMPLETE');
  return { ...copyJson(selection), phase: 'revealed' };
}
export function selectionView(selection, viewerId) {
  require(validateSelection(selection), 'INVALID_SELECTION');
  return {
    selectionId: selection.selectionId, phase: selection.phase, ready: selectionReady(selection),
    participants: selection.participants.map(p => ({
      actorId: p.actorId, status: p.selected === null ? 'waiting' : 'submitted',
      ...(p.actorId === viewerId && selection.phase === 'collecting' ? { options: [...p.options], selected: p.selected } : {}),
      ...(selection.phase === 'revealed' ? { selected: p.selected } : {})
    }))
  };
}

/** Ordered effect queue. Changing order never interrupts an active actor,
 * repeats a completed actor or drops any participant. No effect executes here.
 */
export function createOrderedResolution({ resolutionId, order }) {
  require(id(resolutionId) && uniqueIds(order), 'INVALID_RESOLUTION');
  return {
    resolutionId, order: [...order], active: null, completed: [],
    entries: order.map(actorId => ({ actorId, status: 'waiting' }))
  };
}
export function validateResolution(resolution) {
  if (!resolution || !id(resolution.resolutionId) || !uniqueIds(resolution.order) || !Array.isArray(resolution.entries) ||
    !Array.isArray(resolution.completed) || resolution.entries.length !== resolution.order.length) return false;
  const actors = resolution.entries.map(e => e?.actorId);
  if (!uniqueIds(actors) || !actors.every(actor => resolution.order.includes(actor))) return false;
  if (!resolution.entries.every(e => ['waiting','processing','done'].includes(e.status))) return false;
  const processing = resolution.entries.filter(e => e.status === 'processing');
  const done = resolution.entries.filter(e => e.status === 'done').map(e => e.actorId);
  return (resolution.active === null ? processing.length === 0 :
    processing.length === 1 && processing[0].actorId === resolution.active) &&
    done.length === resolution.completed.length && new Set(resolution.completed).size === done.length &&
    resolution.completed.every(actor => done.includes(actor));
}
export function beginNext(resolution) {
  require(validateResolution(resolution), 'INVALID_RESOLUTION');
  require(resolution.active === null, 'RESOLUTION_BUSY');
  const next = copyJson(resolution);
  const actorId = next.order.find(actor => next.entries.find(e => e.actorId === actor).status === 'waiting');
  if (actorId === undefined) return next;
  next.active = actorId;
  next.entries.find(e => e.actorId === actorId).status = 'processing';
  return next;
}
export function finishActive(resolution, actorId) {
  require(validateResolution(resolution), 'INVALID_RESOLUTION');
  require(resolution.active !== null && resolution.active === actorId, 'RESOLUTION_MISMATCH');
  const next = copyJson(resolution);
  next.entries.find(e => e.actorId === actorId).status = 'done';
  next.completed.push(actorId);
  next.active = null;
  return next;
}
export function reorderResolution(resolution, order) {
  require(validateResolution(resolution), 'INVALID_RESOLUTION');
  require(uniqueIds(order) && order.length === resolution.order.length &&
    order.every(actor => resolution.order.includes(actor)), 'INVALID_ORDER');
  return { ...copyJson(resolution), order: [...order] };
}
export function resolutionDone(resolution) {
  require(validateResolution(resolution), 'INVALID_RESOLUTION');
  return resolution.completed.length === resolution.order.length;
}
export function resolutionView(resolution) {
  require(validateResolution(resolution), 'INVALID_RESOLUTION');
  return { resolutionId: resolution.resolutionId, order: [...resolution.order], active: resolution.active,
    completed: [...resolution.completed], entries: resolution.entries.map(e => ({ ...e })) };
}
