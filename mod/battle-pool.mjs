// Spreads simulated battles over the processor. It only helps when it gives exactly the same numbers as
// the game itself. Otherwise there is no pool, and everything runs one by one as before.
import {cellsOf} from "../systems/equipment-combat.js";
import {signatureWorld} from "../works/demon-signatures.js";
const same=(a,b)=>a.size===b.size&&[...a].every(([id,x])=>Math.abs(x-(b.get(id)??NaN))<=Math.abs(x)*1e-9);

export async function createPool(snapshot,plan,size=Math.max(1,Math.min(12,Math.floor((navigator.hardwareConcurrency||2)/2)))){
 if(size<2||typeof Worker!=="function")return null;
 const {state,combat}=snapshot,lodgers=state.lodgers||{},workers=[],waiting=[],open=new Map();
 let next=1,closed=false;
 const everyone=[...Object.values(state.units),...Object.values(lodgers)];
 function close(){
   closed=true;
   for(const w of workers)w.terminate();
   for(const job of [...open.values(),...waiting])job.fail(Error("Cancelled"));
   open.clear();waiting.length=0;
 }
 function give(worker){
   const job=waiting.shift();
   if(!job){worker.idle=true;return}
   worker.idle=false;job.worker=worker;open.set(job.message.id,job);
   try{worker.postMessage(job.message)}catch(error){open.delete(job.message.id);job.fail(error);give(worker)}
 }
 function ask(message){
   return new Promise((done,fail)=>{
     if(closed)return fail(Error("Cancelled"));
     message.id=next++;waiting.push({message,done,fail});
     const free=workers.find(w=>w.idle);if(free)give(free);
   });
 }
 function run(plan,seconds,samples,alone=false){
   // Everyone fights in the same order as in the game, because that decides who gets which luck.
   const place=new Map(plan.cells.flatMap((id,i)=>id?[[id,i]]:[])),positions=Object.keys(state.units).filter(id=>place.has(id)).map(id=>[id,place.get(id)]);
   const units=positions.map(([id,position])=>({...state.units[id],position,element:plan.elements[id]||state.units[id].element}));
   if(!alone)units.push(...Object.values(lodgers).map(u=>({...u,host:units.find(x=>x.id===u.host?.id)||null})));
   const rows=[...combat.getRowBonuses(units,cellsOf(units))].map(([row,x])=>[row,{multipliers:{...x?.multipliers}}]);
   const elements=Object.fromEntries([...place.keys()].filter(id=>plan.elements[id]).map(id=>[id,plan.elements[id]]));
   return ask({positions,elements,rows,seconds,samples,alone}).then(x=>new Map(x));
 }
 try{
   const base=Object.fromEntries(everyone.map(u=>[u.id,combat.getBaseStats(u)]));
   const plain=u=>JSON.parse(JSON.stringify(u));
   const clean=o=>Object.fromEntries(Object.entries(o).map(([id,u])=>[id,plain({...u,host:u.host?{id:u.host.id}:null})]));
   const {lodgers:_,units,...rest}=state,team={state:{...rest,units:clean(units)},lodgers:clean(lodgers),base,fullRows:signatureWorld.rows()};
   const started=[];
   // A worker only sees the game's own files, not the ones this mod adds. So it gets its code from here.
   const here=new URL("battle-worker.mjs",import.meta.url).href,up=new URL("../",here).href;
   const code=(await (await fetch(here)).text()).replaceAll('from "../','from "'+up).replaceAll("import.meta.url",JSON.stringify(here));
   const script=URL.createObjectURL(new Blob([code],{type:"text/javascript"}));
   for(let i=0;i<size;i++){
     const w=new Worker(script,{type:"module"});
     workers.push(w);
     started.push(new Promise((done,fail)=>{
       w.onerror=e=>{fail(Error(e.message||"Worker failed"));if(w.ready)close()};
       w.onmessage=({data})=>{
         if(!w.ready){if(data.error)return fail(Error(data.error));w.ready=true;done();return}
         const job=open.get(data.id);open.delete(data.id);
         if(job)data.error?job.fail(Error(data.error)):job.done(data.dps);
         give(w);
       };
       w.postMessage({id:0,team});
     }));
   }
   let late;const limit=new Promise((_,fail)=>late=setTimeout(()=>fail(Error("Workers too slow to start")),8000));
   try{await Promise.race([Promise.all(started),limit])}finally{clearTimeout(late);URL.revokeObjectURL(script)}
   for(const w of workers)w.idle=true;
   const positions=new Map(plan.cells.flatMap((id,i)=>id?[[id,i]]:[]));
   const placed=Object.fromEntries(Object.values(state.units).map(u=>[u.id,{...u,position:positions.get(u.id),element:plan.elements[u.id]||u.element}]));
   const [mine,own]=await Promise.all([run(plan,40,1),snapshot.estimateDpsByUnit({...state,units:{...placed,...lodgers}},40,{positions,samples:1},combat,{sliceMs:12})]);
   if(!same(own,mine)){
     const off=[...own].filter(([id,x])=>!same(new Map([[id,x]]),new Map([[id,mine.get(id)]])));
     throw Error("Other numbers than the game for "+off.length+" of "+own.size+": "+off.slice(0,8).map(([id,x])=>id+" "+(mine.get(id)/x).toPrecision(4)).join(", "));
   }
   return {size,run,close};
 }catch(error){
   console.warn("[battle pool] off:",error?.message||error);close();return null;
 }
}
