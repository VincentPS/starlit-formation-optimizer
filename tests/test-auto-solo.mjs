import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
// The two game modules are replaced by small stand-ins.
const stand=`const G=globalThis.game;export const SOLO_ALL={members:30},soloAllIds=s=>Object.keys(s.units).filter(id=>(s.best[id]||0)<3),soloAllOpen=()=>G.open,
soloReach=(s,u)=>{G.fights++;return Math.min(300,u.power+(s.worn[u.id]||0)*50)},isSpecialUnit=id=>id==="angel",soloFight=(s,u,b,r,o)=>{if(o.goal!==Infinity||o.seconds!==20)throw Error("goal");return u.power},raidMemberIds=()=>[],satelliteBest=(s,id)=>s.best[id]||0,
satelliteDefinition=()=>({base:3,duration:20,angels:[{total:100},{total:200},{total:300},{total:999}]}),satelliteEquipped=(s,id)=>s.worn[id]?{order:s.worn[id]}:null;`;
globalThis.game={open:false,fights:0};
const url=code=>"data:text/javascript,"+encodeURIComponent(code),fake=url(stand);
const source=readFileSync(new URL("../mod/auto-solo.mjs",import.meta.url),"utf8").replace("../systems/satellite-all.js",fake).replace("../systems/satellite.js",fake);
const {createSolo,createPicker,createEstimates,closest,needText}=await import(url(source));
const settle=()=>new Promise(done=>setTimeout(done));
{
 const state={units:Object.fromEntries([["weak",50],["mid",240],["ten",301],["top",9000],["angel",999],["full",999],["same",150]].map(([id,power])=>[id,{id,power}])),best:{full:3,same:1},worn:{},satellite:null};
 state.satellite=state;
 const all=createEstimates(state,()=>({}),async()=>{}),next=createPicker(all),done=new Set();
 let pick=await next(done);assert.equal(pick.id,"top");assert.equal(pick.left,3,"Only characters who beat their own record");
 assert.deepEqual((await all()).map(x=>x.id),["top","ten","mid","same","weak"],"Strongest first, also past the last angel");
 const near=closest(await all());assert.equal(near.ready,2);assert.deepEqual(near.short.map(x=>x.id+" "+needText(x.need)),["mid Needs 1.3× damage","same Needs 2.0× damage","weak Needs 6.0× damage"]);
 assert.equal(closest(await all(),1).short.length,1);
 assert.equal(needText(1234.5),"Needs 1,235× damage");assert.equal(needText(Infinity),"No damage yet");
 done.add("top");pick=await next(done);assert.equal(pick.id,"ten");state.best.ten=3;
 const before=game.fights;pick=await next(done);assert.equal(pick.id,"mid");assert.equal(game.fights,before,"Estimates are reused");
 done.add("mid");assert.equal(await next(done),null);
 done.delete("mid");state.best.mid=2;assert.equal(await next(done),null);
 state.worn.mid=2;pick=await next(done);assert.equal(pick.id,"mid","Goes again with a new angel");assert.equal(pick.count,3);
}
function fixture(order){
 const state={battleMode:"normal",battlePhase:"battle"};let pending=null,serial=0;
 const g={state,started:[],refuse:0,blocked:false,last:null,seen:[]};
 const host={state:()=>state,blocked:()=>g.blocked,open:()=>game.open,
  next:async done=>{g.seen=[...done];if(g.fail)throw Error("x");const id=order.find(x=>!done.has(x));return id?{id,left:1}:null},
  start(id){if(g.refuse>0){g.refuse--;return false}g.started.push(id);Object.assign(state,{battleMode:"solo",battlePhase:"battle",soloRun:{id:"s"+ ++serial,result:null}});return true}};
 g.solo=createSolo(host,s=>g.last={...s},fn=>{assert.equal(pending,null);pending=fn;return 1},()=>pending=null);
 g.tick=async()=>{const fn=pending;pending=null;fn?.();await settle()};g.idle=()=>pending===null;
 g.finish=async result=>{state.battlePhase="result";state.soloRun.result={record:true,equippedNow:false,complete:false,...result};await g.tick()};
 return g;
}
{
 game.open=false;const g=fixture(["a","b"]);assert.ok(g.solo.start());assert.equal(g.solo.start(),false);await settle();
 await g.tick();assert.deepEqual(g.started,["a"]);await g.tick();assert.equal(g.last.phase,"fighting");assert.equal(g.started.length,1);
 await g.finish({equippedNow:true});await g.tick();assert.deepEqual(g.started,["a","a"],"Stronger now, so she goes again");
 await g.finish({record:false});await g.tick();assert.deepEqual(g.started,["a","a","b"]);
 await g.finish({complete:true,equippedNow:true});
 assert.equal(g.last.phase,"none");assert.deepEqual([g.last.fights,g.last.records],[3,2]);assert.ok(g.idle());
}
{
 const g=fixture(["a","b"]);g.solo.start();await settle();await g.tick();game.open=true;await g.finish({complete:true});
 assert.equal(g.last.phase,"open","Hands over to the game's own button");assert.deepEqual(g.started,["a"]);assert.equal(g.solo.start(),false);game.open=false;
}
{
 const g=fixture(["a"]);g.solo.start();await settle();g.blocked=true;await g.tick();assert.equal(g.started.length,0);assert.equal(g.last.phase,"waiting");
 g.blocked=false;g.refuse=2;await g.tick();await g.tick();await g.tick();assert.deepEqual(g.started,["a"]);
 g.state.battlePhase="result";g.state.soloRun.result={record:true};g.state.isResultPaused=true;await g.tick();assert.equal(g.last.phase,"paused");assert.equal(g.last.fights,0);
 g.state.isResultPaused=false;await g.tick();assert.equal(g.last.fights,1);
}
for(const change of [s=>s.battleMode="normal",s=>s.battleMode="challenge",s=>s.soloRun={id:"other"}]){
 const g=fixture(["a"]);g.solo.start();await settle();await g.tick();change(g.state);await g.tick();assert.equal(g.last.phase,"left");assert.ok(g.idle());
}
{
 const g=fixture(["a"]);g.solo.start();g.solo.stop();await settle();await g.tick();assert.equal(g.started.length,0,"Stopped while choosing");assert.equal(g.last.phase,"stopped");
 g.refuse=99;g.solo.start();await settle();for(let i=0;i<20;i++)await g.tick();assert.equal(g.last.phase,"stalled");
 g.fail=true;const log=console.error;console.error=()=>{};g.solo.start();await settle();console.error=log;assert.equal(g.last.phase,"stalled");
}
console.log("PASS auto solo: best first, own records only, new angel, handover, pause, refusal, leaving and stopping");
