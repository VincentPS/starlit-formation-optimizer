import assert from "node:assert/strict";
import {makeProbe,goals,objective,safeguards,validBuild} from "../mod/goals.mjs";
const base={focus:100,second:20,team:500,attack:1000,crit:75,rows:2};
const other={focus:110,second:30,team:480,attack:1200,crit:100,rows:3};
assert.equal(goals.length,23);
assert.ok(Math.abs(objective({mode:"Dual Carry",share:70},other,base)-1.22)<1e-10);
assert.equal(objective({mode:"Custom",weights:{attack:100,crit:0}},other,base),1.2);
assert.deepEqual(safeguards({mode:"Pure Hypercarry"}),["focus"]);
assert.deepEqual(safeguards({mode:"Custom",keepTeam:false}),["focus"]);
assert.equal(validBuild({mode:"Custom",capCrit:true},base,base),false);
assert.equal(validBuild({mode:"Custom",keepRows:true},base,other),false);
const p=makeProbe("a",120,true);
const buff=sourceId=>({sourceId,expiresAt:16000});
const u={id:"a",currentAttack:200,currentSpeed:2000,currentCritRate:90,currentCritMult:4,traitPotencyBonus:10,activeBuffs:[buff("b"),buff("b"),buff("a")]};
p.attach([u,{id:"b",activeBuffs:[buff("c")]}],15);
for(let s=1;s<=135;s++){
 const clock=s*1000;
 p.observe(u,clock);
 p.damage(100,clock);
 p.hit(clock,[[2,1,0,0,1.5]],200,1,4,1);
}
p.finish();
const stats=p.read(1);
assert.deepEqual(stats,{attack:200,speed:2,crit:90,critMult:4,uptime:0,stacks:0,potency:10,network:0,peak:1200,burst:100,critHit:1200,steady:100});
console.log("PASS: metrics, guard options, 23 goals, custom and dual scoring");
globalThis.innerWidth=1920;globalThis.innerHeight=1080;
function element(parent,tag,cls,text){
 const e={tag,className:cls,textContent:text,children:[],dataset:{},style:{},setAttribute(k,v){this[k]=v},append(n){this.children.push(n)},replaceChildren(...args){this.children=args},getBoundingClientRect:()=>({bottom:210,left:250}),matches:()=>false,showPopover(){},hidePopover(){},focus(){},showModal(){this.open=true},close(){this.open=false;this.onclose?.()},remove(){},querySelector(){return null},click(){this.onclick?.()}};
 parent?.append(e);return e;
}
function button(parent,cls,text,action){const b=element(parent,"button",cls,text);b.onclick=action;return b}
globalThis.document={head:element(),body:element(),createElement:()=>element()};
const mem=new Map();
globalThis.localStorage={getItem:k=>mem.get(k),setItem:(k,v)=>mem.set(k,v)};
const {createGoals}=await import("../mod/goal-ui.mjs");
const dialog=element(),bar=element();
const mode=createGoals({node:element,button,host:{dialog},bar});mode.attach(()=>{});
bar.children[0].click();
const [input,list]=dialog.children[0].children;
const choices=()=>list.children.filter(c=>c.tag==="button");
assert.equal(choices().length,23);
assert.ok(choices().every(c=>!c.children[0].innerHTML.includes("undefined")));
input.value="crit";input.oninput();assert.equal(choices().length,2);
input.value="Dual Carry";input.oninput();choices()[0].click();
assert.equal(mode.value,"Dual Carry");
const slider=bar.children[1].children[1].children[0];
slider.value="27";slider.oninput();slider.onchange();
assert.equal(mode.config().share,27);
input.value="Custom";input.oninput();choices()[0].click();
const config=document.body.children.at(-1);
assert.ok(config.open);
const grid=config.children[1].children[1];
assert.equal(grid.children.length,9);
const first=grid.children[0].children[1];first.value="88";first.oninput();
config.children[2].children.at(-1).click();assert.equal(mode.config().weights.attack,88);
console.log("PASS: menu, icons, search, Dual Carry slider and Custom save in mock UI");
