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
onmessage=async({data:job})=>{
 try{
   await ready;
   if(job.team){team=job.team;signatureWorld.rows=()=>team.fullRows;postMessage({id:job.id});return}
   const units={};
   for(const [id,position] of job.positions)units[id]={...team.state.units[id],position,element:job.elements[id]||team.state.units[id].element};
   if(!job.alone)Object.assign(units,team.lodgers);
   const rows=new Map(job.rows);
   const dps=await estimateDpsByUnit({...team.state,units},job.seconds,{positions:new Map(job.positions),samples:job.samples},
     {getBaseStats:u=>team.base[u.id],getRowBonuses:()=>rows},{sliceMs:1e9});
   postMessage({id:job.id,dps:[...dps]});
 }catch(error){postMessage({id:job.id,error:String(error)})}
};
