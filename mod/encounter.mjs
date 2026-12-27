import {createFaceThumbs} from "./face-thumbs.js";
import {isInputLocked} from "../core/input-lock.js";
const interval=300;

// The same synchronous action as Skip. A match is checked both before and
// immediately after the action, never on a second click or an image comparison.
export function createSearch(host,paint,schedule=setTimeout,clear=clearTimeout){
 let target="",repeat=false,timer=null,skips=0,phase="idle";
 const render=()=>paint({target,phase,skips,repeat});
 function stop(reason="idle"){
   if(timer!==null)clear(timer);
   timer=null;target="";phase=reason;render();
 }
 function tick(){
   timer=null;
   if(!target)return;
   try{
     const s=host.state();
     if(s.battleMode!=="normal"||s.challengeSelecting||s.endingOpen||host.special())return stop("special");
     if(s.battlePhase==="result"){
       phase=s.isResultPaused?"paused":"results";
     }else if(s.battlePhase!=="battle"||!s.currentEnemy||host.blocked()||host.button.disabled||s.battleHold>0){
       phase="paused";
     }else if(target.has(s.currentEnemy.id)){
       if(!repeat)return stop("found");
       phase="fighting";
     }else{
       if(!host.pool().some(u=>target.has(u.id)))return stop("unavailable");
       const previous=s.currentEnemy;
       host.skip();
       const after=host.state();
       if(after.battleMode!=="normal"||host.special())return stop("special");
       if(!after.currentEnemy||previous===after.currentEnemy)return stop("stalled");
       skips++;
       if(target.has(after.currentEnemy.id)){
         if(!repeat)return stop("found");
         phase="fighting";
       }else phase="searching";
     }
     render();
     if(target)timer=schedule(tick,interval);
   }catch(error){console.error("Encounter search",error);stop("stalled")}
 }
 return {
   get active(){return !!target},
   start(id,auto){
     if(!id||target)return;
     const ids=new Set(Array.isArray(id)?id:[id]);
     if(!ids.size||ids.size>3||[...ids].some(x=>!x))return;
     repeat=!!auto;skips=0;target=ids;tick();
   },
   setRepeat(value){
     repeat=!!value;
     if(!repeat&&target&&(phase==="fighting"||phase==="results"||target.has(host.state().currentEnemy?.id)))stop("idle");
     else render();
   },
   stop
 };
}

export function mountEncounterSearch(host){
 const anchor=host.button.closest(".help-anchor")||host.button;
 if(!anchor.parentElement||document.getElementById("sa-encounter"))return;
 const sheet=document.createElement("link");
 sheet.rel="stylesheet";sheet.href=new URL("encounter.css",import.meta.url).href;document.head.append(sheet);
 function add(parent,tag,cls,text=""){
   const n=document.createElement(tag);n.className=cls;n.textContent=text;
   if(tag==="button")n.type="button";
   parent.append(n);return n;
 }
 const bar=document.createElement("div");bar.id="sa-encounter";
 anchor.before(bar);
 const choose=add(bar,"button","es-select");
 choose.setAttribute("aria-haspopup","dialog");
 const run=add(bar,"button","es-run","Search");
 const repeat=add(bar,"button","es-repeat");
 repeat.setAttribute("role","switch");repeat.setAttribute("aria-checked","false");
 add(repeat,"span","es-switch");add(repeat,"span","es-caption","Repeat");
 repeat.setAttribute("aria-label","Repeat search after each battle");
 repeat.title="After each match, let the battle finish and search again until Stop.";
 const popup=add(document.body,"div","es-menu");
 popup.popover="auto";popup.setAttribute("role","dialog");
 popup.setAttribute("aria-label","Choose opponent");
 const head=add(popup,"div","es-head");
 const count=add(head,"strong","");count.setAttribute("aria-live","polite");
 const reset=add(head,"button","","Clear");
 const done=add(head,"button","es-done","Done");
 const picks=add(popup,"div","es-picks");
 const filter=add(popup,"input","es-filter");
 filter.type="search";filter.placeholder="Search characters";filter.setAttribute("aria-label","Search characters");
 const list=add(popup,"div","es-list");
 add(popup,"div","es-tip","Only available encounters · Skipped fights give no rewards");
 const faces=createFaceThumbs({cardOf:id=>({url:host.unit(id)?.fileUrl||""})});
 const saved=localStorage.getItem("saEncounterTargets")??localStorage.getItem("saEncounterTarget")??"";
 const selected=new Set(saved.split(",").filter(id=>id&&host.unit(id)).slice(0,3));
 let auto=false,items=[],last="";
 const names={idle:"Target",searching:"Searching",found:"Found",fighting:"In battle",results:"Results",paused:"Waiting",special:"Stopped",unavailable:"Unavailable",stalled:"Stopped"};
 const label=(el,u,detail)=>{
   const pic=add(el,"span","es-face",u?"":"✦");
   if(u)faces.dress(pic,u.id);
   const desc=add(el,"span","es-copy");
   add(desc,"small","",detail);add(desc,"strong","",u?.name||"Character");
 };
 function paint({target="",phase="idle",skips=0}={}){
   const ids=[...selected], enemy=host.state().currentEnemy?.id;
   const match=(phase==="found"||phase==="fighting")&&selected.has(enemy);
   const u=host.unit(match?enemy:ids[0]);
   const key=[phase,skips,ids.join(","),u?.name,auto].join("|");
   if(last===key)return;last=key;
   bar.dataset.phase=phase;
   choose.disabled=!!target;choose.replaceChildren();
   const text=ids.map(id=>host.unit(id)?.name||id).join(", ");
   choose.title=text||"Select up to 3 characters";
   label(choose,u,(phase==="idle"?ids.length+" / 3 selected":names[phase])+(skips?" · "+skips:""));
   if(ids.length>1&&!match)choose.querySelector("strong").textContent=u.name+" +"+(ids.length-1);
   add(choose,"span","es-arrow","▾");
   run.textContent=target?"Stop":"Search";
   run.title=target?"Stop searching (Esc)":"Skip normal fights until any selected opponent appears.";
   run.setAttribute("aria-label",run.textContent+" · "+(text||"Choose a character"));
   repeat.setAttribute("aria-checked",String(auto));
 }
 const control=createSearch({...host,blocked:()=>isInputLocked()||host.blocked()},paint);
 function update(){
   localStorage.setItem("saEncounterTargets",[...selected].join(","));
   paint();fill();
 }
 function toggle(id){
   if(selected.has(id))selected.delete(id);
   else if(selected.size<3)selected.add(id);
   update();
 }
 reset.onclick=()=>{selected.clear();update();filter.focus()};
 done.onclick=()=>{popup.hidePopover();run.focus()};
 function fill(){
   count.textContent="Targets "+selected.size+" / 3";
   reset.disabled=!selected.size;
   picks.replaceChildren();
   for(const id of selected){
     const u=host.unit(id);
     const chip=add(picks,"button","es-chip",(u?.name||id)+" ×");
     chip.title="Remove "+(u?.name||id);
     chip.onclick=()=>toggle(id);
   }
   const scroll=list.scrollTop;
   list.replaceChildren();
   const q=filter.value.trim().toLocaleLowerCase();
   for(const u of items){
     if(q&&!host.searchText(u).includes(q)&&!String(u.id).toLowerCase().includes(q))continue;
     const item=add(list,"button","es-item");
     item.setAttribute("aria-pressed",String(selected.has(u.id)));
     label(item,u,["","C","UC","R","SR","LR"][u.rare]+" · "+(u.constellation>0?"Lv "+u.constellation:"Not recruited"));
     item.disabled=selected.size>=3&&!selected.has(u.id);
     item.onclick=()=>{toggle(u.id);filter.focus({preventScroll:true})};
   }
   list.scrollTop=scroll;
   if(!list.children.length)add(list,"p","","No available matches");
 }
 function open(){
   if(control.active)return;
   if(popup.matches(":popover-open")){popup.hidePopover();return}
   items=host.pool().map(u=>host.unit(u.id)||u).sort((a,b)=>a.name.localeCompare(b.name));
   const rect=choose.getBoundingClientRect();
   popup.style.left=Math.max(6,Math.min(innerWidth-348,rect.left))+"px";
   popup.style.top=(rect.bottom+6)+"px";popup.style.maxHeight=Math.max(120,innerHeight-rect.bottom-16)+"px";
   filter.value="";fill();popup.showPopover();filter.focus();
   list.querySelector('[aria-pressed="true"]')?.scrollIntoView({block:"nearest"});
 }
 choose.onclick=open;
 filter.oninput=fill;
 popup.ontoggle=()=>choose.setAttribute("aria-expanded",String(popup.matches(":popover-open")));
 popup.onkeydown=e=>{
   e.stopPropagation();
   if(e.key==="Escape"){e.preventDefault();popup.hidePopover();choose.focus()}
   if(e.key==="Enter"&&e.target===filter){e.preventDefault();list.querySelector("button:not(:disabled)")?.click()}
   if(e.key==="ArrowUp"||e.key==="ArrowDown"){
     e.preventDefault();const rows=[filter,...list.querySelectorAll("button:not(:disabled)")];
     rows[(rows.indexOf(e.target)+(e.key==="ArrowUp"?-1:1)+rows.length)%rows.length].focus();
   }
 };
 run.onclick=()=>{
   if(control.active){control.stop();return}
   if(!selected.size||!host.pool().some(u=>selected.has(u.id))){open();return}
   control.start([...selected],auto);
 };
 repeat.onclick=()=>{auto=!auto;control.setRepeat(auto)};
 host.button.addEventListener("click",()=>{if(control.active)control.stop()},true);
 window.addEventListener("keydown",event=>{
   if(event.key==="Escape"&&control.active)control.stop();
 });
 window.addEventListener("pagehide",()=>control.stop(),{once:true});

 paint();
}
