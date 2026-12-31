import {kindCapacity,placedKind,placePin,normalizePinboardState,pinUnitBonuses,PIN_STATS,PIN_EFFECT_PER_PIN,STICKER_PIN_EQUIVALENT} from "../systems/pinboard.js";
import {getEquipmentAbilityProfile,abilityReachTokens,equipmentTargetPositions,calculateEquipmentStats,estimateEquipmentUptime} from "../systems/equipment-combat.js";
export const kinds=["pin","sticker"];
export const layoutKey=b=>JSON.stringify([b.boards,b.placed]);
export const placesKey=b=>JSON.stringify(b.placed);
export const inventoryKey=b=>JSON.stringify([b.boards,b.pins,b.stickers,b.placed,b.nextId]);
export function counts(board,key){
 const result=new Map();
 for(const x of board.placed){
   if(x.board!==key)continue;
   if(!result.has(x.unitId))result.set(x.unitId,[0,0]);
   result.get(x.unitId)[Number(placedKind(x)==="sticker")]++;
 }
 return result;
}
export function validPlan(original,plan){
 if(!plan||!Array.isArray(plan.placed))return false;
 const checked=normalizePinboardState({...original,placed:plan.placed});
 return checked.placed.length===plan.placed.length&&checked.placed.every((x,i)=>{
   const y=plan.placed[i];
   return ["id","board","unitId","x","y","r"].every(k=>x[k]===y[k])&&placedKind(x)===placedKind(y);
 });
}
const times=kind=>kind==="sticker"?STICKER_PIN_EQUIVALENT:1;
function spot(p,key,fill){
 const placed=p.placed.filter(x=>x.board===key);
 const n=placed.length;
 if(!fill)return [((n%8)+.5)/8,(Math.floor(n/8)+.5)/5];
 let winner=[.5,.5],best=-1;
 for(let i=0;i<40;i++){
  const x=(i%8+.5)/8,y=(Math.floor(i/8)+.5)/5;
  const distance=placed.reduce((v,t)=>Math.min(v,((x-t.x)*1.7)**2+(y-t.y)**2),100);
  if(distance>best){best=distance;winner=[x,y]}
 }
 return winner;
}
function addBonus(base,key,mult){
 const out={...base};
 for(const stat of PIN_STATS)if(key===stat||key==="all")out[stat]=(out[stat]||0)+mult*PIN_EFFECT_PER_PIN[stat];
 return out;
}
// Compute a new placement list on an isolated copy. The game's own placePin
// enforces per-unit inventory, type limits and unlocked boards on every move.
export function allocate(original,ids,boards,fill,utility,firstKind="sticker"){
 const p=structuredClone(original);
 if(!fill){p.placed=p.placed.filter(x=>!boards.includes(x.board));p.revision++}
 const bonuses=new Map(ids.map(id=>[id,{...pinUnitBonuses(p,id)}]));
 for(const kind of [firstKind,...kinds.filter(k=>k!==firstKind)]){
  const inv=kind==="pin"?p.pins:p.stickers;
  const stock=new Map(ids.map(id=>[id,inv?.[id]||0]));
  const room=new Map(boards.map(b=>[b,kindCapacity(kind)]));
  for(const x of p.placed)if(placedKind(x)===kind){
    stock.set(x.unitId,(stock.get(x.unitId)||0)-1);
    if(room.has(x.board))room.set(x.board,room.get(x.board)-1);
  }
  const choices=new Map();
  function price(id){
    if(!(stock.get(id)>0)){choices.delete(id);return}
    const b=bonuses.get(id),v=utility(id,b);
    choices.set(id,boards.map(key=>{
      const next=addBonus(b,key,times(kind));
      return {id,key,next,gain:utility(id,next)-v};
    }));
  }
  for(const id of ids)price(id);
  for(;;){
    let best;
    for(const entries of choices.values())for(const x of entries){
      if(room.get(x.key)>0&&(!best||x.gain>best.gain))best=x;
    }
    if(!best)break;
    const {id,key,next}=best;
    if(!placePin(p,key,id,...spot(p,key,fill),0,kind))throw Error("Inventory changed");
    bonuses.set(id,next);room.set(key,room.get(key)-1);stock.set(id,stock.get(id)-1);price(id);
  }
 }
 // Keep existing collectibles for unrecruited units when their original board has room.
 if(!fill)for(const x of original.placed){
   if(!boards.includes(x.board)||ids.includes(x.unitId))continue;
   const kind=placedKind(x);
   if(p.placed.filter(t=>t.board===x.board&&placedKind(t)===kind).length>=kindCapacity(kind))continue;
   placePin(p,x.board,x.unitId,...spot(p,x.board,false),0,kind);
 }
 if(!validPlan(original,p))throw Error("Invalid placement");
 return p;
}
export async function buildPins(snapshot,{scope,fill,focus,mode},alive,progress){
 const {state,combat,estimateDpsByUnit}=snapshot, original=state.pinboard;
 const units=Object.values(state.units),positions=new Map(units.map(u=>[u.position,u]));
 const rows=combat.getRowBonuses(units,positions);
 const boards=scope==="allBoards"?original.boards:[scope];
 if(!boards.length||boards.some(k=>!original.boards.includes(k)))throw Error("Board unavailable");
 const ids=units.map(u=>u.id).filter(id=>original.pins[id]||original.stickers?.[id]);
 if(!ids.length)throw Error("No pins for recruited characters");
 const samples=5;
 async function simulate(p,seconds=120,count=samples){
  if(!alive())throw Error("Cancelled");
  const by=await estimateDpsByUnit({...state,pinboard:p},seconds,{positions:null,samples:count},combat,
    {sliceMs:10,cancelled:()=>!alive()});
  if(!by||!alive())throw Error("Cancelled");
  const team=[...by.values()].reduce((a,b)=>a+b,0);
  if(!(team>0)||!Number.isFinite(team))throw Error("No battle data");
  if(!focus)focus=[...by].sort((a,b)=>b[1]-a[1])[0][0];
  return {team,focus:by.get(focus)||0,by};
 }
 progress("Measuring current DPS");
 const baseline=await simulate(original);
 if(!state.units[focus])throw Error("Focus unavailable");
 const personal=mode==="Focus DPS"?1:mode==="Balanced" ? .5 : 0;
 const weights=new Map(units.map(u=>[u.id,(1-personal)*(baseline.by.get(u.id)||0)/baseline.team+(u.id===focus?personal:0)]));
 const models=new Map(),feeds=new Map(),speeds=new Map();
 for(const id of ids){
  const u=state.units[id],base=combat.getBaseStats(u),mods=u.equipmentCombat||{},row=rows.get(Math.floor(u.position/5))?.multipliers||{};
  function raw(b){
    const stats=calculateEquipmentStats(base,mods,{},row,[],u.relicBonuses,u.starMultiplier,u.achievementBonuses,b);
    const profile=getEquipmentAbilityProfile({...u,pinBonuses:b,traitPotencyBonus:0});
    const {uptime}=estimateEquipmentUptime(stats.speed,profile.procChance,profile.duration,profile.cooldown);
    const power=stats.attack*stats.speed*(1+stats.critRate/100*(stats.critMult-1));
    return {speed:stats.speed,power,work:uptime*(1+(b.ability||0)),profile};
  }
  const ref=raw(pinUnitBonuses(original,id));
  const targets=equipmentTargetPositions(u.position,abilityReachTokens(ref.profile));
  feeds.set(id,ref.profile.type?[...targets].map(pos=>positions.get(pos)?.id).filter(x=>x&&x!==id):[]);speeds.set(id,ref.speed);
  let reach=0;
  if(ref.profile.type)for(const pos of targets)reach+=weights.get(positions.get(pos)?.id)||0;
  models.set(id,b=>{
    const v=raw(b);
    return {own:(weights.get(id)||0)*v.power/Math.max(1,ref.power),support:reach*v.work};
  });
 }
 const scoreOf=(x,y)=>personal*x.focus/Math.max(1,y.focus)+(1-personal)*x.team/y.team;
 // Only something better than the current layout is ever proposed.
 let best={plan:original,after:baseline},high=1+1e-6;
 const unique=new Set();
 const signature=p=>JSON.stringify(p.placed.map(x=>[x.board,x.unitId,placedKind(x)].join("/")).sort());
 for(const [i,weight] of [0,.45,1.5].entries()){
   progress("Testing pin layouts · "+(i+1)+" / 3");
   const p=allocate(original,ids,boards,fill,(id,b)=>{
     const v=models.get(id)(b);return v.own+weight*v.support;
   },i===2?"pin":"sticker");
   const key=signature(p);
   if(unique.has(key))continue;
   unique.add(key);
   const after=key===signature(original)?baseline:await simulate(p);
   const score=scoreOf(after,baseline);
   if(score>high){high=score;best={plan:p,after}}
 }
 // Measure what extra pins really do for the carries, everyone who feeds them and everyone who feeds those.
 // A short simulation per character and board gives the value; the pins then go where they add the most.
 const ranked=[...baseline.by].sort((a,b)=>b[1]-a[1]).map(([id])=>id);
 const important=new Set([focus,...ranked.slice(0,3)]);
 let ring=new Set(important);
 for(let step=0;step<2;step++){
   ring=new Set([...feeds].filter(([id,to])=>!important.has(id)&&to.some(x=>ring.has(x))).map(([id])=>id));
   for(const id of ring)if(important.size<36)important.add(id);
 }
 const probes=ids.filter(id=>important.has(id)),keys=["attack","critRate","critMult","speed","ability"].filter(k=>boards.includes(k)||boards.includes("all"));
 const size={attack:x=>Math.log(1+x),critMult:x=>Math.log(1+x),ability:x=>Math.log(1+x),critRate:x=>x};
 for(let round=1;round<=2;round++){
   const from=best.plan,quick=await simulate(from,40,1),worth=new Map();
   for(const [i,id] of probes.entries()){
     progress("Measuring pins · round "+round+" / 2 · "+(i+1)+" / "+probes.length);
     const now=pinUnitBonuses(from,id),list=[];
     for(const key of keys){
       const f=key==="speed"?x=>Math.log(Math.max(1,speeds.get(id))+x):size[key];
       const extra=Array.from({length:3},(_,n)=>({id:1e9+n,board:key,unitId:id,x:.5,y:.5,r:0,kind:"sticker"}));
       const trial={...from,boards:[...new Set([...from.boards,key])],placed:[...from.placed,...extra],revision:(from.revision||0)+1};
       const gain=Math.log(Math.max(1e-9,scoreOf(await simulate(trial,40,1),quick)));
       const step=f((now[key]||0)+3*STICKER_PIN_EQUIVALENT*PIN_EFFECT_PER_PIN[key])-f(now[key]||0);
       if(gain>0&&step>0)list.push([key,f,gain/step]);
     }
     worth.set(id,list);
   }
   progress("Testing the measured layout · round "+round+" / 2");
   const p=allocate(original,ids,boards,fill,(id,b)=>{
     const v=models.get(id)(b);
     return (worth.get(id)||[]).reduce((sum,[key,f,w])=>sum+w*f(b[key]||0),1e-7*(v.own+v.support));
   });
   const key=signature(p);
   if(unique.has(key))break;
   unique.add(key);
   const after=await simulate(p),score=scoreOf(after,baseline);
   if(score<=high)break;
   high=score;best={plan:p,after};
 }
 return {...best,baseline,focus,boards,tested:unique.size,samples};
}
