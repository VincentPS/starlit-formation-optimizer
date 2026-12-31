// Some signature jewels reach allies the arrows on the board don't show. This plays the ability a few times
// in an empty corner, with the game's own rules, and writes down who gets it and how strong.
import {castEquipmentAbility,resolveEquipmentAbilityTargets,getEquipmentAbilityProfile} from "../systems/equipment-combat.js";
const casts=12,middle=10;
const extra=place=>({id:"extra-"+place,position:place,rare:3,constellation:1,element:"fire",activeBuffs:[],equipmentCombat:{},currentSpeed:1000,
 trait:{type:"attack_mult",value:1.5,target:"self",duration:15},equipmentReference:{attack:1,speed:1000,critRate:20,critMult:2}});
// The same luck every time, so the same team always gets the same answer.
const luck=seed=>()=>(seed=(seed*16807)%2147483647)/2147483647;

// Returns the average strength for every place around her, as "rows,columns" from her own place.
export function signatureReach(unit){
 const total=new Map(),chances=new Map();
 if(!unit.equipmentCombat?.jewelSignature||!unit.trait?.type)return total;
 for(let column=0;column<5;column++){
   const cells=new Map(),source={...unit,position:middle*5+column,host:null,activeBuffs:[],signatureState:{},abilityUntilMs:0};
   for(let place=(middle-3)*5;place<(middle+4)*5;place++)cells.set(place,extra(place));
   cells.set(source.position,source);
   const random=luck(97+column);
   for(let cast=0;cast<casts;cast++){
     const profile=castEquipmentAbility(source,getEquipmentAbilityProfile(source),(cast+1)*6000,random);
     for(const {unit:reached,scale} of resolveEquipmentAbilityTargets(source,cells,profile)){
       if(reached===source)continue;
       const key=[Math.floor(reached.position/5)-middle,reached.position%5-column].join();
       total.set(key,(total.get(key)||0)+(Number(scale)||0));
     }
   }
   for(let row=-3;row<=3;row++)for(let c=0;c<5;c++){const key=[row,c-column].join();chances.set(key,(chances.get(key)||0)+casts)}
 }
 for(const [key,sum] of total){const mean=sum/chances.get(key);if(mean>=.15)total.set(key,mean);else total.delete(key)}
 return total;
}
