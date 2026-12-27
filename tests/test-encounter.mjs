import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
// Test only the scheduler. No running game, GUI or real timers needed.
const source=readFileSync(new URL("../mod/encounter.mjs",import.meta.url),"utf8");
const {createSearch}=await import("data:text/javascript,"+encodeURIComponent(source.slice(source.indexOf("const interval"),source.indexOf("export function mountEncounterSearch"))));
function fixture(){
 const state={battleMode:"normal",battlePhase:"battle",currentEnemy:{id:"a"}};
 const pool=["a","b","t"].map(id=>({id}));
 let pending=null,last=null,skips=0;
 const host={state:()=>state,button:{disabled:false},pool:()=>pool,blocked:()=>false,special:()=>false,skip:()=>{
  assert.equal(state.battleMode,"normal");
  assert.equal(state.battlePhase,"battle");
  assert.notEqual(state.currentEnemy.id,"t");
  skips++;state.currentEnemy={id:skips%2?"b":"t"};
 }};
 const c=createSearch(host,s=>last=s,fn=>{assert.equal(pending,null);pending=fn;return 1},()=>pending=null);
 return {c,state,host,get skips(){return skips},get last(){return last},tick(){const fn=pending;pending=null;fn?.()}};
}
{
 const a=fixture();a.c.start("t",false);a.tick();a.tick();
 assert.equal(a.skips,2);assert.equal(a.last.phase,"found");assert.equal(a.c.active,false);
 a.c.start("t",false);assert.equal(a.skips,2);
}
{
 const a=fixture();a.c.start("t",true);a.tick();
 for(let i=0;i<20;i++)a.tick();
 assert.equal(a.skips,2);assert.equal(a.last.phase,"fighting");
 a.state.battlePhase="result";a.tick();assert.equal(a.last.phase,"results");
 a.state.isResultPaused=true;a.tick();assert.equal(a.last.phase,"paused");
 a.state.isResultPaused=false;a.state.battlePhase="battle";a.state.currentEnemy={id:"t"};a.tick();
 assert.equal(a.skips,2);
 a.state.currentEnemy={id:"a"};a.tick();a.tick();assert.equal(a.skips,4);
 a.c.setRepeat(false);a.state.currentEnemy={id:"a"};a.tick();assert.equal(a.skips,4);
 assert.equal(a.c.active,false);
}
{
 const a=fixture();a.state.battlePhase="result";a.c.start("t",true);a.tick();assert.equal(a.skips,0);
 a.state.battlePhase="battle";a.host.button.disabled=true;a.tick();assert.equal(a.skips,0);
 a.host.button.disabled=false;a.host.blocked=()=>true;a.tick();assert.equal(a.skips,0);
 a.host.blocked=()=>false;a.tick();assert.equal(a.skips,1);
 a.c.stop();a.tick();assert.equal(a.skips,1);
}
for(const mode of ["challenge","solo","raid"]){
 const a=fixture();a.state.battleMode=mode;a.c.start("t",true);assert.equal(a.skips,0);assert.equal(a.c.active,false);
}
{
 const a=fixture();a.c.start("absent",true);assert.equal(a.last.phase,"unavailable");
 a.host.special=()=>true;a.c.start("t",true);assert.equal(a.skips,0);
 a.host.special=()=>false;a.host.skip=()=>{};a.c.start("t",true);
 assert.equal(a.last.phase,"stalled");assert.equal(a.c.active,false);
}
console.log("PASS encounter search, repeat, consecutive matches, results, pause, manual stop, special battles and unavailable targets");
{
 const a=fixture();
 a.c.start(["a","b","t","x"],true);assert.equal(a.c.active,false);
 a.c.start(["x","t","b"],false);assert.equal(a.skips,1);assert.equal(a.last.phase,"found");
 a.c.start(["b","a","t"],true);assert.equal(a.skips,1);
 for(const id of ["a","t","b"]){
  a.state.battlePhase="result";a.tick();
  a.state.battlePhase="battle";a.state.currentEnemy={id};a.tick();
  assert.equal(a.last.phase,"fighting");assert.equal(a.skips,1);
 }
 a.c.stop();assert.equal(a.c.active,false);
}
console.log("PASS multi-target, third match, limit and repeat");
