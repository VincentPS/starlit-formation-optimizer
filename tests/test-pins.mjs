import assert from "node:assert/strict";
import {pathToFileURL,fileURLToPath} from "node:url";
import {dirname,join} from "node:path";
import {copyFileSync,mkdirSync,mkdtempSync,openSync,readSync,rmSync,writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
// Pass the installed app.asar. Only the game's JavaScript is unpacked, to a temporary folder.
const archive=openSync(process.argv[2],"r"),root=mkdtempSync(join(tmpdir(),"pin-test-"));
process.on("exit",()=>rmSync(root,{recursive:true,force:true}));
function read(position,size){const b=Buffer.alloc(size);assert.equal(readSync(archive,b,0,size,position),size);return b}
const sizes=read(0,16),start=8+sizes.readUInt32LE(4);
function unpack(tree,folder){
 mkdirSync(folder,{recursive:true});
 for(const [name,item] of Object.entries(tree.files)){
  if(item.files)unpack(item,join(folder,name));
  else if(name.endsWith(".js")&&!item.unpacked)writeFileSync(join(folder,name),read(start+Number(item.offset),item.size));
 }
}
unpack(JSON.parse(read(16,sizes.readInt32LE(12))).files.src.files.renderer,join(root,"src/renderer"));
writeFileSync(join(root,"package.json"),'{"type":"module"}');
copyFileSync(join(dirname(fileURLToPath(import.meta.url)),"../mod/pin-plan.mjs"),join(root,"src/renderer/ui/pin-plan.mjs"));
copyFileSync(join(dirname(fileURLToPath(import.meta.url)),"../mod/signature-reach.mjs"),join(root,"src/renderer/ui/signature-reach.mjs"));
const load=k=>import(pathToFileURL(join(root,"src/renderer",k)));
const {normalizePinboardState,placePin,pinUnitBonuses,boardPins,kindCapacity}=await load("systems/pinboard.js");
const {allocate,validPlan,inventoryKey,placesKey,layoutKey}=await load("ui/pin-plan.mjs");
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
{
 // A pin that drops meanwhile does not get in the way. Moving one, or having too few, does.
 const plan=allocate(input,["x","y"],input.boards,false,score),later=structuredClone(input);
 later.pins.x+=3;later.pins.z=1;later.stickers.y++;
 assert.equal(placesKey(later),placesKey(input));assert.ok(validPlan(later,plan));
 placePin(later,"attack","y",.5,.5);assert.notEqual(placesKey(later),placesKey(input));
 assert.equal(validPlan({...input,pins:{x:1,y:1}},plan),false);
}
assert.equal(validPlan(input,{placed:[{...input.placed[0],unitId:"unknown"}]}),false);
assert.equal(validPlan(input,{placed:[{...input.placed[0],board:"unknown"}]}),false);
console.log("PASS six board caps, stickers, locked boards, inventory, round trip, fill only and isolation");
{
 // The builder never proposes something worse, and finds the characters who feed the carry through others.
 const {buildPins}=await load("ui/pin-plan.mjs");
 const trait=(target)=>({type:"trait_potency_add",value:30,duration:15,target});
 const make=(id,position,t)=>({id,position,element:"fire",constellation:1,trait:t,equipmentCombat:{},starMultiplier:1,relicBonuses:{},achievementBonuses:{}});
 // far feeds near, near feeds carry. idle does nothing for anyone.
 const units={far:make("far",0,trait("right")),near:make("near",1,trait("right")),carry:make("carry",2,{type:"attack_mult",value:1.2,duration:15,target:"self"}),idle:make("idle",12,trait("left"))};
 const boards=["attack","critRate","critMult","speed","ability","all"],own={far:200,near:200,carry:200,idle:200};
 const dps=(state)=>{const b=id=>pinUnitBonuses(state.pinboard,id);return new Map([["carry",1e6*(1+b("carry").attack)*(1+b("near").ability)*(1+b("far").ability)**2],["near",1],["far",1],["idle",1]])};
 const run=(pinboard,mode="Focus DPS")=>buildPins({state:{units,pinboard},combat:{getBaseStats:()=>({attack:10,speed:1000,critRate:0,critMult:2}),getRowBonuses:()=>new Map()},estimateDpsByUnit:async s=>dps(s)},
   {scope:"allBoards",fill:false,focus:"carry",mode},()=>true,()=>{});
 const empty=normalizePinboardState({boards,pins:own,stickers:{}}),a=await run(empty);
 const ability=id=>boardPins(a.plan,"ability","pin").filter(x=>x.unitId===id).length;
 assert.ok(a.after.focus>a.baseline.focus);assert.ok(ability("far")>ability("near"),"The indirect helper is worth the most");assert.equal(ability("idle"),0);
 assert.equal(boardPins(a.plan,"attack","pin").every(x=>x.unitId==="carry"),true);
 const again=await run(a.plan);assert.ok(again.after.focus>=again.baseline.focus,"Never worse than the current board");
 assert.equal(layoutKey(again.plan),layoutKey(a.plan),"The best board stays as it is");
}
console.log("PASS pin builder: never worse, indirect helpers and an unchanged best board");
{
 // Signature jewels that reach further than the arrows, played with the game's own rules.
 const {signatureReach}=await load("ui/signature-reach.mjs"),{getEquipmentModifiers,generateEquipment}=await load("systems/equipment.js");
 const wear=(id,trait)=>{
  const unit={id,trait,rare:Number(id[4])},item={...generateEquipment({nextId:1},unit,"jewel",{quality:6,signature:true,random:()=>.5,now:0}),instanceId:"j"};
  return {...unit,equipmentCombat:getEquipmentModifiers({byUnit:{[id]:{items:[item],equipped:{jewel:"j"}}}},id)};
 };
 const septi=signatureReach(wear("rare3-rare3_32",{type:"speed_mult",target:"down down_left",value:1.4,duration:15}));
 assert.ok(septi.get("1,1")>5,"Six times as strong down right");assert.ok(Math.abs(septi.get("1,0")-1)<.01);
 assert.equal(signatureReach({id:"x",trait:{type:"speed_mult",target:"down",value:2},equipmentCombat:{}}).size,0,"No signature, nothing extra");
 assert.deepEqual([...signatureReach(wear("rare3-rare3_32",{type:"speed_mult",target:"down down_left",value:1.4,duration:15}))],[...septi],"The same answer every time");
 console.log("PASS signature reach: extra places, their strength, none without a signature and steady");
}
