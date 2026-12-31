// Which upgrade helps the team most, and who is strong before any upgrade.
// Everything runs on copies in the game's own combat simulation. Nothing here changes the save.
const middle=()=>.5;
const slots=["weapon","jewel"];
export const kinds={level:"Levels",signature:"Signature",q7:"Q7",zenith:"Zenith"};

const worn=(equipment,id,slot)=>{
 const owner=equipment.byUnit[id];
 return owner?.items.find(i=>i.slot===slot&&i.instanceId===owner.equipped?.[slot]);
};
// The same equipment, with one item replaced.
function wear(equipment,id,item){
 const owner=equipment.byUnit[id]||{items:[],equipped:{}};
 return {...equipment,byUnit:{...equipment.byUnit,[id]:{...owner,
   items:[...owner.items.filter(i=>i.instanceId!==item.instanceId),item],
   equipped:{...owner.equipped,[item.slot]:item.instanceId}}}};
}
// An average Q6, with its signature when the character has one.
const averageItem=(tools,unit,slot)=>({...tools.generateEquipment({nextId:1},unit,slot,{quality:6,signature:true,random:middle,now:0}),
 instanceId:"upgrade-"+slot});

function levelsFor(unit,budget,manaFor,max){
 let level=unit.constellation,left=budget;
 while(level<max&&left>=manaFor(level)){left-=manaFor(level);level++}
 return level;
}

export function upgradesFor(unit,{state,game,tools,manaFor,maxLevel,budget}){
 const list=[],id=unit.id;
 const level=levelsFor(unit,budget,manaFor,maxLevel);
 if(level>unit.constellation)list.push({id,kind:"level",from:unit.constellation,to:level,text:"Lv "+unit.constellation+" → "+level,unit:{...unit,constellation:level}});
 for(const slot of slots){
   const now=worn(state.equipment,id,slot);
   if(tools.hasSignature(id,slot)&&!tools.isSignatureItem(now)){
     const own=now?.quality===6&&!now.legacy&&!(now.originUnitId&&now.originUnitId!==id);
     // The same rolls plus the signature, so the difference is the signature itself.
     const item=own?{...now,signature:.5,q7:false}:averageItem(tools,unit,slot);
     list.push({id,kind:"signature",slot,item,text:"Signature "+slot,equipment:wear(state.equipment,id,item)});
   }
   if(now&&tools.isQ7Open(game)&&tools.equipmentReforgeReward(now)&&!tools.isQ7(now))
     list.push({id,kind:"q7",slot,item:now,text:"Q7 "+slot,equipment:wear(state.equipment,id,{...now,q7:true})});
 }
 const tier=tools.zenithTier(unit);
 if(tier&&tools.zenithStats(id)&&!tools.isZenith(game,id)&&tools.isZenithTierOpen(game,tier)){
   const copy={...unit,trait:unit.trait&&{...unit.trait}};
   if(tools.writeZenith(copy))list.push({id,kind:"zenith",tier,stock:tools.zenithStock(game,tier),text:"Zenith Dew ("+tier.toUpperCase()+")",unit:copy});
 }
 return list;
}

// What to do, what it costs and what it brings, in plain words.
export function describe(x,name,{mana,crystals=0,q7Cost=100,targets=[]}){
 const double=x.gain>=1,percent=(100*x.gain).toFixed(x.gain<.1?2:1);
 const said={short:double?"×"+(1+x.gain).toFixed(1):"+"+percent+"%",
   long:double?"Your team deals "+(1+x.gain).toFixed(1)+"× the damage":"Your team deals "+percent+"% more damage"};
 if(x.kind==="level")return {...said,title:"Level "+name+" from "+x.from+" to "+x.to,cost:mana.toLocaleString("en")+" mana"};
 if(x.kind==="q7")return {...said,title:"Make "+name+"'s "+x.slot+" Q7",cost:q7Cost+" reforge crystals per try · you have "+crystals.toLocaleString("en")};
 if(x.kind==="zenith")return {...said,title:"Use a Zenith Dew on "+name,cost:x.stock>0?"You have "+x.stock+" that fits":"Drops from "+({angel:"angels",demon:"demons"}[x.tier]||x.tier.toUpperCase()+" opponents")};
 return {...said,title:"Get "+name+"'s signature "+x.slot,cost:"Drops from "+name+" · "+(targets.includes(x.id)?"already your collection target":"set her as collection target")};
}

// The strongest characters and everyone who feeds them, up to two steps away.
export function candidates(cells,links,dps,{top=12,limit=40}={}){
 const ranked=[...dps].sort((a,b)=>b[1]-a[1]).map(([id])=>id).filter(id=>cells.includes(id));
 const chosen=new Set(ranked.slice(0,top));
 let targets=new Set(ranked.slice(0,3));
 for(let step=0;step<2;step++){
   const next=new Set(links.filter(l=>targets.has(cells[l.to])).map(l=>cells[l.from]));
   for(const id of next)if(chosen.size<limit)chosen.add(id);
   targets=next;
 }
 return [...chosen];
}

function simulator(snapshot,plan,alive){
 const place=new Map(plan.cells.flatMap((id,i)=>id?[[id,i]]:[]));
 const units=Object.fromEntries(Object.values(snapshot.state.units).map(u=>[u.id,{...u,position:place.get(u.id),element:plan.elements[u.id]||u.element}]));
 const control={sliceMs:12,cancelled:()=>!alive()};
 return {units,async run(change,seconds,samples){
   const all={...units,...(snapshot.state.lodgers||{})};
   if(change?.unit)all[change.id]={...change.unit,position:units[change.id].position,element:units[change.id].element};
   const byId=await snapshot.estimateDpsByUnit({...snapshot.state,units:all,equipment:change?.equipment||snapshot.state.equipment},
     seconds,{positions:place,samples},snapshot.combat,control);
   if(!byId||!alive())throw Error("Cancelled");
   return {byId,team:[...byId.values()].reduce((a,b)=>a+b,0)};
 }};
}

export async function findUpgrades({snapshot,plan,links,tools,alive=()=>true,progress=()=>{},finalists=10}){
 const sim=simulator(snapshot,plan,alive);
 progress("Measuring your formation");
 const quick=await sim.run(null,40,1);
 if(!(quick.team>0))throw Error("No simulated damage");
 const {manaFor,maxLevel,game,state}=snapshot,ids=candidates(plan.cells,links,quick.byId);
 // Levels are compared at equal cost: 25 levels for the strongest character.
 let budget=0;
 for(let i=0,at=Math.min(sim.units[ids[0]].constellation,maxLevel-1);i<25;i++)budget+=manaFor(Math.min(maxLevel-1,at+i));
 const all=ids.flatMap(id=>upgradesFor(sim.units[id],{state,game,tools,manaFor,maxLevel,budget}));
 for(const [i,change] of all.entries()){
   progress("Trying upgrades",i+1,all.length);
   change.gain=(await sim.run(change,40,1)).team/quick.team-1;
 }
 const best=Object.keys(kinds).flatMap(kind=>all.filter(x=>x.kind===kind&&x.gain>0).sort((a,b)=>b.gain-a.gain).slice(0,finalists));
 progress("Checking the best ones",0,best.length);
 const base=await sim.run(null,120,5);
 const result=[];
 for(const [i,change] of best.entries()){
   progress("Checking the best ones",i+1,best.length);
   const gain=(await sim.run(change,120,5)).team/base.team-1;
   const {unit,equipment,...shown}=change;
   if(gain>=.0005)result.push({...shown,gain});
 }
 return {list:result.sort((a,b)=>b.gain-a.gain),budget,characters:ids.length,tried:all.length};
}

// Everyone alone at level 1 with average Q6 gear: no team, favorite, essences, relics, stars or pins.
// Once Zenith is open in the game everyone gets it here, so nobody is ahead because of it.
export async function rankEqually({snapshot,tools,alive=()=>true,progress=()=>{}}){
 const control={sliceMs:12,cancelled:()=>!alive()},{state}=snapshot,rows=[],zenith=tools.isZenithTierOpen(snapshot.game,"c");
 const units=[...Object.values(state.units),...Object.values(state.lodgers||{})];
 const combat={...snapshot.combat,getBaseStats:u=>({attack:u.baseAttack,speed:u.baseSpeed,critRate:Math.min(100,u.baseCritRate),critMult:u.baseCritMult})};
 for(const [i,unit] of units.entries()){
   progress("Comparing characters",i+1,units.length);
   const items=slots.map(slot=>averageItem(tools,unit,slot));
   const alone={...unit,constellation:1,position:0,host:null,favoriteSeconds:0,trait:unit.trait&&{...unit.trait}};
   if(zenith)tools.writeZenith(alone);
   const byId=await snapshot.estimateDpsByUnit({...state,units:{[unit.id]:alone},achievements:null,relics:null,sacraments:null,stars:null,pinboard:null,satellite:null,asterism:null,
     equipment:{byUnit:{[unit.id]:{items,equipped:{weapon:items[0].instanceId,jewel:items[1].instanceId}}}}},
     120,{positions:new Map([[unit.id,0]]),samples:3},combat,control);
   if(!byId||!alive())throw Error("Cancelled");
   rows.push({id:unit.id,level:unit.constellation,dps:byId.get(unit.id)||0});
 }
 return {rows:rows.sort((a,b)=>b.dps-a.dps),zenith};
}
