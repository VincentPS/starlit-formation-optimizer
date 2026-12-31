// Runs the game's own combat simulation in the background, so several battles go at the same time.
import {estimateDpsByUnit} from "../systems/offline.js";
import {configureSatellites,linkSatelliteUnits} from "../systems/satellite.js";
import {configureAchievements} from "../systems/achievements.js";
import {signatureWorld} from "../works/demon-signatures.js";
const data=async name=>(await fetch(new URL("../../../data/"+name+".json",import.meta.url))).json();
const ready=Promise.all(["satellite-angels","achievements","achievement-launch-units"].map(data)).then(([angels,achievements,launch])=>{
 configureSatellites(angels);linkSatelliteUnits(angels.angels.map(x=>x.unitId));configureAchievements(achievements,launch);
});
let team=null;
// Now and then the game gives an ability surge to one random character. In a small group that is far too often
// someone who helps the carry, and on a full board it hardly ever is. So a group on its own fights without surges.
// That comes within a few percent of the full board, ten times as fast.
const surge="readyAt:nextAbilitySurgeAt(0,random)";
let calm=null;
async function withoutSurges(){
 const from=new URL("../systems/offline.js",import.meta.url),code=await (await fetch(from)).text();
 if(!code.includes(surge))throw Error("The surge rule has changed");
 const text=code.replaceAll(surge,"readyAt:Infinity").replace(/(from\s*|import\s*)(["'])(\.{1,2}\/[^"']+)\2/g,(_,word,quote,path)=>word+quote+new URL(path,from).href+quote);
 const link=URL.createObjectURL(new Blob([text],{type:"text/javascript"}));
 try{return (await import(link)).estimateDpsByUnit}finally{URL.revokeObjectURL(link)}
}
onmessage=async({data:job})=>{
 try{
   await ready;
   if(job.team){team=job.team;signatureWorld.rows=()=>team.fullRows;
     calm=await withoutSurges().catch(error=>{console.warn("[battle pool] surges stay on:",error?.message||error);return estimateDpsByUnit});
     postMessage({id:job.id});return;
   }
   const units={};
   for(const [id,position] of job.positions)units[id]={...team.state.units[id],position,element:job.elements[id]||team.state.units[id].element};
   if(!job.alone)Object.assign(units,team.lodgers);
   const rows=new Map(job.rows);
   const dps=await (job.alone?calm:estimateDpsByUnit)({...team.state,units},job.seconds,{positions:new Map(job.positions),samples:job.samples},
     {getBaseStats:u=>team.base[u.id],getRowBonuses:()=>rows},{sliceMs:1e9});
   postMessage({id:job.id,dps:[...dps]});
 }catch(error){postMessage({id:job.id,error:String(error)})}
};
