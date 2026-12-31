import assert from "node:assert/strict";
import {search,finalSwaps,formationInUse,startingPlan} from "../mod/optimizer.mjs";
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
 // The formation in use counts when the board holds another draft.
 const placed=Object.fromEntries(cells.map((id,i)=>[id,{...units[id],position:i}]));
 assert.equal(formationInUse(placed,{cells,elements:{}}),null,"The board shows the formation in use");
 const draft=cells.slice();draft[0]="c1";draft[1]="c0";
 assert.deepEqual(formationInUse(placed,{cells:draft,elements:{}}).cells,cells);
 assert.ok(formationInUse(placed,{cells,elements:{c0:"water"}}),"Another element is another formation");
 const own=()=>({state:{units:placed},combat:{},estimateDpsByUnit:board.snapshot().estimateDpsByUnit});
 const weak=cells.slice();[weak[3],weak[7]]=[weak[7],weak[3]];
 const r=await search({...board,snapshot:own},{cells:weak,elements:{}},()=>true);
 assert.equal(r.inUse.stats.focus,dpsOf(cells));assert.equal((await search({...board,snapshot:own},{cells,elements:{}},()=>true)).inUse,null);
}
{
 // An empty board is filled first. A board with someone on it stays as it is.
 const whole=d=>({cells:[...d.cells.filter(Boolean),...cells.filter(id=>!d.cells.includes(id))],elements:{}}),asked=[];
 const host={wholePlan:whole,arrange:(own,elements,ids)=>{asked.push([own,ids]);const rest=[...ids].reverse();return own.map(id=>id||rest.shift()||null)}};
 assert.deepEqual(startingPlan(host,{cells:[]}).cells,[...cells].reverse());assert.ok(asked[0][0].every(x=>x===null));
 const lone=startingPlan(host,{cells:[null,null,"c5"]});
 assert.equal(lone.cells[2],"c5","Whoever stands there stays");assert.equal(asked[1][1].length,14);assert.deepEqual([...lone.cells].sort(),[...cells].sort());
 assert.deepEqual(startingPlan(host,{cells}).cells,cells);assert.equal(asked.length,2,"A full board stays as it is");
 assert.deepEqual(startingPlan({...host,arrange:()=>["c1"]},{cells:[]}).cells,cells,"Nobody gets lost");
}
{
 // The simple search builds a group from the real team's carry, whatever is on the board, and never ends below that team.
 const n=45,ids=Array.from({length:n},(_,i)=>"p"+i),people=Object.fromEntries(ids.map((id,i)=>[id,{id,element:"fire",constellation:1,position:i,trait:{type:"x",value:1}}]));
 const worth=c=>{const at=c.indexOf("p20");if(at<0)return 0;const r=c[at+1],l=c[at-1];return 100*(at%5<4&&r==="p40"?5:1)*(at%5>0&&l==="p3"?4:1)};
 const pool={size:4,close(){},run:async plan=>new Map(plan.cells.filter(Boolean).map(id=>[id,id==="p20"?worth(plan.cells):1]))};
 const groups=await import("../mod/group-search.mjs"),host={mode:"Balanced",runs:1,turbo:true,name:id=>id,progress(){},searchTime:1500,linkValue:()=>1,
  analyse:()=>({links:[],misses:[],outlook:[]}),startPool:async()=>pool,loadGroups:async()=>groups,snapshot:()=>({state:{units:people},combat:{}})};
 const mixed=[...ids].reverse(),r=await search(host,{cells:mixed,elements:{}},()=>true);
 assert.equal(r.focus,"p20");assert.equal(worth(r.best.cells),2000);assert.deepEqual([...r.best.cells].sort(),[...ids].sort());assert.ok(r.inUse);
 // Without Turbo it goes on by itself until two rounds in a row add nothing, and Finish stops it after the round.
 const heard=new Set(),count=x=>heard.add(/^Round (\d+)/.exec(x)?.[1]);
 const long=await search({...host,turbo:false,searchTime:500,progress:count},{cells:mixed,elements:{}},()=>true);
 assert.equal(worth(long.best.cells),2000);assert.ok(heard.has("3")&&!heard.has("5"),[...heard].join());
 heard.clear();await search({...host,turbo:false,searchTime:500,progress:count,stopAfterRun:()=>true},{cells:mixed,elements:{}},()=>true);assert.ok(!heard.has("2"));
 // Dual Carry: both get a place in the group, and one never grows by ruining the other.
 const duo=c=>{const at=c.indexOf("p20"),b=c.indexOf("p30"),side=(x,d,id)=>x>=0&&(x%5)+d>=0&&(x%5)+d<5&&c[x+d]===id;
  return new Map(c.filter(Boolean).map(id=>[id,id==="p20"?100*(side(at,1,"p40")?50:1):id==="p30"?50*(side(b,1,"p41")?40:1):1]))};
 // On the draft p10 looks second best, but only the real team counts.
 const fights=c=>{const r=duo(c);if(c.join()===[...mixed].join())r.set("p10",90);return r};
 const both={...host,mode:"Dual Carry",share:70,startPool:async()=>({...pool,run:async plan=>fights(plan.cells)})};
 const two=await search(both,{cells:mixed,elements:{}},()=>true),end=duo(two.best.cells);
 assert.deepEqual([two.focus,two.secondary],["p20","p30"],"The two strongest of the real team");
 assert.deepEqual([end.get("p20"),end.get("p30")],[5000,2000]);
 const chosen=await search({...both,focus:"p30",secondary:"p20"},{cells:mixed,elements:{}},()=>true);
 assert.deepEqual([chosen.focus,chosen.secondary],["p30","p20"],"The player's own choice stays");
 // p42 makes the second carry a hundred thousand times stronger, but ruins the first and with her the team.
 const trade=c=>{const at=c.indexOf("p20"),bad=c[at-5]==="p42",good=at%5<4&&c[at+1]==="p40";
  return new Map(c.filter(Boolean).map(id=>[id,id==="p20"?1e8*(bad?.01:1)*(good?5:1):id==="p30"?(bad?1e6:10):1]))};
 const fair=await search({...both,focus:"p20",secondary:"p30",startPool:async()=>({...pool,run:async plan=>trade(plan.cells)})},{cells:mixed,elements:{}},()=>true);
 assert.equal(trade(fair.best.cells).get("p20"),5e8,"Still finds what helps without ruining the team");
 // p5 helps from three rows up and aims even higher, so on the first row she would miss. With the carry on the
 // first row of the board, the group has to move down instead of being thrown away.
 const high=c=>worth(c)*(c[c.indexOf("p20")-15]==="p5"?2:1),top=[...ids];[top[0],top[20]]=[top[20],top[0]];
 const edge={...host,analyse:c=>({links:[],outlook:[],misses:c.indexOf("p5")>=0&&c.indexOf("p5")<5?[{from:c.indexOf("p5")}]:[]}),
  startPool:async()=>({...pool,run:async plan=>new Map(plan.cells.filter(Boolean).map(id=>[id,id==="p20"?high(plan.cells):1]))})};
 const moved=await search(edge,{cells:top,elements:{}},()=>true);
 assert.equal(high(moved.best.cells),4000,"A found group is never lost at the edge");
 // p6 spoils it when he stands in the row under the group. The search has to fill the rest another way.
 const spoiled=c=>{const at=c.indexOf("p20"),row=Math.floor(at/5)+4,bad=c.indexOf("p6");return worth(c)*(Math.floor(bad/5)===row?.01:1)};
 const near=await search({...host,startPool:async()=>({...pool,run:async plan=>new Map(plan.cells.filter(Boolean).map(id=>[id,id==="p20"?spoiled(plan.cells):1]))})},
  {cells:Object.assign([...ids],{20:"p20",40:"p6",6:"p40"}),elements:{}},()=>true);
 assert.equal(spoiled(near.best.cells),2000,"Another filling is tried");
}
console.log("PASS final round: best places first, carry stays, no wasted targets, swaps add up, round after round, cancel");
