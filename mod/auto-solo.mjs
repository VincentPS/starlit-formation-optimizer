import {soloAllIds,soloAllOpen,soloReach,SOLO_ALL} from "../systems/satellite-all.js";
import {isSpecialUnit,raidMemberIds,satelliteBest,satelliteDefinition,satelliteEquipped} from "../systems/satellite.js";
const interval=300;

// Sends characters against the Satellite Angels one by one, through the game's own start function.
// It ends when the game's own "Challenge with everyone" button is unlocked, never before that.
export function createSolo(host,paint,schedule=setTimeout,clear=clearTimeout){
 let active=false,timer=null,phase="idle",run="",picked=null,choosing=false,tries=0,session=0;
 let done=new Set(),fights=0,records=0;
 const render=()=>paint({active,phase,fights,records,picked});
 function stop(reason="stopped"){
   if(timer!==null)clear(timer);
   timer=null;active=choosing=false;session++;phase=reason;render();
 }
 async function choose(){
   const mine=session;
   run="";picked=null;choosing=true;phase="choosing";
   try{
     const next=await host.next(done);
     if(mine!==session)return;
     choosing=false;picked=next;
     if(!next)stop(host.open()?"open":"none");
   }catch(error){console.error("Auto solo",error);if(mine===session)stop("stalled")}
 }
 function step(){
   const s=host.state();
   if(choosing)return;
   if(host.blocked()){phase="waiting";return}
   if(!run){
     if(!host.start(picked.id)){
       if(++tries>=20)return stop("stalled");
       phase="waiting";return;
     }
     tries=0;run=host.state().soloRun.id;phase="fighting";return;
   }
   if(s.battleMode!=="solo"||s.soloRun?.id!==run)return stop("left");
   if(s.battlePhase!=="result"){phase="fighting";return}
   const result=s.soloRun.result;
   if(!result||s.isResultPaused){phase="paused";return}
   fights++;
   if(result.record)records++;
   // A newly equipped angel makes her stronger, so she may go again. Otherwise this is her limit for now.
   if(!result.record||!result.equippedNow||result.complete)done.add(picked.id);
   if(host.open())return stop("open");
   choose();
 }
 function tick(){
   timer=null;
   if(!active)return;
   try{
     step();
     if(!active)return;
     render();timer=schedule(tick,interval);
   }catch(error){console.error("Auto solo",error);stop("stalled")}
 }
 return {
   get active(){return active},
   start(){
     if(active||host.open())return false;
     active=true;done=new Set();fights=records=tries=0;session++;
     choose();render();timer=schedule(tick,interval);
     return true;
   },
   stop
 };
}

// Picks who gets furthest and beats her own record, using the game's own estimate for solo fights.
export function createPicker(state,baseStats,pause=()=>new Promise(done=>setTimeout(done,0))){
 const known=new Map();
 return async done=>{
   const {angels,base}=satelliteDefinition();
   let best=null,left=0,since=performance.now();
   for(const id of soloAllIds(state)){
     if(done.has(id)||isSpecialUnit(id))continue;
     const unit=state.units[id],key=id+":"+(satelliteEquipped(state.satellite,id)?.order||0);
     if(!known.has(key)){
       known.set(key,soloReach(state,unit,baseStats(unit)));
       if(performance.now()-since>8){await pause();since=performance.now()}
     }
     const damage=known.get(key),count=angels.slice(0,base).filter(angel=>angel.total<=damage).length;
     if(count<=satelliteBest(state.satellite,id))continue;
     left++;
     if(!best||count>best.count||count===best.count&&damage>best.damage)best={id,count,damage};
   }
   return best&&{...best,left};
 };
}

export function mountAutoSolo(host,attempt=0){
 const all=document.querySelector("#satellite-dialog .ss-all"),dialog=all?.closest("dialog");
 const skip=document.getElementById("battle-skip"),anchor=skip?.closest(".help-anchor")||skip;
 if(!all||!anchor?.parentElement){
   if(attempt<50)setTimeout(()=>mountAutoSolo(host,attempt+1),200);
   return;
 }
 if(document.getElementById("sa-solo"))return;
 const state=host.state(),members=()=>raidMemberIds(state.satellite).length;
 function add(parent,tag,cls,text=""){
   const n=document.createElement(tag);n.className=cls;n.textContent=text;
   if(tag==="button")n.type="button";
   parent.append(n);return n;
 }
 const go=document.createElement("button");
 go.type="button";go.className="ss-button sf-solo";all.after(go);
 add(go,"strong","","Auto Angels (Solo)");
 const count=add(go,"span","");
 go.title="Characters fight the Angels alone, one after another, starting with whoever gets furthest. Stops when "+SOLO_ALL.members+" have beaten them all, because the game's own button takes over then. Normal battles wait meanwhile.";

 const bar=document.createElement("div");bar.id="sa-solo";bar.className="sf-bar";bar.hidden=true;
 anchor.before(bar);
 const copy=add(bar,"div","sf-copy"),title=add(copy,"small",""),detail=add(copy,"strong",""),end=add(bar,"button","sf-stop","Stop");
 const reasons={open:"“Challenge with everyone” is unlocked",none:"Nobody can beat more Angels right now",stopped:"Stopped",left:"Angels left",stalled:"Stopped by the game"};
 const others=hide=>{for(const id of ["sa-encounter","sa-farm"]){
   const other=document.getElementById(id);
   if(id==="sa-farm"){if(hide&&other)other.hidden=true}
   else other?.toggleAttribute("hidden",hide);
 }};
 let last="";
 function paint({active,phase,fights,records,picked}){
   const text=active?picked?"Auto Angels · "+host.name(picked.id):"Auto Angels · Choosing…":reasons[phase]||reasons.stopped;
   const more=fights+(fights===1?" fight · ":" fights · ")+records+(records===1?" record · ":" records · ")+members()+" / "+SOLO_ALL.members+" in the raid team";
   const key=[active,phase,text,more].join("|");
   if(key===last)return;last=key;
   bar.hidden=false;bar.dataset.phase=active?phase:"ended";others(true);
   title.textContent=text;detail.textContent=more;
   end.textContent=active?"Stop":"Close";end.title=active?"Stop after this fight.":"";
 }
 const solo=createSolo({...host,open:()=>soloAllOpen(state.satellite),next:createPicker(state,host.baseStats)},paint);
 function refresh(){
   if(!dialog.open)return;
   const raid=dialog.querySelectorAll(".ss-tab")[1]?.getAttribute("aria-selected")==="true";
   go.hidden=raid||soloAllOpen(state.satellite);go.disabled=solo.active;
   const text=members()+" / "+SOLO_ALL.members;
   if(count.textContent!==text)count.textContent=text;
 }
 new MutationObserver(refresh).observe(dialog,{subtree:true,attributes:true,attributeFilter:["open","aria-selected"]});
 go.onclick=()=>{
   if(solo.active)return;
   // A running seal climb ends here. Only one of the two can use the battle.
   const farm=document.querySelector("#sa-farm:not([hidden]) .sf-stop");
   if(farm?.textContent==="Stop")farm.click();
   if(!solo.start())return;
   host.leave();
 };
 end.onclick=()=>{
   if(solo.active)return solo.stop();
   bar.hidden=true;last="";others(false);
 };
 window.addEventListener("pagehide",()=>solo.active&&solo.stop(),{once:true});
}
