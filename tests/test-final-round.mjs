import assert from "node:assert/strict";
import {search,freshPlan,finalSwaps,formationInUse,shiftGroup,fillGaps} from "../mod/optimizer.mjs";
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
 // The carry and her helpers move together, and everyone else keeps her place.
 const big=Array.from({length:45},(_,i)=>"u"+i),free={...board,analyse:()=>({links:[],misses:[],outlook:[]})};
 const [t]=shiftGroup({cells:big,elements:{}},free,"u20",2,2);
 assert.equal(shiftGroup({cells:big,elements:{}},free,"u20",2)[0].cells.indexOf("u0"),2,"Or the whole board");
 assert.equal(t.cells.indexOf("u20"),22);assert.equal(t.cells.indexOf("u21"),23);assert.equal(t.cells.indexOf("u15"),17);assert.equal(t.cells.indexOf("u24"),21);
 assert.deepEqual(t.cells.slice(0,10),big.slice(0,10));assert.deepEqual(t.cells.slice(35),big.slice(35));
 assert.deepEqual([...t.cells].sort(),[...big].sort());
}
{
 // Gaps are filled from the back, and a row with a gap moves along like any other.
 const free={...board,analyse:()=>({links:[],misses:[],outlook:[]})},gaps=Array.from({length:25},(_,i)=>i===7||i===11||i>21?null:"u"+i);
 const t=fillGaps({cells:gaps,elements:{}},free,["u21"]);
 assert.equal(t.cells[7],"u20");assert.equal(t.cells[11],"u19");assert.equal(t.cells[21],"u21","The carry stays");
 assert.deepEqual([...t.cells.filter(Boolean)].sort(),[...gaps.filter(Boolean)].sort());
 assert.equal(fillGaps({cells:t.cells.slice(0,19),elements:{}},free),null,"Nothing to fill");
 const [m]=shiftGroup({cells:gaps,elements:{}},free,"u6",1);assert.equal(m.cells[7],"u6");assert.equal(m.cells[8],null);assert.equal(m.cells[9],"u8");
 // The empty place next to the carry gets used.
 const open=cells.slice();open[3]=null;open.push("c3");
 const seen=c=>{const links=[];c.forEach((id,i)=>{if(id&&i%5<4&&units[id].trait.type&&c[i+1])links.push({from:i,to:i+1})});return {links,misses:[],outlook:[]}};
 const holes={...board,analyse:seen,snapshot:()=>({state:{units},combat:{},estimateDpsByUnit:async(_,s,{positions})=>{const c=[];for(const [id,p] of positions)c[p]=id;const at=c.indexOf("c4");return new Map(cells.map(id=>[id,id==="c4"?100*(c[at-1]?strength(c[at-1]):0)+1:1]))}})};
 const r=await search(holes,{cells:open,elements:{}},()=>true);
 assert.ok(r.best.cells[r.best.cells.indexOf("c4")-1],"Someone stands next to the carry now");assert.ok(r.best.stats.focus>=901);
}
console.log("PASS final round: best places first, carry stays, no wasted targets, swaps add up, round after round, cancel");
