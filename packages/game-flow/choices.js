import { copyJson } from '../engine/codec.js';
import { FlowError } from './selection.js';
const ID = /^[A-Za-z0-9_-]{1,100}$/;
const id = value => typeof value === 'string' && ID.test(value);
const fail = code => { throw new FlowError(code); };

// A stack of blocking decisions, not a game effect executor. Adapter opens frames
// and applies outcomes in an engine transaction. No choice can be answered out of order.
export function createChoiceStack() { return []; }
function frameValid(frame) {
  return frame && id(frame.choiceId) && id(frame.ownerId) &&
    (frame.parentId === null || id(frame.parentId)) &&
    Array.isArray(frame.options) && frame.options.length > 0 &&
    frame.options.every(id) && new Set(frame.options).size === frame.options.length;
}
export function validateChoiceStack(stack) {
  return Array.isArray(stack) && stack.every((frame, i) => frameValid(frame) &&
    frame.parentId === (i === 0 ? null : stack[i-1].choiceId)) &&
    new Set(stack.map(f => f.choiceId)).size === stack.length;
}
export function pushChoice(stack, frame) {
  if (!validateChoiceStack(stack) || !frameValid(frame)) fail('INVALID_CHOICE');
  if (stack.some(f => f.choiceId === frame.choiceId) || frame.parentId !== (stack.at(-1)?.choiceId ?? null)) fail('CHOICE_PARENT_MISMATCH');
  return [...copyJson(stack), copyJson(frame)];
}
export function answerTopChoice(stack, { choiceId, actorId, optionId }) {
  if (!validateChoiceStack(stack)) fail('INVALID_CHOICE');
  const top = stack.at(-1);
  if (!top || top.choiceId !== choiceId) fail('CHOICE_MISMATCH');
  if (top.ownerId !== actorId) fail('NOT_CHOICE_OWNER');
  if (!top.options.includes(optionId)) fail('INVALID_OPTION');
  return { stack: copyJson(stack.slice(0,-1)), answered: { choiceId, ownerId: actorId, optionId } };
}
export function choiceStackView(stack, viewerId) {
  if (!validateChoiceStack(stack)) fail('INVALID_CHOICE');
  const top = stack.at(-1);
  if (!top) return null;
  return { choiceId: top.choiceId, ownerId: top.ownerId, depth: stack.length,
    ...(top.ownerId === viewerId ? { options: [...top.options] } : {}) };
}
