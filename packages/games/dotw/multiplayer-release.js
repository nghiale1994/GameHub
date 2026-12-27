import { copyJson } from '../../engine/codec.js';
import { createReferenceRandomIndex,createReferenceSeed } from '../../engine/reference-rng.js';
import { RuleError } from '../../rule-engine/index.js';
import { createDotwMultiplayerAuthority } from './multiplayer-authority.js';

// Check the exact composition the author supplies, not just the lobby option.
// Neither a deck size nor a sampling/selection rule is inferred here.
export function validateDifficulty(configuration,settings){
  const {definition:d,difficulty}=configuration??{};
  const need=(ok,code)=>{if(!ok)throw new RuleError(code);};
  need(difficulty&&Object.keys(difficulty).sort().join(',')==='hardCards,zone'&&typeof difficulty.zone==='string'&&Array.isArray(difficulty.hardCards)&&difficulty.hardCards.length>0&&new Set(difficulty.hardCards).size===difficulty.hardCards.length&&difficulty.hardCards.every(c=>typeof c==='string'),'INVALID_DOTW_DIFFICULTY_BINDING');
  const shared=d?.setup?.shared,lane=Array.isArray(d?.deckSequences)?d.deckSequences.find(x=>x?.source===difficulty.zone):null,zone=Array.isArray(shared?.zones)?shared.zones.find(z=>z?.id===difficulty.zone):null,discard=Array.isArray(shared?.zones)?shared.zones.find(z=>z?.id===lane?.discard):null;
  need(lane&&zone?.visibility==='count'&&Array.isArray(discard?.cards)&&discard.cards.length===0&&Array.isArray(lane.cardDefinitions)&&difficulty.hardCards.every(c=>lane.cardDefinitions.includes(c))&&Array.isArray(zone.cards)&&zone.cards.every(c=>lane.cardDefinitions.includes(c.definitionId)&&Number.isSafeInteger(c.count)&&c.count>0)&&Array.isArray(shared.deals)&&shared.deals.every(d=>![difficulty.zone,lane.discard].includes(d.from)&&![difficulty.zone,lane.discard].includes(d.to)),'INVALID_DOTW_DIFFICULTY_BINDING');
  const hard=zone.cards.filter(c=>difficulty.hardCards.includes(c.definitionId)).reduce((n,c)=>n+c.count,0);
  need(hard===settings.hardMachineCards,'DOTW_DIFFICULTY_MISMATCH');
}

export function requireRoomSettings(settings){
  if(!settings||Object.keys(settings).join(',')!=='hardMachineCards'||!Number.isSafeInteger(settings.hardMachineCards)||settings.hardMachineCards<0||settings.hardMachineCards>7)throw new RuleError('INVALID_DOTW_ROOM_SETTINGS');
}

// Server-only composition. The author must supply a complete, independent
// domain configuration for each permitted setting. No default deck recipe.
export function createDotwMultiplayerRelease({version,domainForSettings}){
  if(typeof version!=='string'||!/^\d+\.\d+\.\d+$/.test(version)||typeof domainForSettings!=='function')throw new RuleError('INVALID_DOTW_RELEASE');
  return Object.freeze({gameId:'dotw',modeId:'multiplayer',version,
    createEngine({members,settings,edition,randomIndex=createReferenceRandomIndex(createReferenceSeed())}){
      if(!Array.isArray(members)||members.length<2||members.length>4)throw new RuleError('INVALID_DOTW_ROOM_SETTINGS');
      requireRoomSettings(settings);
      const configuration=domainForSettings(copyJson(settings),randomIndex,edition??undefined);
      if(configuration?.definition?.version!==version)throw new RuleError('INVALID_DOTW_RELEASE_VERSION');
      validateDifficulty(configuration,settings);
      return createDotwMultiplayerAuthority(configuration).createEngine({members,settings,randomIndex});
    }
  });
}
