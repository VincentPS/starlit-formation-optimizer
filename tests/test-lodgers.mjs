import assert from "node:assert/strict";
import {search} from "../mod/optimizer.mjs";
import {matches} from "../mod/live-dps.mjs";
// "guest" shares the place of "a": no place of its own, but its damage counts.
const unit=(id,position)=>({id,position,element:"fire",elementOptions:["fire"],trait:{}});
const units={a:unit("a",0),b:unit("b",1),c:unit("c",2)},guest={...unit("guest",3),host:units.a};
const plan={cells:["a","b","c",null,null],elements:{}};
let seen=0;
const board={mode:"Balanced",runs:1,turbo:true,focus:"",name:id=>id,progress(){},linkValue:()=>.1,
 analyse:()=>({misses:[],outlook:[],links:[]}),
 snapshot:()=>({state:{units,lodgers:{guest}},combat:{},estimateDpsByUnit:async(state,_,{positions})=>{
  assert.equal(state.units.guest.host.id,"a");assert.ok(!positions.has("guest"));seen++;
  return new Map([["guest",1000],["a",positions.get("a")===2?120:100],["b",10],["c",10]]);
 }})};
const r=await search(board,plan,()=>true);
assert.ok(seen);assert.equal(r.focus,"a","A guest is never the focus");
assert.equal(r.base.team,1120);assert.equal(r.best.cells[2],"a");assert.ok(!r.best.cells.includes("guest"));
assert.ok(matches(plan,[...Object.values(units),guest]));
assert.ok(!matches(plan,[units.a,units.b,guest]));
console.log("PASS characters sharing a place: damage counts, never moved or picked as focus");
