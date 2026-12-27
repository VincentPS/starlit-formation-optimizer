import assert from "node:assert/strict";
import {createFarm,parseLimit} from "../mod/seal-farm.mjs";
// A small stand-in for the game: strong enough for every seal below `wall`.
function fixture({stage=20,wall=99,unlocked=31,ending=0}={}){
 const state={battleMode:"normal",battlePhase:"result",endingState:{}};
 let serial=0,pending=null,refuse=0,blocked=false;const started=[];
 const g={state,started,last:null,unlocked,
  set refuse(n){refuse=n},set blocked(v){blocked=v},
  begin(id){
   if(refuse>0){refuse--;return false}
   if(state.battlePhase!=="result"||state.endingOpen||state.endingState.pendingVictory||id>g.unlocked)return false;
   started.push(id);Object.assign(state,{battleMode:"challenge",battlePhase:"battle",challengeRun:{id:"r"+ ++serial,stage:{id},result:null}});
   return true;
  },
  finish(){
   const id=state.challengeRun.stage.id,defeated=id<wall;
   if(defeated&&id===g.unlocked)g.unlocked++;
   state.battlePhase="result";
   state.challengeRun.result={defeated,stageId:id,rewards:defeated?[{itemId:"attack_up",count:50},{itemId:"speed_up",count:13}]:[]};
   if(id===ending)state.endingState.pendingVictory={};
  },
  tick(){const fn=pending;pending=null;fn?.()},
  round(){g.finish();g.tick()}};
 g.farm=createFarm({state:()=>state,start:id=>g.begin(id),unlocked:()=>g.unlocked,blocked:()=>blocked},s=>g.last={...s,gained:{...s.gained}},
  fn=>{assert.equal(pending,null);pending=fn;return 1},()=>pending=null);
 g.go=options=>{g.begin(stage);return g.farm.start(options)};
 g.idle=()=>pending===null;
 return g;
}
{
 const g=fixture();assert.ok(g.go({}));
 g.tick();g.tick();assert.deepEqual(g.started,[20]);
 for(let i=0;i<5;i++)g.round();
 assert.deepEqual(g.started,Array(6).fill(20));
 assert.equal(g.last.wins,5);assert.deepEqual(g.last.gained,{attack_up:250,speed_up:65});
 assert.equal(g.farm.start({}),false);
 g.farm.stop();assert.ok(g.idle());g.finish();g.tick();assert.equal(g.started.length,6);
}
{
 const g=fixture();g.go({limit:3});
 for(let i=0;i<3;i++)g.round();
 assert.equal(g.last.phase,"done");assert.equal(g.last.wins,3);assert.equal(g.started.length,3);assert.ok(g.idle());
}
{
 const g=fixture({stage:31,wall:31});g.go({});g.round();
 assert.equal(g.last.phase,"failed");assert.equal(g.last.wins,0);assert.equal(g.started.length,1);
}
{
 const g=fixture({stage:30,wall:33});g.go({climb:true});
 for(let i=0;i<6;i++)g.round();
 assert.deepEqual(g.started,[30,31,32,33,32,32,32]);
 assert.equal(g.last.climb,false);assert.equal(g.last.wins,5);
}
{
 const g=fixture({stage:1,wall:1,unlocked:1});g.go({climb:true});g.round();assert.equal(g.last.phase,"failed");
}
{
 const g=fixture({stage:31});g.go({climb:true});g.finish();g.unlocked=31;g.tick();
 assert.deepEqual(g.started,[31,31],"Last seal repeats");
}
console.log("PASS seal farm: repeat, rewards, limit, failure, climb and fallback");
{
 const g=fixture();g.go({});g.finish();g.state.isResultPaused=true;g.tick();g.tick();
 assert.equal(g.last.phase,"paused");assert.equal(g.last.wins,0);
 g.state.isResultPaused=false;g.state.challengeSelecting=true;g.tick();assert.equal(g.started.length,1);
 g.state.challengeSelecting=false;g.blocked=true;g.tick();assert.equal(g.last.phase,"waiting");
 g.blocked=false;g.tick();assert.equal(g.last.wins,1);assert.equal(g.started.length,2);
}
{
 const g=fixture();g.go({});g.refuse=2;g.finish();g.tick();g.tick();g.tick();
 assert.equal(g.last.wins,1,"Counted once");assert.equal(g.started.length,2);
 g.refuse=99;g.finish();for(let i=0;i<20;i++)g.tick();
 assert.equal(g.last.phase,"stalled");assert.equal(g.last.wins,2);
}
for(const change of [s=>s.battleMode="normal",s=>s.battleMode="solo",s=>s.challengeRun={id:"other",stage:{id:5}}]){
 const g=fixture();g.go({});change(g.state);g.tick();assert.equal(g.last.phase,"left");assert.ok(g.idle());
}
{
 const g=fixture({stage:11,ending:11,unlocked:15});g.go({climb:true});g.round();g.tick();
 assert.equal(g.last.wins,1);assert.equal(g.started.length,1);
 g.state.endingState.pendingVictory=null;Object.assign(g.state,{battleMode:"normal",battlePhase:"battle",challengeRun:null});
 g.tick();assert.equal(g.started.length,1);
 g.state.battlePhase="result";g.tick();assert.deepEqual(g.started,[11,12]);
 g.round();assert.equal(g.last.wins,2);
}
{
 const g=fixture();assert.equal(g.farm.start({}),false,"No challenge running");
 assert.deepEqual(["",null,"5","0","-1","1.5","x","1234567"].map(v=>parseLimit(v??"")),[0,0,5,null,null,null,null,null]);
}
console.log("PASS seal farm: pause, retries, leaving, ending of seal 11 and input");
