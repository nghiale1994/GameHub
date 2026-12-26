import { createEngine } from '../../../packages/engine/index.js';
import { createReferenceRandomIndex, createReferenceSeed } from '../../../packages/engine/reference-rng.node.js';

import {
  createSealedSelection, validateSelection, selectionReady, submitSealedSelection,
  revealSealedSelection, selectionView, createOrderedResolution, validateResolution,
  beginNext, finishActive, resolutionDone, resolutionView, FlowError
} from '../../../packages/game-flow/selection.js';

export const scenarioGame = {
  id: 'signal-grid', title: 'Signal Grid - Multiplayer Lab',
  description: 'Kích hoạt các trạm tín hiệu và cùng nhau đạt mục tiêu trong 4 lượt. Kịch bản kiểm thử nguyên bản, không phải DOTW.',
  status: 'available',
  modes: [{ id: 'multiplayer', label: 'Multiplayer - Lab', availability: 'available', minPlayers: 2, maxPlayers: 2 }]
};
export const scenarioPolicy = { gameId: scenarioGame.id, modeId: 'multiplayer', settings: [] };
export const scenarioVersion = '0.2.0-lab';
export const scenarioEntry = 'games/' + scenarioGame.id + '/' + scenarioVersion + '/entry.js';
export const scenarioManifest = { schemaVersion: 1, releases: [
  { gameId: scenarioGame.id, version: scenarioVersion, entry: scenarioEntry, files: [scenarioEntry] }
] };

export function createSignalGrid({ members, randomIndex = createReferenceRandomIndex(createReferenceSeed()) }) {
  if (members.length !== 2 || new Set(members.map(m => m.id)).size !== 2) throw new Error('Signal Grid requires two distinct seats');
  const players = members.map(m => ({ id: m.id, name: m.displayName }));
  const options = Array.from({length:9}, (_,i) => 'node-' + i);
  const initialState = {
    selection: createSealedSelection({
      selectionId: 'calibration', participants: players.map(p => ({actorId:p.id,options})),
      allowRevisions: true
    }),
    resolution: null, calibration: [],
    players, nodes: Array(9).fill(null), signal: 0, target: 12,
    turn: 1, maxTurns: 4, remaining: 2, randomUsed: 0, outcome: 'setup', undoable: 0
  };
  const activePlayer = s => s.players[(s.turn - 1) % s.players.length].id;
  function validate(state) {
    return state.players.length === 2 && state.nodes.length === 9 &&
      state.nodes.every((n, i) => n === null || (n.cell === i && [0,1,2,3,4].includes(n.value) && players.some(p => p.id === n.owner))) &&
      state.signal === state.nodes.reduce((sum, n) => sum + (n?.value ?? 0), 0) &&
      Number.isInteger(state.turn) && state.turn >= 1 && state.turn <= state.maxTurns &&
      Number.isInteger(state.remaining) && state.remaining >= 0 && state.remaining <= 2 &&
      Number.isInteger(state.randomUsed) && state.randomUsed >= 0 && state.randomUsed <= 2 &&
      Number.isInteger(state.undoable) && state.undoable >= 0 && state.undoable <= 2 &&
      ['setup','playing','won','lost'].includes(state.outcome) &&
      validateSelection(state.selection) && (
        state.outcome === 'setup' ?
          state.selection.phase === 'collecting' && !selectionReady(state.selection) &&
          state.resolution === null && state.calibration.length === 0 :
          state.selection.phase === 'revealed' && validateResolution(state.resolution) &&
          resolutionDone(state.resolution) && state.calibration.length === players.length &&
          players.every(p => state.calibration.some(c => c.actorId === p.id &&
            Number.isInteger(c.cell) && c.cell >= 0 && c.cell < 9))
      ) &&
      (state.outcome !== 'won' || state.signal >= state.target);
  }
  const adapter = {
    validate,
    authorize({ state, context, command }) {
      if (context.system || command.actorId !== context.controllerId || !players.some(p => p.id === context.controllerId)) return false;
      if (state.outcome === 'setup') return command.kind === 'SELECT_CALIBRATION';
      return state.outcome === 'playing' && command.actorId === activePlayer(state) &&
        ['STEADY','PULSE','END_TURN','UNDO'].includes(command.kind);
    },
    project(state, controllerId) {
      if (!players.some(p => p.id === controllerId)) throw new Error('Unknown seat');
      const { selection, resolution, ...publicState } = state;
      return { ...publicState, selection: selectionView(selection, controllerId),
        resolution: resolution === null ? null : resolutionView(resolution),
        activePlayerId: state.outcome === 'setup' ? null : activePlayer(state), yourSeatId: controllerId };
    },
    canUndo({ state }) { return state.outcome === 'playing' && state.undoable > 0; },
    reduce({ state, context, command, sample, emit, reject }) {
      const event = (kind, payload) => emit({ kind, audience: { type: 'public' }, payload });
      if (command.kind === 'SELECT_CALIBRATION') {
        const payload = command.payload;
        if (!payload || Object.keys(payload).sort().join(',') !== 'optionId,selectionId') reject('INVALID_PAYLOAD');
        try {
          state.selection = submitSealedSelection(state.selection, { ...payload, actorId: context.controllerId });
          event('SETUP_SELECTION_SUBMITTED', { actorId: context.controllerId });
          emit({ kind: 'SETUP_PRIVATE_SELECTION', audience: { type: 'controllers', ids: [context.controllerId] },
            payload: { optionId: payload.optionId } });
          if (selectionReady(state.selection)) {
            state.selection = revealSealedSelection(state.selection);
            event('SETUP_REVEALED', { order: players.map(p => p.id) });
            state.resolution = createOrderedResolution({ resolutionId: 'calibration-resolution', order: players.map(p => p.id) });
            // Ordered atomic setup; presentation events give each automatic effect its own beat.
            while (!resolutionDone(state.resolution)) {
              state.resolution = beginNext(state.resolution);
              const actorId = state.resolution.active;
              event('RESOLUTION_STARTED', { actorId });
              const cell = Number(state.selection.participants.find(p => p.actorId === actorId).selected.slice(5));
              state.calibration.push({ actorId, cell });
              event('CALIBRATION_ASSIGNED', { actorId, cell });
              state.resolution = finishActive(state.resolution, actorId);
              event('RESOLUTION_COMPLETED', { actorId });
            }
            state.outcome = 'playing';
            event('SETUP_COMPLETED', {});
            event('TURN_STARTED', { turn: state.turn, player: activePlayer(state) });
          }
          return { state, undo: 'lock' };
        } catch (error) {
          if (error instanceof FlowError) reject(error.code);
          throw error;
        }
      }
      if (command.kind === 'END_TURN') {
        if (!command.payload || Object.keys(command.payload).length !== 0) reject('INVALID_PAYLOAD');
        state.undoable = 0;
        event('TURN_ENDED', { turn: state.turn, by: context.controllerId });
        if (state.signal >= state.target || state.turn === state.maxTurns) {
          state.outcome = state.signal >= state.target ? 'won' : 'lost';
          event('GAME_ENDED', { outcome: state.outcome, signal: state.signal });
        } else {
          state.turn++; state.remaining = 2; state.randomUsed = 0;
          event('TURN_STARTED', { turn: state.turn, player: activePlayer(state) });
        }
        return { state, undo: 'lock' };
      }
      const cell = command.payload?.cell;
      if (!Number.isSafeInteger(cell) || cell < 0 || cell >= 9 || Object.keys(command.payload).length !== 1) reject('INVALID_CELL');
      if (state.remaining <= 0) reject('NO_ACTIONS');
      if (state.nodes[cell] !== null) reject('CELL_OCCUPIED');
      const baseValue = command.kind === 'PULSE' ? sample('pulse_' + state.randomUsed++, [0, 2, 3]) : 1;
      if (command.kind === 'PULSE') event('PULSE_RESOLVED', { cell, value: baseValue });
      const bonus = state.calibration.some(c => c.actorId === context.controllerId && c.cell === cell) ? 1 : 0;
      const value = baseValue + bonus;
      if (bonus) event('CALIBRATION_BONUS', { actorId: context.controllerId, cell, value: bonus });
      state.nodes[cell] = { cell, owner: context.controllerId, value };
      state.signal += value;
      state.remaining--; state.undoable++;
      event('NODE_ACTIVATED', { cell, value, by: context.controllerId, action: command.kind });
      return { state, undo: 'allow' };
    }
  };
  return createEngine({ initialState, adapter, randomIndex });
}
export const scenarioRelease = { gameId: scenarioGame.id, modeId: 'multiplayer', version: scenarioVersion, createEngine: createSignalGrid };
