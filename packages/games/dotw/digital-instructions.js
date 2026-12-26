import { copyJson } from '../../engine/codec.js';
import { passiveTriggerProvider } from './passive-sources.js';

// Digital interaction amendments approved in D04. The caller supplies the
// authored eligibility provider and effect program. No board, card, machine
// deck, or underlying domain rule is defined here.
export function dotwBuildOrder({provider,program,args}){
  return copyJson({op:'choose-order',provider,program,empty:'skip',target:'tile',
    prompt:'Chọn ô xây tiếp theo',
    warning:'Không thể quay lại sau khi chốt ô xây nhà máy',
    ...(args===undefined?{}:{args})});
}

// Authority chooses from the entire supplied hand zone, never via a player
// answer or client-supplied card ID. The destination/empty-hand consequence
// must be provided by the domain. The explicit event policy controls visibility.
export function dotwRandomHandTransfer({from,to,empty}){
  return copyJson({op:'apply',handler:'card-random',args:{from,to,empty,announce:true}});
}

// Mandatory passive effects triggered at an authored timing point. The program
// list must exactly match all passive bindings for that event. Any actual
// target/other-player choice belongs inside their child programs.
export function dotwMandatoryPassiveTrigger({event,programs,affectedActorId={$ref:'binding.actorId'}}){
  return copyJson({op:'trigger',provider:passiveTriggerProvider,programs,order:'live',missing:'skip',visibility:'public',args:{event,affectedActorId}});
}
