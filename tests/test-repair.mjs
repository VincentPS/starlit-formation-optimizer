import assert from "node:assert/strict";
import {search,runOptimizer,repairs} from "../mod/optimizer.mjs";
const ids=["a","b","c","d","e"],plan={cells:ids,elements:{}};
const units=Object.fromEntries(ids.map(id=>[id,{id,element:"fire",elementOptions:["fire"],trait:{}}]));
const analyse=cells=>({outlook:[],links:[],misses:cells[0]==="a"?[{from:0}]:[]});
const board={name:id=>id,mode:"Focus DPS",focus:"a",analyse,progress:()=>{},getDraft:()=>plan,wholePlan:x=>x,isOpen:()=>true,unpick:()=>{},say:()=>{}};
const fake=(fn)=>({...board,snapshot:()=>({state:{units},combat:{},estimateDpsByUnit:async(_,seconds,{positions,samples})=>{
  const [focus,team]=positions.get("a")===0?[100,200]:fn(positions,samples);
  return new Map([["a",focus],["b",team-focus]]);
}})});
const original=globalThis.setTimeout;
try{
 globalThis.setTimeout=fn=>queueMicrotask(fn);
 for(const mode of ["Balanced","Focus DPS","Team DPS"]){
  for(const fn of [()=>[99,300],()=>[110,199],()=>[51,102],(_,n)=>n===15?[101,201]:[120,230]]){
    const res=await search({...fake(fn),mode},plan,()=>true);
    assert.equal(res.minimum,2);
    assert.equal(res.best,null);
    assert.equal(res.repair,null);
  }
 }
 const improving=fake(pos=>[100+[...pos].filter(([k,v])=>ids[v]!==k).length,250]);
 let applied=null;
 await runOptimizer({...improving,compare:async({best,repair,minimum})=>{
   assert.equal(minimum,2);assert.equal(repair.moved,2);assert.ok(best.stats.focus>=repair.stats.focus);
   return "repair";
 },commit:d=>applied=d});
 assert.equal(analyse(applied.cells).misses.length,0);
 assert.equal(applied.cells.filter((x,i)=>ids[i]!==x).length,2);
 assert.equal(ids[0],"a");
 assert.deepEqual(repairs(plan,()=>({outlook:[],links:[],misses:[{from:0}]}),"a"),[]);
 // Compare assignment results with exhaustive enumeration on small boards.
 function perms(a){return a.length?a.flatMap(x=>perms(a.filter(k=>k!==x)).map(rest=>[x,...rest])):[[]]}
 const permutations=perms(ids);
 for(let v=1;v<=40;v++){
   const check=cells=>({outlook:[],links:[],misses:cells.flatMap((id,i)=>
     ((v*(i+3)+ids.indexOf(id)*7+i*ids.indexOf(id))%13)<4?[{from:i}]:[])});
   const expected=Math.min(...permutations.filter(c=>!check(c).misses.length).map(c=>c.filter((x,i)=>x!==ids[i]).length));
   const results=repairs(plan,check,"a");
   assert.equal(results[0]?.moved??Infinity,expected);
   for(const c of results)assert.equal(c.moved,expected);
 }
 console.log("PASS 40 minimum-move comparisons, both DPS guards, extra seeds, repair preview, infeasible board");
}finally{globalThis.setTimeout=original}

