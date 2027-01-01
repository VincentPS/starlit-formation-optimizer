import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
// Test only the scheduler. No running game, GUI or real timers needed.
const source=readFileSync(new URL("../mod/encounter.mjs",import.meta.url),"utf8");
const {createSearch,wanted}=await import("data:text/javascript,"+encodeURIComponent(source.slice(source.indexOf("const interval"),source.indexOf("export function mountEncounterSearch"))));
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
{
 // Lucky Reel: a standing rule. Waits for the second symbol, skips misses, plays out matches.
 const reelFixture=()=>{
  const a=fixture();a.view="spinning";a.host.reel=()=>a.view;a.count=0;
  a.host.skip=()=>{a.count++;a.view="spinning";a.state.currentEnemy={id:"n"+a.count}};
  return a;
 };
 let a=reelFixture();a.c.start([],false,true);assert.equal(a.c.active,true);assert.equal(a.last.reel,true);
 a.tick();a.tick();assert.equal(a.count,0,"No skip before the second symbol");assert.equal(a.last.phase,"searching");
 a.view="miss";a.tick();assert.equal(a.count,1);a.tick();assert.equal(a.count,1,"New battle spins first");
 a.view="none";a.tick();assert.equal(a.count,1);assert.equal(a.last.phase,"paused");
 a.view="match";a.tick();a.tick();assert.equal(a.last.phase,"reel");assert.equal(a.count,1);
 a.c.setRepeat(false);assert.equal(a.c.active,true,"Does not need Repeat");
 a.state.battlePhase="result";a.tick();assert.equal(a.last.phase,"results");
 a.state.battlePhase="battle";a.state.currentEnemy={id:"z"};a.view="miss";a.tick();assert.equal(a.count,2);
 for(const mode of ["challenge","solo"]){
  a.state.battleMode=mode;a.view="miss";a.tick();a.tick();assert.equal(a.count,2,"Never skips "+mode);assert.equal(a.last.phase,"paused");
 }
 a.state.battleMode="normal";a.view="miss";a.tick();assert.equal(a.count,3,"Continues afterwards");
 a.c.setReel(false);assert.equal(a.c.active,false);a.tick();assert.equal(a.count,3);assert.equal(a.last.reel,false);
 a=reelFixture();a.host.pool=()=>[{id:"t"}];a.c.start(["t"],false,true);
 assert.equal(a.count,1,"Other opponents are skipped at once");
 a.view="match";a.tick();assert.equal(a.count,2,"A reel match alone is not enough");
 a.state.currentEnemy={id:"t"};a.view="spinning";a.tick();a.tick();assert.equal(a.count,2);assert.equal(a.last.phase,"searching");
 a.view="miss";a.tick();assert.equal(a.count,3,"A chosen opponent alone is not enough");
 a.state.currentEnemy={id:"t"};a.view="match";a.tick();a.tick();assert.equal(a.count,3);assert.equal(a.last.phase,"reel","Both match");
 a.c.stop();assert.equal(a.last.reel,false,"Stop turns Reel off");
 a=reelFixture();a.host.pool=()=>[];a.c.start(["t"],false,true);assert.equal(a.last.phase,"unavailable");
 a=reelFixture();a.host.skip=()=>{a.count++;a.state.currentEnemy={id:"n"+a.count}};
 a.c.start(["t"],true);assert.equal(a.count,1);a.c.setReel(true);a.state.currentEnemy={id:"t"};a.tick();assert.equal(a.count,1,"Added to a running search");
 a.c.setReel(false);assert.equal(a.c.active,true,"The search itself continues");a.tick();assert.equal(a.last.phase,"fighting");a.state.currentEnemy={id:"z"};a.tick();assert.equal(a.count,2);
 a=reelFixture();a.c.start([],true,false);assert.equal(a.c.active,false);
}
{
 // The Demon Gate only comes after a battle that is played out. It is never skipped, and the search goes on afterwards.
 const a=fixture();let due=true;a.host.gate=()=>due;a.c.start("t",true);a.tick();a.tick();
 assert.equal(a.skips,0);assert.equal(a.last.phase,"gate");
 a.state.battlePhase="result";a.tick();assert.equal(a.last.phase,"results");
 due=false;Object.assign(a.state,{battleMode:"guest",battlePhase:"battle",currentEnemy:{id:"guest-gate"}});a.tick();a.tick();
 assert.equal(a.last.phase,"gate");assert.equal(a.c.active,true);assert.equal(a.skips,0);
 Object.assign(a.state,{battleMode:"normal",currentEnemy:{id:"a"}});a.tick();assert.equal(a.skips,1);
 const b=fixture();b.c.start("t",false);b.state.battleMode="guest";b.tick();assert.equal(b.last.phase,"special","A single search still ends");
}
{
 // A whole rarity, alone, with characters and with Reel. Hunt-only characters are not part of it.
 const make=order=>{
  const a=fixture();a.count=0;a.state.currentEnemy={id:"a",rare:1};
  a.host.pool=()=>[{id:"a",rare:1},{id:"s",rare:4},{id:"angel",rare:5},{id:"l",rare:5}];
  a.host.huntOnly=id=>id==="angel";
  a.host.skip=()=>{a.state.currentEnemy=order[a.count++]||{id:"end"+a.count,rare:1}};
  return a;
 };
 const c1={id:"c1",rare:1},s={id:"s",rare:4},angel={id:"angel",rare:5},l={id:"l",rare:5};
 let a=make([c1,s]);a.c.start([],false,false,[4]);a.tick();assert.equal(a.last.phase,"found");assert.equal(a.count,2);
 a=make([angel,l]);a.c.start([],false,false,[4,5]);a.tick();assert.equal(a.count,2,"An angel is not just any LR");assert.equal(a.last.phase,"found");
 a=make([angel]);a.c.start(["angel"],false,false,[4]);assert.equal(a.count,1,"Chosen by name it does count");
 a=make([l,s]);a.c.start([],true,false,[4]);a.tick();a.tick();assert.equal(a.count,2);assert.equal(a.last.phase,"fighting");
 a.c.setRepeat(false);assert.equal(a.c.active,false);
 a=make([s,c1,s]);a.host.reel=()=>a.view;a.view="match";a.c.start([],false,true,[4]);
 assert.equal(a.count,1,"A match with another rarity is skipped");a.tick();a.tick();assert.equal(a.count,1);assert.equal(a.last.phase,"reel");
 a.view="miss";a.tick();assert.equal(a.count,2);
 a=make([c1,angel,l]);let targets=["angel"];a.host.targets=()=>targets;a.c.start([],true,false,[0]);a.tick();
 assert.equal(a.count,2,"Finds the collection target, angels too");assert.equal(a.last.phase,"fighting");
 targets=["l"];a.tick();assert.equal(a.count,3,"Follows a new collection target");assert.equal(a.last.phase,"fighting");
 targets=[];a.tick();assert.equal(a.last.phase,"unavailable","Stops without collection targets");
 // Missing items: skips whoever has everything, alone and on top of a rarity or a character.
 const miss={c1:[],s:["lamp"],l:["star"]};
 a=make([c1,s]);a.host.missing=id=>miss[id]||[];a.c.start([],true,false,[9]);a.tick();assert.equal(a.count,2);assert.equal(a.last.phase,"fighting");
 miss.s=[];a.tick();assert.equal(a.count,3,"Skipped as soon as she has everything");
 a=make([s,l]);a.host.missing=id=>miss[id]||[];a.c.start([],false,false,[4,5,9]);a.tick();assert.equal(a.count,2,"A rarity and still missing something");assert.equal(a.last.phase,"found");
 a=make([]);a.host.missing=()=>[];a.c.start([],true,false,[9]);assert.equal(a.last.phase,"unavailable","Everyone has everything");
 assert.equal(wanted(new Set(),new Set(),l,{}),false,"Nothing chosen is not everyone");
 {
  // A collection target who just got her last item: skip her and go on, instead of stopping the search.
  const left={c1:["lamp"],l:["star"],s:[]};
  a=make([l,c1,s,l]);const others=a.host.pool();a.host.pool=()=>[...others,c1];a.host.targets=()=>["c1"];a.host.missing=id=>left[id]||[];a.c.start([],true,false,[0,9]);a.tick();
  assert.equal(a.last.phase,"fighting");const before=a.count;
  left.c1=[];a.tick();assert.ok(a.count>before,"Skipped as soon as she has everything");assert.notEqual(a.last.phase,"unavailable");assert.equal(a.c.active,true);
  const is=(ids,rares,u)=>wanted(new Set(ids),new Set(rares),u,a.host);
  assert.equal(is([],[0,9],c1),false);assert.equal(is([],[0,9],l),true,"Anyone else who misses something");assert.equal(is(["c1"],[9],l),true);assert.equal(is(["c1"],[9],s),false);
  left.c1=["lamp"];assert.equal(is(["c1"],[9],l),false,"First whoever you chose");
  left.c1=[];assert.equal(is([],[4,9],l),false,"Only the chosen rarity");
 }
 a=make([]);a.c.start([],true,false,[2]);assert.equal(a.last.phase,"unavailable");assert.equal(a.count,0);
}
console.log("PASS search by rarity, with characters, Repeat and Reel");
console.log("PASS Lucky Reel: second symbol, misses, matches, special battles and chosen opponents");
