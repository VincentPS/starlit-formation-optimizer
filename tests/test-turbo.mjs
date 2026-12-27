import assert from "node:assert/strict";
import {scanTurbo,search,runOptimizer} from "../mod/optimizer.mjs";
const ids=["a","b","c","d","e"];
const units=Object.fromEntries(ids.map(id=>[id,{id,element:"wind",elementOptions:["wind"],trait:{}}]));
const slots=[0,1,3,7,8],plan={cells:["a","b",null,"c",null,null,null,"d","e"],elements:{}};
const rank=id=>ids.indexOf(id);
function perms(a){return a.length?a.flatMap(x=>perms(a.filter(k=>k!==x)).map(rest=>[x,...rest])):[[]]}
const all=perms(ids);
function layout(order){const c=plan.cells.slice();slots.forEach((s,i)=>c[s]=order[i]);return c}
const common={mode:"Focus DPS",pass:0,focus:"a",turbo:true,progress:()=>{},name:id=>id,getDraft:()=>plan,wholePlan:x=>x,isOpen:()=>true,unpick:()=>{},say:()=>{}};
let viaCycle=false;
for(let v=0;v<=40;v++){
  const valid=(i,j)=>i===j||(v===0?(i+1)%5===j:((v*(i+3)+j*7+i*j)%13)<6);
  const analyse=c=>({outlook:[],links:[],misses:slots.flatMap((s,j)=>valid(rank(c[s]),j)?[]:[{from:s}])});
  const legal=all.filter(a=>!analyse(layout(a)).misses.length);
  const swaps=legal.filter(a=>a.filter((x,i)=>ids[i]!==x).length===2);
  const positions=new Set(legal.map(a=>a.indexOf("a")));
  const result=await scanTurbo(plan,{...common,analyse},units,new Map([["a",100]]),()=>true);
  assert.equal(result.report.swaps,swaps.length);
  assert.equal(result.report.positions,positions.size);
  if(!swaps.length&&positions.size>1)viaCycle=true;
  for(const t of result.pool){
    assert.equal(analyse(t.cells).misses.length,0);
    assert.deepEqual(t.cells.filter(Boolean).sort(),ids);
  }
}
assert.ok(viaCycle);
const analyse=c=>({outlook:[],links:[],misses:[]});
for(const [f,t] of [[90,210],[110,190],[110,210]]){
  const board={...common,analyse,snapshot:()=>({state:{units},combat:{},estimateDpsByUnit:async(_,s,{positions})=>{
    const moved=positions.get("a")!==0;
    return new Map([["a",moved?f:100],["b",moved?t-f:100]]);
  }})};
  const r=await search(board,plan,()=>true);
  if(f>100&&t>200)assert.ok(r.best);
  else{
    assert.equal(r.best,null);
    let writes=0;
    await runOptimizer({...board,compare:async()=>"experimental",commit:()=>writes++});
    assert.equal(writes,0);
  }
}
console.log("PASS Turbo: 41 exhaustive small-board checks, indirect positions, gaps, no loss, no experimental override");

