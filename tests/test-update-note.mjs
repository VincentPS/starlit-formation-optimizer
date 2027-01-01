import assert from "node:assert/strict";
import {newer,note,watch} from "../mod/update-note.mjs";
for(const [a,b,want] of [["v1.4.4","1.4.3",true],["v1.5.0","1.4.9",true],["v2.0.0","1.9.9",true],["v1.4.10","1.4.9",true],["v1.4.3","1.4.3",false],["v1.4.2","1.4.3",false],["","1.4.3",false],["v1.4","1.4.3",false],["<b>9.9.9","1.4.3",false]])assert.equal(newer(a,b),want,a+" "+b);
const release=(tag,name="FormationOptimizer-Windows-x64.zip")=>({ok:true,json:async()=>({tag_name:tag,assets:[{name}]})});
async function run(answers,options={}){
 const told=[],waits=[],urls=[];let i=0;
 await watch("1.4.3",{times:answers.length,wait:async ms=>{waits.push(ms)},ask:async url=>{urls.push(url);const a=answers[i++];if(a instanceof Error)throw a;return a},tell:async(...x)=>{told.push(x);return true},...options});
 return {told,waits,urls};
}
{
 const r=await run([release("v1.4.3"),new Error("offline"),{ok:false},release("v1.4.4","notes.txt"),release("v1.4.4"),release("v1.4.4"),release("v1.4.5")]);
 assert.deepEqual(r.told.map(x=>x[0]),["Starlit QoL Toolkit 1.4.4 is available","Starlit QoL Toolkit 1.4.5 is available"],"Every version once, and only when it can be downloaded");
 assert.equal(r.told[0][1],"Restart the game to install it · Click to close");assert.deepEqual(r.waits.slice(0,2),[300000,900000]);
 assert.ok(r.urls.every(u=>u==="https://api.github.com/repos/VincentPS/starlit-formation-optimizer/releases/latest"));
}
assert.match((await run([release("v1.4.4")],{automatic:false})).told[0][1],/^Automatic updates are off/);
{
 let tries=0;await run([release("v1.4.4"),release("v1.4.4")],{tell:async()=>{tries++;return tries>1}});
 assert.equal(tries,2,"Tries again when there was no quiet moment");
}
{
 // The note about a newer version stays until it is clicked. The one after an update goes away by itself.
 const made=[];
 globalThis.document={hidden:false,querySelector:()=>null,getElementById:id=>id==="battle-skip"?{checkVisibility:()=>true}:null,body:{append(){}},
  createElement:()=>{const x={style:{},append(){},showPopover(){},gone:false,remove(){this.gone=true}};made.push(x);return x}};
 const soon=async()=>{},settle=()=>new Promise(done=>setTimeout(done,20));
 let closed=false;note("a","b",{wait:soon,stay:null}).then(()=>closed=true);await settle();
 assert.equal(closed,false,"Still there");assert.equal(made[0].gone,false);
 made[0].onclick();await settle();assert.ok(closed&&made[0].gone);
 assert.equal(await note("a","b",{wait:soon}),true);
 const seen=[];await watch("1.4.3",{times:1,wait:soon,ask:async()=>release("v1.4.4"),tell:async(...x)=>{seen.push(x[2].stay);return true}});
 assert.deepEqual(seen,[null]);delete globalThis.document;
}
console.log("PASS update note: newer versions, once each, every 15 minutes, offline, unfinished releases and updates switched off");
