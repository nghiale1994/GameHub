import {bindCompanyBoardSetup} from './company-board-setup.js';
import {bindCompanyBoardAbilities} from './company-board-abilities.js';
import {bindCompanyDotwRoster} from './company-roster.js';
import {bindCompanyBaseActions} from './company-base-actions.js';
import {bindCompanyCritters} from './company-critters.js';

/** Production composition boundary for the company-authored board and
 * gameplay. The caller must provide the actual machine domain and exact
 * settings/deck sequence before a room release can be registered. */
export function bindCompanyGameplay({definition,policy,bindings,machineDeckSequence,edition}){
  const board=bindCompanyBoardSetup({definition,policy,edition});
  const skills=bindCompanyBoardAbilities({...board,edition});
  const game=bindCompanyBaseActions({edition,...bindCompanyDotwRoster({...skills,bindings:{...bindings,initialPlacement:board.initialPlacement},piecesForLeader:board.piecesForLeader,machineDeckSequence,edition})});
  return edition==='critter-moon'?bindCompanyCritters(game):game;
}
