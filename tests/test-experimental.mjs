import assert from "node:assert/strict";
import {search,runOptimizer} from "../mod/optimizer.mjs";
const plan={cells:["a","b","c","d","e"],elements:{}};
const units=Object.fromEntries(plan.cells.map(id=>[id,{id,element:"fire",elementOptions:["fire"],trait:{}}]));
const model={outlook:[],links:[],misses:[]};
let commits=[],choice="",bad=false,screen=null;
const board={name:id=>id,focus:"a",mode:"Focus DPS",runs:2,
  snapshot:()=>({state:{units},combat:{},estimateDpsByUnit:async(_,seconds,{positions,samples})=>{
    const moved=positions.get("a")!==0;
    const x=moved?(samples===15?47:52.05):46.18;
    return new Map([["a",x*1e9],["b",4e7]]);
  }}),analyse:()=>bad?{...model,misses:[{from:0}]}:model,
  progress:()=>{},getDraft:()=>plan,wholePlan:x=>x,isOpen:()=>true,unpick:()=>{},say:()=>{},
  passDone:(i,c)=>{screen=c.stats.focus},commit:d=>commits.push(d),
  compare:async report=>{assert.equal(report.best,null);return choice}};
const original=globalThis.setTimeout;
try{
 globalThis.setTimeout=fn=>queueMicrotask(fn);
 const r=await search(board,plan,()=>true);
 assert.equal(r.best,null);
 assert.equal(r.candidate.preliminary.focus,screen);
 assert.equal(screen,52.05e9);
 assert.equal(r.candidate.stats.focus,47e9);
 assert.equal(r.base.focus,46.18e9);
 assert.ok(r.candidate.fresh.focus<r.holdout.focus);
 assert.match(r.candidate.reasons.join(" "),/Extra 10/);
 for(choice of ["","preview","candidate"])await runOptimizer(board);
 assert.equal(commits.length,0);
 choice="use-anyway";
 let shown;
 await runOptimizer({...board,turbo:true,compare:async report=>{
   shown=report.candidate.cells;assert.equal(report.best,null);return choice;
 }});
 assert.equal(commits.length,1);
 assert.deepEqual(commits.pop().cells,shown);
 choice="experimental";
 await runOptimizer(board);
 assert.equal(commits.length,1);
 assert.deepEqual(commits[0].cells,r.candidate.cells);
 await runOptimizer({...board,compare:async()=>{bad=true;return choice}});
 assert.equal(commits.length,1);
 bad=false;
 const loss={...board,turbo:true,compare:async report=>{
   assert.equal(report.best,null);assert.ok(report.candidate.stats.team<report.base.team);return "use-anyway";
 },snapshot:()=>({state:{units},combat:{},estimateDpsByUnit:async(_,s,{positions})=>new Map([["a",plan.cells.every((id,i)=>positions.get(id)===i)?100:75]])})};
 await runOptimizer(loss);
 assert.equal(commits.length,2);
 await runOptimizer({...loss,rosterOk:()=>false,question:async()=>""});
 assert.equal(commits.length,2);
 console.log("PASS: explicit Turbo loss preview and stale roster guard");
 console.log("PASS: provisional winner, extra-10 rejection, strict block, opt-in and final zero-waste guard");
}finally{globalThis.setTimeout=original}

