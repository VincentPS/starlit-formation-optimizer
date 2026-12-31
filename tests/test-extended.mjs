import {search} from "../mod/optimizer.mjs";
import assert from "node:assert/strict";
const ids=["a","b","c","d","e"],plan={cells:ids,elements:{}};
const units=Object.fromEntries(ids.map(id=>[id,{id,element:"fire",elementOptions:["fire"],trait:{}}]));
let count=0,passes=[],first=[];
const board={runs:6,mode:"Focus DPS",focus:"a",
 snapshot:()=>({mark:++count,state:{units:structuredClone(units)},combat:{},
  estimateDpsByUnit:async(_,seconds,{positions,samples})=>{
    if(samples===1&&first.length===passes.length)first.push(positions.get('a'));const moved=positions.get("a")!==0;
    return new Map([["a",moved?(120):100]]);
  }}),
 analyse:cells=>({outlook:[],links:[],misses:cells[0]==="e"?[{from:0}]:[]}),
 passDone:(i,winner)=>passes.push(winner.value),progress:()=>{}};
const r=await search(board,plan,()=>true);
assert.equal(count,1);
assert.deepEqual(passes,Array(6).fill(1.2));
assert.equal(first[0],0);
assert.ok(first.slice(1).every(i=>i>0));
assert.equal(r.base.focus,100);
assert.equal(r.best.stats.focus,120);
assert.equal(board.analyse(r.best.cells).misses.length,0);
assert.deepEqual(plan.cells,ids);
await assert.rejects(search(board,plan,()=>false),/Cancelled/);
console.log("PASS six searches, best carryover, single snapshot, original comparison, zero wasted, cancel");const originalTimer=globalThis.setTimeout;
try{
  globalThis.setTimeout=callback=>queueMicrotask(callback);
  for(let runs=1;runs<=6;runs++){
    let started=0,again=0;
    const result=await search({...board,runs,progress:label=>{
      if(label.endsWith("DPS…")){if(label.startsWith("Run "))started++;else again++}
    },roundDone:c=>assert.equal(c.value,1.2)},plan,()=>true);
    assert.equal(started,runs);
    assert.equal(again,1,"One more search from the better formation, and it stops when that brings nothing");
    assert.equal(result.best.stats.focus,120);
    assert.equal(board.analyse(result.best.cells).misses.length,0);
  }
  console.log("PASS run counts 1 through 6");
}finally{globalThis.setTimeout=originalTimer}
import {parseRuns,searchesFor} from "../mod/optimizer.mjs";
assert.deepEqual([["Balanced",true],["Balanced",false],["Mutual Links",true],["Zero Waste",true]].map(x=>searchesFor(...x)),[1,3,6,1]);
for(const value of ["","0","-1","1.5","50e2","9007199254740992"])assert.equal(parseRuns(value),null);
assert.equal(parseRuns("50"),50);
try{
  globalThis.setTimeout=callback=>queueMicrotask(callback);
  for(const stop of [3,50]){
    let completed=0, verified=false;
    const result=await search({...board,runs:50,passDone:(i,c)=>{
      assert.equal(i,++completed);assert.equal(c.value,1.2);
    },stopAfterRun:()=>completed===stop,verifying:()=>{verified=true}},plan,()=>true);
    assert.equal(completed,stop);
    assert.ok(verified);
    assert.equal(result.best.stats.focus,120);
    assert.equal(board.analyse(result.best.cells).misses.length,0);
    console.log("PASS",completed,"/ 50 with verification");
  }
}finally{globalThis.setTimeout=originalTimer}
