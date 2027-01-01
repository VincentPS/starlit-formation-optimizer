import {createFaceThumbs} from "./face-thumbs.js";
import {isInputLocked} from "../core/input-lock.js";
const interval=300;
export const rarities=["","C","UC","R","SR","LR"];
// Group 0 is whoever is the collection target in the game at that moment.
// Characters who only appear as a collection target are never part of a rarity.
// Group 9 is a filter on top of the rest: whoever already has every collectible is skipped.
// Once everyone you chose has everything, it goes on with anyone else who still misses something.
const incomplete=9;
export const wanted=(ids,groups,u,host={})=>{
 const chosen=[...ids,...groups.has(0)?host.targets?.()||[]:[]],misses=id=>!!host.missing?.(id)?.length;
 const match=chosen.includes(u.id)||groups.has(Number(u.rare))&&!host.huntOnly?.(u.id);
 if(!groups.has(incomplete))return match;
 if(!misses(u.id))return false;
 return match||![...groups].some(g=>rarities[g])&&!chosen.some(misses);
};

// The same synchronous action as Skip. A match is checked both before and
// immediately after the action, never on a second click or an image comparison.
export function createSearch(host,paint,schedule=setTimeout,clear=clearTimeout){
 let target="",groups=new Set(),repeat=false,reel=false,reelOnly=false,timer=null,skips=0,phase="idle";
 const render=()=>paint({target,phase,skips,repeat,reel});
 const hit=u=>!!target&&!!u&&wanted(target,groups,u,host);
 const picky=()=>target.size+groups.size>0;
 function stop(reason="idle"){
   if(timer!==null)clear(timer);
   timer=null;target="";reel=false;phase=reason;render();
 }
 function tick(){
   timer=null;
   if(!target)return;
   try{
     const s=host.state(),shown=reel?host.reel():"miss";
     if(s.battleMode==="guest"&&(repeat||reel)){
       // The Demon Gate. Wait for it and continue afterwards.
       phase="gate";
     }else if(s.battleMode!=="normal"||s.challengeSelecting||s.endingOpen||host.special()){
       // Reel stays on during challenges and other special battles and continues afterwards.
       if(!reel)return stop("special");
       phase="paused";
     }else if(s.battlePhase==="result"){
       phase=s.isResultPaused?"paused":"results";
     }else if(s.battlePhase!=="battle"||!s.currentEnemy||host.blocked()||host.button.disabled||s.battleHold>0){
       phase="paused";
     }else if(!reel&&hit(s.currentEnemy)){
       if(!repeat)return stop("found");
       phase="fighting";
     }else if(reel&&shown!=="miss"&&(!picky()||hit(s.currentEnemy))){
       // Only what the screen shows: the first two symbols, never the hidden result.
       // With chosen opponents, both the opponent and the reel have to match.
       // The same goes for FEVER: only a battle that is played out uses up a round.
       phase={match:"reel",spinning:"searching"}[shown]||"paused";
     }else if(host.gate?.()){
       // The gate only opens after a battle that is played out, so this one is not skipped.
       phase="gate";
     }else{
       if(picky()&&!host.pool().some(hit))return stop("unavailable");
       const previous=s.currentEnemy;
       host.skip();
       const after=host.state();
       if(after.battleMode==="guest"&&(repeat||reel)){phase="gate"}
       else if(after.battleMode!=="normal"||host.special()){if(!reel)return stop("special")}
       else if(!after.currentEnemy||previous===after.currentEnemy)return stop("stalled");
       skips++;
       if(!reel&&hit(after.currentEnemy)){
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
   get reel(){return reel},
   start(id,auto,withReel=false,rares=[]){
     if(!id||target)return;
     const ids=new Set(Array.isArray(id)?id:[id]);
     if(!ids.size&&!rares.length&&!withReel||ids.size>3||[...ids].some(x=>!x))return;
     repeat=!!auto;reel=reelOnly=!!withReel;skips=0;groups=new Set(rares);target=ids;tick();
   },
   setReel(value){
     reel=!!value;
     if(!reel&&target&&reelOnly)stop("idle");
     else render();
   },
   setRepeat(value){
     repeat=!!value;
     if(!repeat&&!reel&&target&&(["fighting","results"].includes(phase)||hit(host.state().currentEnemy)))stop("idle");
     else render();
   },
   stop
 };
}

// The rarity pictures of the game's own unit search. Without them the letters stay.
function rarityPicture(rare){
 const shown=document.querySelector(`#unit-search-overlay [data-rare="${rare}"]`);
 const found=shown&&getComputedStyle(shown).getPropertyValue("--rarity-label-image").match(/url\(\s*["']?([^"')]+)/);
 return found?new URL(found[1],new URL("../styles/",import.meta.url)).href:"";
}

// Puts the picture of a rarity in an element, or its letters when there is no picture.
function showRarity(parent,rare){
 const url=rarityPicture(rare),letters=document.createElement("span");
 letters.textContent=rarities[rare];
 if(!url){parent.append(letters);return}
 const img=document.createElement("img");
 img.alt=rarities[rare];img.draggable=false;img.onerror=()=>img.replaceWith(letters);img.src=url;
 parent.append(img);
}

const collectibles={star:"Star",relic:"Relic",sacrament:"Sacrament",pin:"Pin",sticker:"Sticker",plate:"Plate",cd:"CD",lamp:"Lamp"};
const signatures={weapon:"Signature weapon",jewel:"Signature jewel"};
export function mountEncounterSearch(host){
 // The game's own list of what each character still misses. Without it the button stays off.
 let search=null,signs=null;
 import("../systems/signature-abilities.js").then(m=>{if(typeof m.hasSignature==="function"&&typeof m.isSignatureItem==="function")signs=m}).catch(()=>{});
 import("../systems/collection-search.js").then(m=>{if(typeof m.availableCollectionSearches==="function")search=m}).catch(()=>{});
 host={...host,missing:id=>{
   const u=host.unit(id);
   if(!search||!u)return [];
   const all=Object.keys(collectibles).filter(k=>!search.collectionSearchLabel||search.collectionSearchLabel(k));
   const own=host.state().equipment?.byUnit?.[id]?.items||[];
   const unsigned=signs?Object.keys(signatures).filter(slot=>signs.hasSignature(id,slot)&&!own.some(i=>i.slot===slot&&signs.isSignatureItem(i)&&(i.originUnitId||i.ownerUnitId)===id)):[];
   return [...u.constellation>0?search.availableCollectionSearches(host.state(),u,all):all,...unsigned].map(k=>collectibles[k]||signatures[k]);
 }};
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
 const reel=add(bar,"button","es-repeat es-reel");
 reel.setAttribute("role","switch");
 add(reel,"span","es-switch");add(reel,"span","es-caption","Reel");
 reel.setAttribute("aria-label","Look for a Lucky Reel match");
 reel.title="While this is on, battles without a Lucky Reel match are skipped once the first two symbols are not a pair. With chosen opponents, it only plays battles that have both. Also works during FEVER: skipping doesn't use up a round, but FEVER takes longer.";
 const popup=add(document.body,"div","es-menu");
 popup.popover="auto";popup.setAttribute("role","dialog");
 popup.setAttribute("aria-label","Choose opponent");
 const head=add(popup,"div","es-head");
 const count=add(head,"strong","");count.setAttribute("aria-live","polite");
 const reset=add(head,"button","","Clear");
 const done=add(head,"button","es-done","Done");
 const groupRow=add(popup,"div","es-rares");
 groupRow.setAttribute("role","group");groupRow.setAttribute("aria-label","Any character of a rarity");
 const picks=add(popup,"div","es-picks");
 const filter=add(popup,"input","es-filter");
 filter.type="search";filter.placeholder="Search characters";filter.setAttribute("aria-label","Search characters");
 const list=add(popup,"div","es-list");
 add(popup,"div","es-tip","Only available encounters · Skipped fights give no rewards");
 const faces=createFaceThumbs({cardOf:id=>({url:host.unit(id)?.fileUrl||""})});
 const saved=localStorage.getItem("saEncounterTargets")??localStorage.getItem("saEncounterTarget")??"";
 const selected=new Set(saved.split(",").filter(id=>id&&host.unit(id)).slice(0,3));
 const groups=new Set((localStorage.getItem("saEncounterRares")||"").split(",").filter(Boolean).map(Number).filter(r=>r===0||r===incomplete||rarities[r]));
 const isWanted=u=>!!u&&wanted(selected,groups,u,host);
 const shownRares=()=>[...groups].filter(r=>rarities[r]).sort();
 const groupText=()=>shownRares().map(r=>rarities[r]).join(", ");
 const collection=()=>groups.has(0)?host.targets?.()||[]:[];
 let auto=false,useReel=false,items=[],waiting=new Set(),last="";
 const names={idle:"Target",searching:"Searching",found:"Found",fighting:"In battle",reel:"Reel match",results:"Results",paused:"Waiting",gate:"Demon Gate",special:"Stopped",unavailable:"Unavailable",stalled:"Stopped"};
 const label=(el,u,detail)=>{
   const pic=add(el,"span","es-face",u?"":"✦");
   if(u)faces.dress(pic,u.id);
   const desc=add(el,"span","es-copy");
   add(desc,"small","",detail);add(desc,"strong","",u?.name||"Character");
 };
 function paint({target="",phase="idle",skips=0,reel:reelOn=false}={}){
   useReel=reelOn;
   const ids=[...new Set([...selected,...collection()])], enemy=host.state().currentEnemy?.id;
   const match=["found","fighting","reel"].includes(phase)&&isWanted(host.unit(enemy));
   const u=host.unit(match?enemy:ids[0]);
   const key=[phase,skips,ids.join(","),[...groups].join(","),u?.name,auto,useReel].join("|");
   if(last===key)return;last=key;
   bar.dataset.phase=phase;
   choose.disabled=!!target;choose.replaceChildren();
   const filtered=groups.has(incomplete),group=groupText(),anyone=filtered&&!group&&!ids.length;
   const text=[anyone&&"Anyone",group&&"All "+group,...ids.map(id=>host.unit(id)?.name||id)].filter(Boolean).join(", ")+(filtered?" who still misses something":"");
   const reelOnly=useReel&&!ids.length&&!group&&!filtered;
   choose.title=text||"Select rarities or up to 3 characters";
   label(choose,u,(phase==="idle"?(anyone?"Missing items":group?"Rarity"+(ids.length?" + "+ids.length:""):groups.has(0)?(selected.size?ids.length+" selected":"Collection"):ids.length+" / 3 selected")+(filtered&&!anyone?" · missing":""):names[phase])+(skips?" · "+skips:""));
   if(anyone&&!match)choose.querySelector("strong").textContent="Anyone";
   if(reelOnly)choose.querySelector("strong").textContent="Lucky Reel";
   if(group&&!match){
     const rares=shownRares(),line=choose.querySelector("strong");
     if(!ids.length){
       const pic=choose.querySelector(".es-face");
       if(rares.length>1)pic.remove();
       else{pic.textContent="";pic.classList.add("es-rare");showRarity(pic,rares[0])}
     }
     if(rares.length===1&&!ids.length)line.textContent="Any "+group;
     else{
       line.textContent="";line.classList.add("es-rare");
       for(const r of rares)showRarity(line,r);
       if(ids.length)add(line,"span","","+"+ids.length);
     }
   }
   else if(groups.has(0)&&!selected.size&&ids.length>1&&!match)choose.querySelector("strong").textContent=ids.length+" targets";
   else if(ids.length>1&&!match)choose.querySelector("strong").textContent=u.name+" +"+(ids.length-1);
   add(choose,"span","es-arrow","▾");
   run.textContent=target?"Stop":"Search";
   run.title=target?"Stop searching (Esc)":"Skip normal fights until any selected opponent appears.";
   run.setAttribute("aria-label",run.textContent+" · "+(text||(reelOnly?"Lucky Reel":"Choose a character")));
   repeat.setAttribute("aria-checked",String(auto));
   reel.setAttribute("aria-checked",String(useReel));
 }
 const control=createSearch({...host,blocked:()=>isInputLocked()||host.blocked()},paint);
 function update(){
   localStorage.setItem("saEncounterTargets",[...selected].join(","));
   localStorage.setItem("saEncounterRares",[...groups].join(","));
   paint();fill();
 }
 function toggle(id){
   if(selected.has(id))selected.delete(id);
   else if(selected.size<3)selected.add(id);
   update();
 }
 reset.onclick=()=>{selected.clear();groups.clear();update();filter.focus()};
 done.onclick=()=>{popup.hidePopover();run.focus()};
 const unfinished=()=>host.pool().filter(u=>host.missing(u.id).length).length;
 function fill(){
   count.textContent="Targets "+selected.size+" / 3";
   reset.disabled=!selected.size&&!groups.size;
   groupRow.replaceChildren();
   for(let r=1;r<rarities.length;r++){
     const b=add(groupRow,"button","",rarities[r]),there=items.some(u=>Number(u.rare)===r&&!host.huntOnly?.(u.id));
     b.setAttribute("aria-pressed",String(groups.has(r)));
     b.setAttribute("aria-label",rarities[r]);
     b.textContent="";showRarity(b,r);
     b.disabled=!there&&!groups.has(r);
     b.title=there?"Any "+rarities[r]+" character":"No "+rarities[r]+" opponents yet";
     b.onclick=()=>{groups.has(r)?groups.delete(r):groups.add(r);update();groupRow.children[r-1].focus()};
   }
   picks.replaceChildren();
   for(const id of selected){
     const u=host.unit(id);
     const chip=add(picks,"button","es-chip",(u?.name||id)+" ×");
     chip.title="Remove "+(u?.name||id);
     chip.onclick=()=>toggle(id);
   }
   const now=host.targets?.()||[],follow=add(groupRow,"button","es-follow");
   add(follow,"b","","Collection targets");
   if(now.length)add(follow,"small","",now.map(id=>host.unit(id)?.name||id).join(", "));
   follow.setAttribute("aria-pressed",String(groups.has(0)));
   follow.disabled=!now.length&&!groups.has(0);
   follow.title=now.length?"Your collection targets in the game: "+now.map(id=>host.unit(id)?.name||id).join(", ")+". Follows along when you change them.":"Set a collection target in the game first";
   follow.onclick=()=>{groups.has(0)?groups.delete(0):groups.add(0);update();groupRow.lastElementChild.focus()};
   const open=unfinished(),lacking=add(groupRow,"button","es-follow");
   add(lacking,"b","","Missing items");
   add(lacking,"small","",search?open?open+" characters still miss something":"Everyone has everything":"Not available in this version");
   lacking.setAttribute("aria-pressed",String(groups.has(incomplete)));
   lacking.disabled=!open&&!groups.has(incomplete);
   lacking.title="Skips every character who already has her star, relic, sacrament, pin, sticker, plate, CD, lamp and both signature items. Works together with everything else you choose. Once everyone you chose has everything, it goes on with anyone who still misses something.";
   lacking.onclick=()=>{groups.has(incomplete)?groups.delete(incomplete):groups.add(incomplete);update();groupRow.lastElementChild.focus()};
   const scroll=list.scrollTop;
   list.replaceChildren();
   const q=filter.value.trim().toLocaleLowerCase();
   for(const u of items){
     if(q&&!host.searchText(u).includes(q)&&!String(u.id).toLowerCase().includes(q))continue;
     const item=add(list,"button","es-item");
     item.setAttribute("aria-pressed",String(selected.has(u.id)));
     const group=host.group?.(u.id);
     if(group)item.dataset.group=group.toLowerCase();
     label(item,u,(group||rarities[u.rare])+" · "+(waiting.has(u.id)?"Set as collection target first":u.constellation>0?"Lv "+u.constellation:"Not recruited")+(groups.has(incomplete)&&!waiting.has(u.id)?" · "+(host.missing(u.id).length||"nothing")+" missing":""));
     if(groups.has(incomplete)&&host.missing(u.id).length)item.title="Missing: "+host.missing(u.id).join(", ");
     item.disabled=!selected.has(u.id)&&(selected.size>=3||waiting.has(u.id));
     if(waiting.has(u.id))item.title="Only appears in battle while it is your collection target in the game.";
     item.onclick=()=>{toggle(u.id);filter.focus({preventScroll:true})};
   }
   list.scrollTop=scroll;
   if(!list.children.length)add(list,"p","","No available matches");
 }
 function open(){
   if(control.active)return;
   if(popup.matches(":popover-open")){popup.hidePopover();return}
   const sorted=list=>list.map(u=>host.unit(u.id)||u).sort((a,b)=>a.name.localeCompare(b.name));
   const later=sorted(host.notHunted?.()||[]);
   waiting=new Set(later.map(u=>u.id));items=[...sorted(host.pool()),...later];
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
   if(!host.pool().some(isWanted)){open();return}
   control.start([...selected],auto,false,[...groups]);
 };
 repeat.onclick=()=>{auto=!auto;control.setRepeat(auto)};
 reel.onclick=()=>{
   if(control.active)control.setReel(!control.reel);
   else control.start([...selected],auto,true,[...groups]);
 };
 host.button.addEventListener("click",()=>{if(control.active&&!control.reel)control.stop()},true);
 window.addEventListener("keydown",event=>{
   if(event.key==="Escape"&&control.active&&!control.reel)control.stop();
 });
 window.addEventListener("pagehide",()=>control.stop(),{once:true});

 paint();
}
