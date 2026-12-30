import assert from "node:assert/strict";
import {search,tidyBoosts,unusedBoosts} from "../mod/optimizer.mjs";
// Everyone buffs the character to the right. The last one in a row would waste it.
const strong={type:"trait_potency_add",value:30},attack={type:"attack_mult",value:1.2};
const make=(types,elements={})=>Object.fromEntries(types.map((trait,i)=>["c"+i,{id:"c"+i,element:elements["c"+i]||(i%2?"fire":"water"),elementOptions:["fire","water"],trait:trait||{}}]));
const rowsOf=(c,e,u)=>Array.from({length:c.length/5},(_,r)=>{const own=new Set(c.slice(r*5,r*5+5).map(id=>e[id]||u[id].element));return {full:own.size===1}});
const boardFor=(units,extra={})=>({mode:"Focus DPS",runs:1,turbo:true,focus:"c10",name:id=>id,progress(){},linkValue:()=>.1,
 analyse:(c,e)=>({links:c.flatMap((id,i)=>i%5<4&&units[id].trait.type?[{from:i,to:i+1}]:[]),misses:c.flatMap((id,i)=>i%5===4&&units[id].trait.type?[{from:i}]:[]),outlook:rowsOf(c,e,units)}),...extra});
// c0 strengthens c1, who strengthens c2. c10 is the carry, fed by nobody.
const types=[strong,strong,attack,attack,null, attack,attack,attack,attack,null, null,null,null,null,null];
const cells=types.map((_,i)=>"c"+i),plan={cells,elements:{}};
{
 const units=make(types),board=boardFor(units);
 assert.equal(unusedBoosts(cells,board.analyse(cells,{}).links,units),1);
 const t=tidyBoosts(plan,board,units,["c10"]);
 assert.equal(t.unused,0);assert.equal(t.cells.indexOf("c10"),10,"The carry stays");
 assert.deepEqual([...t.cells].sort(),[...cells].sort());assert.equal(board.analyse(t.cells,{}).misses.length,0);
 // Nothing to gain: left alone.
 assert.equal(tidyBoosts({cells:t.cells,elements:{}},board,units,["c10"]),null);
}
{
 // Whoever feeds the carry stays, also when that leaves a buff unused.
 const units=make(types),board=boardFor(units);const t=tidyBoosts(plan,board,units,["c2"]);
 if(t)for(const id of ["c0","c1","c2"])assert.equal(t.cells.indexOf(id),cells.indexOf(id));
}
{
 // A full row stays full.
 const units=make(types,Object.fromEntries([0,1,2,3,4].map(i=>["c"+i,"fire"])));const board=boardFor(units);
 const t=tidyBoosts(plan,board,units,["c10"]);
 if(t)assert.ok(rowsOf(t.cells,{},units)[0].full);
}
for(const [dps,accepted] of [[100,true],[99,false]]){
 const units=make(types);const board=boardFor(units,{snapshot:()=>({state:{units},combat:{},estimateDpsByUnit:async(_,s,{positions})=>{
  const c=[];for(const [id,p] of positions)c[p]=id;
  const same=c.every((x,i)=>x===cells[i]),tidy=unusedBoosts(c,boardFor(units).analyse(c,{}).links,units)===0&&c[10]==="c10";
  return new Map(cells.map(id=>[id,id==="c10"?(same?100:tidy?dps:50):1]));
 }})});
 const r=await search(board,plan,()=>true);
 assert.equal(r.unused,1);assert.equal(Boolean(r.best),accepted,"Same DPS is enough, less is not");
 if(accepted)assert.equal(r.best.unused,0);
}
console.log("PASS ability strength: counted, put to use, carry and full rows untouched, never at the cost of DPS");
