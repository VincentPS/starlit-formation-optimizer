import {soloAllIds,soloAllOpen,soloFight,soloReach,SOLO_ALL} from "../systems/satellite-all.js";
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

// How much damage everyone deals alone, by the game's own estimate for solo fights.
// That estimate stops at the last angel. Whoever gets there fights on, so the strongest really come first.
export function createEstimates(state,baseStats,pause=()=>new Promise(done=>setTimeout(done,0))){
 const known=new Map();
 return async()=>{
   const {angels,base,duration}=satelliteDefinition(),goal=angels[base-1].total,list=[];
   let since=performance.now();
   for(const id of soloAllIds(state)){
     if(isSpecialUnit(id))continue;
     const unit=state.units[id],key=id+":"+(satelliteEquipped(state.satellite,id)?.order||0);
     if(!known.has(key)){
       const stats=baseStats(unit),reach=soloReach(state,unit,stats);
       known.set(key,reach<goal?reach:Math.max(reach,soloFight(state,unit,stats,Math.random,{seconds:duration,goal:Infinity})));
       if(performance.now()-since>8){await pause();since=performance.now()}
     }
     const damage=known.get(key);
     list.push({id,damage,count:angels.slice(0,base).filter(angel=>angel.total<=damage).length,best:satelliteBest(state.satellite,id),need:goal/damage});
   }
   return list.sort((a,b)=>b.damage-a.damage);
 };
}

// The strongest character who can still beat her own record.
export const createPicker=estimates=>async done=>{
 const able=(await estimates()).filter(x=>x.count>x.best&&!done.has(x.id));
 return able.length?{...able[0],left:able.length}:null;
};

// Who can join right now, and who is almost there.
export const closest=(list,most=20)=>({ready:list.filter(x=>x.need<=1).length,short:list.filter(x=>x.need>1).slice(0,most)});
export const needText=need=>!Number.isFinite(need)?"No damage yet":"Needs "+(need<10?(Math.ceil(need*10)/10).toFixed(1):Math.ceil(need).toLocaleString("en"))+"× damage";

export function mountAutoSolo(host,attempt=0){
 const all=document.querySelector("#satellite-dialog .ss-all"),dialog=all?.closest("dialog");
 const skip=document.getElementById("battle-skip"),anchor=skip?.closest(".help-anchor")||skip;
 if(!all||!anchor?.parentElement){
   if(attempt<50)setTimeout(()=>mountAutoSolo(host,attempt+1),200);
   return;
 }
 if(document.getElementById("sa-solo"))return;
 const state=host.state(),estimates=createEstimates(state,host.baseStats),members=()=>raidMemberIds(state.satellite).length;
 function add(parent,tag,cls,text=""){
   const n=document.createElement(tag);n.className=cls;n.textContent=text;
   if(tag==="button")n.type="button";
   parent.append(n);return n;
 }
 const go=document.createElement("button");
 go.type="button";go.className="ss-button sf-solo";all.after(go);
 add(go,"strong","","Auto Angels (Solo)");
 const count=add(go,"span","");
 go.title="Characters fight the Angels alone, one after another, the strongest first. Stops when "+SOLO_ALL.members+" have beaten them all, because the game's own button takes over then. Normal battles wait meanwhile.";

 const near=document.createElement("button");
 near.type="button";near.className="ss-button sf-near";near.textContent="Who is closest?";go.after(near);
 near.title="See who almost beats all "+satelliteDefinition().base+" Angels and how much stronger she needs to be.";
 near.onclick=async()=>{
   const box=add(document.body,"dialog","sa-report sa-extra"),head=add(add(box,"div","sa-head"),"div","sa-label");
   box.setAttribute("aria-label","Closest to the raid team");
   add(head,"small","",members()+" / "+SOLO_ALL.members+" in the raid team");add(head,"strong","","Closest to the raid team");
   const body=add(box,"div","sa-body"),note=add(body,"p","sa-note","Looking at everyone…"),list=add(body,"div","sa-lines");
   const close=add(add(box,"div","sa-actions"),"button","","Close");
   close.onclick=()=>box.close();box.onclose=()=>box.remove();box.onkeydown=e=>e.stopPropagation();
   box.showModal();
   try{
     const {base}=satelliteDefinition(),{ready,short}=closest(await estimates());
     if(!box.open)return;
     note.textContent=(ready?ready+(ready===1?" character is":" characters are")+" strong enough already: start Auto Angels (Solo). ":"")+
       (short.length?"These need a bit more damage to beat all "+base+" Angels, closest first. Estimates from the game, so luck can change it a little.":ready?"":"Everyone is in the raid team already.");
     for(const x of short){
       const line=add(list,"div","sa-line"),face=add(line,"span","sa-face"),text=add(line,"span","sa-label"),url=state.units[x.id].fileUrl;
       if(url)face.style.background="50% 18%/cover url("+JSON.stringify(url)+")";
       add(text,"small","","Lv "+state.units[x.id].constellation+" · beat "+x.best+" / "+base);add(text,"strong","",host.name(x.id));
       add(line,"span","sa-gain",needText(x.need));line.style.setProperty("--share",Math.min(1,1/x.need)||0);
     }
   }catch(error){console.error("Closest to the raid team",error);if(box.open)note.textContent="This didn't work with the current version of the game."}
 };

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
 const solo=createSolo({...host,open:()=>soloAllOpen(state.satellite),next:createPicker(estimates)},paint);
 function refresh(){
   if(!dialog.open)return;
   const raid=dialog.querySelectorAll(".ss-tab")[1]?.getAttribute("aria-selected")==="true";
   go.hidden=near.hidden=raid||soloAllOpen(state.satellite);go.disabled=near.disabled=solo.active;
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
