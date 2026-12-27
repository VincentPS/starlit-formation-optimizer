import assert from "node:assert/strict";
import {repairs,linkStats,connectPairs,receiverValues} from "../mod/optimizer.mjs";
const cells=["a","b","c","d"],plan={cells,elements:{}};
const links=[{from:0,to:0},{from:0,to:1},{from:1,to:0},{from:0,to:1},{from:2,to:1}];
assert.deepEqual(linkStats(links),{pairs:1,arrows:2,covered:2,points:100});
const linkValue=(a,b)=>a==="a"&&b==="d"?1:.01;
assert.equal(linkStats(links,cells,linkValue).points,102);
assert.equal(linkStats(links,["a","d","c","b"],linkValue).points,201);
const analyse=c=>({misses:[],outlook:[],links:c.map((_,i)=>({from:i,to:i^1}))});
const result=await connectPairs(plan,{analyse,linkValue,focus:"a",turbo:true,progress(){}},()=>true);
assert.equal(result[0].pairs,2);assert.equal(result[0].points,303);
const snapshot={state:{units:Object.fromEntries(cells.map((id,i)=>[id,{id,trait:{type:"attack_share"},attack:i===3?10000:100}]))},
 combat:{getRowBonuses:()=>new Map(),getBaseStats:u=>u},
 linkTools:{getEquipmentAbilityProfile:()=>({type:"attack_share"}),estimateEquipmentUptime:()=>({uptime:.5}),equipmentReachSpots:()=>[],
 calculateEquipmentStats:(base,eq,f,row,buffs)=>({attack:base.attack+(buffs[0]?.value||0),speed:1,critRate:0,critMult:1,reference:{attack:base.attack}}),
 applyEquipmentAbilityBuff:(proxy,s)=>proxy.activeBuffs.push({value:s.equipmentReference.attack*.25})}};
const val=await receiverValues(snapshot,plan,{mode:"Focus DPS"},()=>true);
assert.ok(val("a","b",0,1)>val("a","d",0,3));
assert.ok(val("d","b",3,1)>val("a","b",0,1));
console.log("PASS reciprocal links, no self or duplicate edges, strong vs weak donors and different receivers");

const oneMiss=c=>({...analyse(c),misses:c[0]==="a"?[{from:0}]:[]});
let scored=0;
const fixed=repairs(plan,oneMiss,"a",(...args)=>{scored++;return linkValue(...args)});
assert.ok(scored>0&&fixed.length>0);
for(const candidate of fixed){
 assert.equal(candidate.moved,2);
 assert.equal(oneMiss(candidate.cells).misses.length,0);
}
console.log("PASS weighted repair with one missed target");
