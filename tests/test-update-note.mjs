import assert from "node:assert/strict";
import {newer,watch} from "../mod/update-note.mjs";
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
 assert.equal(r.told[0][1],"Restart the game to install it");assert.deepEqual(r.waits.slice(0,2),[300000,3600000]);
 assert.ok(r.urls.every(u=>u==="https://api.github.com/repos/VincentPS/starlit-formation-optimizer/releases/latest"));
}
assert.match((await run([release("v1.4.4")],{automatic:false})).told[0][1],/^Automatic updates are off/);
{
 let tries=0;await run([release("v1.4.4"),release("v1.4.4")],{tell:async()=>{tries++;return tries>1}});
 assert.equal(tries,2,"Tries again when there was no quiet moment");
}
console.log("PASS update note: newer versions, once each, hourly, offline, unfinished releases and updates switched off");
