import { rectangularGrid, adjacent, connected } from '../../game-flow/grid.js';

export const GAME_ID='waterline';
export const VERSION='1.0.0';
export const ANCHORS=Object.freeze([2,22]);
export const DEPOT=12;
export const MAX_ROUNDS=5;
export const MAX_AP=3;
export const MAX_SUPPLY=4;
export const ROLES=Object.freeze([
  Object.freeze({id:'scout',label:'Điều hướng',description:'Bước di chuyển đầu tiên mỗi lượt không tốn AP.'}),
  Object.freeze({id:'engineer',label:'Kỹ thuật',description:'Sửa ổn định đầu tiên mỗi lượt giảm thêm 1 hư hỏng.'}),
  Object.freeze({id:'supply',label:'Tiếp vận',description:'Thu hồi vật tư nhận 2 thay vì 1.'})
]);
export function makeBoard(){
  return rectangularGrid(5,5).map(t=>{
    const type=ANCHORS.includes(t.id)?'reservoir':t.id===DEPOT?'depot':'site';
    let stress=type==='site'?1+((t.x+t.y)%2):0;
    if([6,18].includes(t.id))stress=0;
    if([7,17].includes(t.id))stress=2;
    if([11,13].includes(t.id))stress=1;
    return {...t,type,stress};
  });
}
export const countStable=state=>state.tiles.filter(t=>t.type==='site'&&t.stress===0).length;
export const routeReady=state=>connected(state.tiles,ANCHORS[0],ANCHORS[1],t=>t.stress===0);
export const winReady=state=>countStable(state)>=state.goal&&routeReady(state);
export const activeCrew=state=>state.crews[state.turnIndex];
export const reachable=(state,actor,t)=>t.id===actor.position||adjacent(state.tiles,actor.position,t.id);
export const roleLabel=id=>ROLES.find(role=>role.id===id)?.label??'Chưa chọn';
export const actionDefs=Object.freeze([
  Object.freeze({kind:'MOVE',label:'Di chuyển',description:'Chọn một ô kề cạnh để di chuyển.',target:'cell'}),
  Object.freeze({kind:'REPAIR',label:'Sửa ổn định',description:'Giảm 1 hư hỏng ở ô dự án trong tầm.',target:'cell'}),
  Object.freeze({kind:'PUMP',label:'Bơm thử nghiệm',description:'Giảm ngẫu nhiên 0, 2 hoặc 3 hư hỏng. Kết quả cơ sở giữ nguyên khi hoàn tác.',target:'cell'}),
  Object.freeze({kind:'RECOVER',label:'Thu hồi vật tư',description:'Thu hồi vật tư tại trạm hoặc ô không hư hỏng nặng.',target:'none'}),
  Object.freeze({kind:'UNDO',label:'Hoàn tác',description:'Quay lại hành động vừa rồi của mình.',target:'none'}),
  Object.freeze({kind:'END_TURN',label:'Kết thúc lượt',description:'Chốt lượt; không thể quay lại sau hành động này.',target:'none'})
]);
export function actionOptions(state,actorId){
  if(state.phase!=='action'||activeCrew(state).id!==actorId)return[];
  const crew=activeCrew(state), loc=state.tiles.find(t=>t.id===crew.position);
  const freeMove=crew.role==='scout'&&!state.roleUsed;
  const specialRepair=crew.role==='engineer'&&!state.roleUsed;
  const move=state.tiles.filter(t=>adjacent(state.tiles,crew.position,t.id)).map(t=>t.id);
  const targets=state.tiles.filter(t=>t.type==='site'&&t.stress>0&&reachable(state,crew,t)).map(t=>t.id);
  return actionDefs.map(def=>{
    let enabled=false, cells=[], ap=0, supplies=0, gain=0;
    switch(def.kind){
      case 'MOVE': ap=freeMove?0:1; enabled=state.ap>=ap; cells=enabled?move:[]; break;
      case 'REPAIR': case 'PUMP': ap=1; supplies=1; enabled=state.ap>=1&&crew.supplies>=1&&targets.length>0; cells=enabled?targets:[]; break;
      case 'RECOVER': ap=1; gain=Math.min(MAX_SUPPLY-crew.supplies,crew.role==='supply'?2:1);
        enabled=state.ap>=1&&gain>0&&loc.stress<=1; break;
      case 'UNDO': enabled=state.undoable>0; break;
      case 'END_TURN': enabled=true; break;
    }
    return {...def,enabled,targets:cells,ap,supplies,gain,
      ...(def.kind==='REPAIR'&&specialRepair?{description:'Ưu thế kỹ thuật: giảm tối đa 2 hư hỏng.'}:{})};
  });
}
