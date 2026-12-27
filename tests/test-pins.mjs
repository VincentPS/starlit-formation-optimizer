import assert from "node:assert/strict";
import {pathToFileURL} from "node:url";
import {resolve} from "node:path";
const load=k=>import(pathToFileURL(resolve(process.argv[2],"src/renderer",k)));
const {normalizePinboardState,placePin,pinUnitBonuses,boardPins,kindCapacity}=await load("systems/pinboard.js");
const {allocate,validPlan,inventoryKey,layoutKey}=await load("ui/pin-plan.mjs");
const input=normalizePinboardState({boards:["attack","critRate","critMult","speed","ability","all"],
 pins:{x:50,y:200},stickers:{x:12,y:65}});
placePin(input,"attack","x",.2,.25);
placePin(input,"attack","x",.7,.1,4,"sticker");
assert.equal(pinUnitBonuses(input,"x").attack,.8);
const check=inventoryKey(input);
const score=(id,b)=>Object.values(b).reduce((a,x)=>a+Math.log(1+x),0);
for(const fill of [true,false]){
 for(const boards of [input.boards,["critRate"],["attack"]]){
  const result=allocate(input,["x","y"],boards,fill,score);
  assert.equal(inventoryKey(input),check);
  assert.ok(validPlan(input,result));
  assert.ok(validPlan(result,input));
  for(const key of boards)for(const kind of ["pin","sticker"])
   assert.equal(boardPins(result,key,kind).length,kindCapacity(kind));
  for(const x of input.placed)if(fill||!boards.includes(x.board))assert.deepEqual(result.placed.find(y=>y.id===x.id),x);
  assert.equal(new Set(result.placed.map(x=>x.id)).size,result.placed.length);
  assert.equal(layoutKey(normalizePinboardState(result)),layoutKey(result));
 }
}
assert.equal(validPlan(input,{placed:[{...input.placed[0],unitId:"unknown"}]}),false);
assert.equal(validPlan(input,{placed:[{...input.placed[0],board:"unknown"}]}),false);
console.log("PASS six board caps, stickers, locked boards, inventory, round trip, fill only and isolation");
