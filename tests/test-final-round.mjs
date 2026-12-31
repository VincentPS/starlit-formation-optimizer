import assert from "node:assert/strict";
import {search,freshPlan,finalSwaps} from "../mod/optimizer.mjs";
// Everyone buffs the character to the right. c4 is the carry, c3 feeds the carry, c2 feeds c3.
const n=15,cells=Array.from({length:n},(_,i)=>"c"+i),power={c3:2,c2:2,c12:9,c7:5};
const units=Object.fromEntries(cells.map((id,i)=>[id,{id,element:"fire",elementOptions:["fire"],trait:i%5===4?{}:{type:i%2?"attack_mult":"speed_mult",value:power[id]||1}}]));
const analyse=(c,e)=>({links:c.flatMap((id,i)=>i%5<4&&units[id].trait.type?[{from:i,to:i+1}]:[]),misses:c.flatMap((id,i)=>i%5===4&&units[id].trait.type?[{from:i}]:[]),outlook:[]});
const strength=id=>power[id]||1;
let sims=0;
const dpsOf=c=>{const at=c.indexOf("c4");return at%5<2?1:100*strength(c[at-1])+10*strength(c[at-2])};
const board={mode:"Focus DPS",runs:1,turbo:true,focus:"c4",name:id=>id,progress(){},analyse,linkValue:id=>strength(id),
 snapshot:()=>({state:{units},combat:{},estimateDpsByUnit:async(_,s,{positions})=>{sims++;const c=[];for(const [id,p] of positions)c[p]=id;return new Map(cells.map(id=>[id,id==="c4"?dpsOf(c):1]))}})};
{
 const swaps=finalSwaps({cells,elements:{}},board,units,new Map([["c4",100]]),["c4"]);
 assert.deepEqual(swaps[0],["c12","c3"],"The strongest helper goes to the best place first");
 assert.ok(swaps.every(x=>!x.includes("c4")),"The carry stays");
 assert.equal(new Set(swaps.map(x=>[...x].sort().join())).size,swaps.length,"No swap twice");
 for(const [a,b] of swaps){const c=cells.slice();c[cells.indexOf(a)]=b;c[cells.indexOf(b)]=a;assert.equal(analyse(c,{}).misses.length,0,"No wasted targets")}
 assert.equal(finalSwaps({cells,elements:{}},board,units,null,["c4"],{limit:3}).length,3);
}
{
 const r=await search(board,{cells,elements:{}},()=>true);
 const at=r.best.cells.indexOf("c4");
 assert.equal(r.best.cells[at-1],"c12");assert.equal(r.best.cells[at-2],"c7","A second swap on top of the first");
 assert.equal(r.best.stats.focus,950);assert.equal(analyse(r.best.cells,{}).misses.length,0);
 assert.deepEqual([...r.best.cells].sort(),[...cells].sort());
}
{
 // One round after another. Each step only pays off once the step before it is done: c12 next to the carry,
 // then c7 behind her, and only then someone even better next to the carry.
 const chain=c=>{const at=c.indexOf("c4"),near=c[at-1],far=c[at-2];return far==="c7"&&near==="c10"?2700:near!=="c12"?100:far==="c7"?900:300};
 const hidden={...board,linkValue:()=>1,snapshot:()=>({state:{units},combat:{},estimateDpsByUnit:async(_,s,{positions})=>{const c=[];for(const [id,p] of positions)c[p]=id;return new Map(cells.map(id=>[id,id==="c4"?chain(c):1]))}})};
 const run=async more=>{const seen=[],r=await search({...hidden,...more,progress:text=>seen.push(text)},{cells,elements:{}},()=>true);
   return {rounds:new Set(seen.map(t=>/^Round (\d+)/.exec(t)?.[1]).filter(Boolean)).size+1,dps:r.best?.stats.focus||0}};
 const all=await run({}),one=await run({stopAfterRun:()=>true});
 assert.equal(all.dps,2700,"Goes on until nothing gets better");assert.ok(all.rounds>=2);
 assert.equal(one.rounds,1,"Stops when asked");assert.ok(one.dps<all.dps);
}
{
 let calls=0;await assert.rejects(search(board,{cells,elements:{}},()=>++calls<60),/Cancelled/);
}
{
 // Dual Carry without a second choice takes the second highest DPS, whoever comes first.
 const dual={...board,mode:"Dual Carry",share:70,secondary:"",snapshot:()=>({state:{units},combat:{},estimateDpsByUnit:async(_,s,{positions})=>{const c=[];for(const [id,p] of positions)c[p]=id;return new Map(cells.map(id=>[id,id==="c4"?dpsOf(c):id==="c8"?50:1]))}})};
 for(const [first,wanted] of [["c4","c8"],["","c8"],["c8","c4"]]){
  const r=await search({...dual,focus:first},{cells,elements:{}},()=>true);
  assert.equal(r.secondary,wanted);assert.equal(r.focus,first||"c4");
 }
 assert.equal((await search({...dual,secondary:"c7"},{cells,elements:{}},()=>true)).secondary,"c7","An own choice stays");
}
{
 // From blank: nothing of the current formation gets through, and it is only advised when it beats that formation.
 const asked=[],make=order=>({...board,fresh:true,arrange:(empty,elements,waiting)=>{asked.push({empty,elements,waiting});return order(waiting)}});
 const good=["c12","c4"];
 const seat=waiting=>{const rest=waiting.filter(id=>!good.includes(id)&&units[id].trait.type),ends=waiting.filter(id=>!units[id].trait.type&&id!=="c4"),out=[];
   for(let i=0;i<15;i++)out.push(i===3?"c12":i===4?"c4":i%5===4?ends.shift():rest.shift());return out};
 const mixed=[...cells].sort((a,b)=>Number(units[a].trait.type===undefined)-Number(units[b].trait.type===undefined));
 const one=await freshPlan(make(seat),{cells,elements:{c3:"water"}},()=>true),two=await freshPlan(make(seat),{cells:mixed,elements:{c3:"dark"}},()=>true);
 assert.deepEqual(one,two,"The same start, whatever the current formation is");
 assert.ok(asked[0].empty.every(x=>x===null));assert.equal(one.elements.c3,"fire");
 const r=await search(make(seat),{cells,elements:{}},()=>true);
 assert.equal(r.best.stats.focus,950);assert.equal(r.base.focus,dpsOf(cells),"Compared with the current formation");
 assert.deepEqual([...r.best.cells].sort(),[...cells].sort());
 const top=(await search(board,{cells,elements:{}},()=>true)).best.cells;
 const again=await search(make(seat),{cells:top,elements:{}},()=>true);
 assert.equal(again.best,null,"No advice when the current formation is just as good");
 await assert.rejects(search(make(w=>w.slice(1)),{cells,elements:{}},()=>true),/left someone out/);
}
console.log("PASS final round: best places first, carry stays, no wasted targets, swaps add up, round after round, cancel");
