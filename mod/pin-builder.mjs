import {buildPins,layoutKey,inventoryKey,counts,validPlan} from "./pin-plan.mjs";
import {boardPins,kindCapacity,pinUnitBonuses,PIN_STATS} from "../systems/pinboard.js";
import {pinImageUrl,stickerImageUrl} from "./pin-art.js";
import {createFaceThumbs} from "./face-thumbs.js";
const css=document.createElement("link");
css.rel="stylesheet";css.href=new URL("pin-builder.css",import.meta.url).href;document.head.append(css);
const fmt=new Intl.NumberFormat("en",{notation:"compact",maximumFractionDigits:2});
const names={attack:"Attack",critRate:"Crit rate",critMult:"Crit damage",speed:"Speed",ability:"Ability",all:"All stats"};
const colors={attack:"#ff9393",critRate:"#ffda84",critMult:"#c69aff",speed:"#71e7cc",ability:"#84c9ff",all:"#ffb5e7"};
function node(parent,tag,cls="",text=""){
 const e=document.createElement(tag);e.className=cls;e.textContent=text;parent.append(e);return e;
}
function btn(parent,title,fn,cls=""){
 const el=node(parent,"button",cls,title);el.type="button";el.onclick=fn;return el;
}
function select(parent,title,entries){
 const label=node(parent,"label","pb-field",title),el=node(label,"select");
 for(const [key,text] of entries)el.add(new Option(text,key));
 return el;
}
function delta(a,b){return a?((b>a?"+":"")+((b-a)*100/a).toFixed(2)+"%"):"—"}
function bonus(stat,x){return stat==="speed"?"+"+x:"+"+Math.round(x*(stat==="critRate"?1:100))+"%"}
function stats(root,r,name){
 const table=node(root,"table","sa-stats");
 const line=node(table,"tr");
 for(const text of ["Estimated DPS","Current","Proposal","Change"])node(line,"th","",text);
 for(const key of ["focus","team"]){
   const row=node(table,"tr"),a=r.baseline[key],b=r.after[key];
   node(row,"td","",key==="team"?"Team":name(r.focus));
   for(const v of [a,b])node(row,"td","",fmt.format(v)).title=Math.round(v).toLocaleString("en");
   node(row,"td",b<a?"sa-down":b>a?"sa-up":"",delta(a,b));
 }
}
function preview(root,r,original,units,name){
 stats(root,r,name);
 const before=pinUnitBonuses(original,r.focus),after=pinUnitBonuses(r.plan,r.focus);
 const changes=PIN_STATS.filter(k=>before[k]!==after[k]).map(k=>names[k]+" "+bonus(k,before[k])+" → "+bonus(k,after[k]));
 if(changes.length)node(root,"p","sa-note",name(r.focus)+" · "+changes.join("   /   "));
 node(root,"p","sa-note",r.tested+" layouts · "+r.samples+" simulations of 120s each. Open a board below to review its changes.");
 const stack=node(root,"div","pb-plans");
 for(const board of r.boards){
   const a=counts(original,board),b=counts(r.plan,board);
   const detail=node(stack,"details","pb-plan");
   detail.style.setProperty("--accent",colors[board]);
   const summary=node(detail,"summary");
   node(summary,"b","",names[board]);
   for(const kind of ["pin","sticker"]){
     const x=boardPins(original,board,kind).length,y=boardPins(r.plan,board,kind).length;
     node(summary,"span","",x+" → "+y+" / "+kindCapacity(kind)+" "+kind+"s");
   }
   const map=node(detail,"div","pb-map");
   for(const x of r.plan.placed.filter(x=>x.board===board)){
     const image=node(map,"img",x.kind==="sticker"?"pb-map-sticker":"");
     image.loading="lazy";image.alt=image.title=name(x.unitId);
     image.src=(x.kind==="sticker"?stickerImageUrl:pinImageUrl)(units[x.unitId]||{id:x.unitId});
     image.style.left=(5+90*x.x)+"%";image.style.top=(8+84*x.y)+"%";
   }
   const ids=[...new Set([...a.keys(),...b.keys()])].filter(id=>String(a.get(id))!==String(b.get(id)));
   const item=id=>b.get(id)||[0,0];
   ids.sort((i,j)=>Number(j===r.focus)-Number(i===r.focus)||item(j)[0]+3*item(j)[1]-item(i)[0]-3*item(i)[1]);
   if(!ids.length)node(detail,"p","sa-note","No allocation changes.");
   for(const id of ids){
     const x=a.get(id)||[0,0],y=item(id),row=node(detail,"div","pb-diff");
     const img=node(row,"img");img.alt="";img.loading="lazy";img.src=pinImageUrl(units[id]||{id});
     node(row,"span","",name(id));
     for(let i=0;i<2;i++)node(row,"span",y[i]<x[i]?"sa-down":y[i]>x[i]?"sa-up":"",x[i]+" → "+y[i]+(i?" stickers":" pins"));
   }
 }
}
// Same picker as the Formation Optimizer: a portrait button that opens a searchable list.
function characterPicker(parent,units,name,faces,selected){
 let value=units[selected]?selected:"";
 const roster=Object.keys(units).sort((a,b)=>name(a).localeCompare(name(b)));
 const field=node(parent,"div","pb-field","Character");
 const trigger=btn(field,"",open,"pb-pick");
 trigger.setAttribute("aria-haspopup","dialog");
 trigger.setAttribute("aria-expanded","false");
 const menu=node(field,"div","pb-menu");
 menu.popover="auto";
 menu.setAttribute("role","dialog");
 menu.setAttribute("aria-label","Choose character");
 const input=node(menu,"input");
 input.type="search";input.placeholder="Search characters";
 input.setAttribute("aria-label",input.placeholder);
 const list=node(menu,"div","pb-roster");
 function label(el,id){
   const face=node(el,"span","sa-face",id?"":"✦");
   face.setAttribute("aria-hidden","true");
   if(id)faces.dress(face,id);
   const copy=node(el,"span","sa-label");
   node(copy,"small","",id?"Focus · Lv "+units[id].constellation:"Focus");
   node(copy,"strong","",id?name(id):"Auto · highest DPS");
 }
 function paint(){
   trigger.replaceChildren();
   label(trigger,value);
   node(trigger,"span","pb-arrow","▾");
   trigger.setAttribute("aria-label","Character: "+(value?name(value):"Auto, highest DPS"));
 }
 function hide(){menu.hidePopover();trigger.focus()}
 function filter(){
   list.replaceChildren();
   const q=input.value.trim().toLowerCase();
   for(const id of ["",...roster]){
     if(!(id?name(id):"Auto highest DPS").toLowerCase().includes(q))continue;
     const item=btn(list,"",()=>{value=id;paint();hide()},"pb-option");
     item.setAttribute("aria-pressed",String(id===value));
     label(item,id);
   }
   if(!list.children.length)node(list,"p","","No matching characters");
 }
 function open(){
   if(menu.matches(":popover-open"))return menu.hidePopover();
   const rect=trigger.getBoundingClientRect(),below=innerHeight-rect.bottom-16,above=rect.top-16;
   const up=below<260&&above>below;
   menu.style.width=rect.width+"px";
   menu.style.left=rect.left+"px";
   menu.style.top=up?"auto":rect.bottom+5+"px";
   menu.style.bottom=up?innerHeight-rect.top+5+"px":"auto";
   menu.style.maxHeight=Math.min(460,Math.max(110,up?above:below))+"px";
   input.value="";filter();menu.showPopover();input.focus();
   list.querySelector('[aria-pressed="true"]')?.scrollIntoView({block:"nearest"});
 }
 input.oninput=filter;
 menu.ontoggle=()=>trigger.setAttribute("aria-expanded",String(menu.matches(":popover-open")));
 field.onkeydown=e=>{
   if(!menu.matches(":popover-open"))return;
   e.stopPropagation();
   if(e.key==="Escape"){e.preventDefault();hide()}
   if(e.key==="Enter"&&e.target===input){e.preventDefault();list.querySelector("button")?.click()}
   if(["ArrowDown","ArrowUp"].includes(e.key)){
     e.preventDefault();
     const rows=[input,...list.querySelectorAll("button")],i=rows.indexOf(e.target);
     rows[(i+(e.key==="ArrowDown"?1:-1)+rows.length)%rows.length].focus();
   }
 };
 paint();
 return {get value(){return value}};
}
export function mountPinBuilder(host){
 const faces=createFaceThumbs({cardOf:id=>({url:host.unit(id)?.fileUrl||""})});
 let undo=null,dialog=null;
 const entry=btn(host.parent,"✦ Builder",open,"pb-btn sa-pin-start");
 function open(){
   if(dialog?.open)return;
   const dlg=dialog=node(document.body,"dialog","sa-report sa-pin");
   dlg.setAttribute("aria-label","Pinboard Builder");
   const head=node(dlg,"div","sa-head");
   const title=node(head,"div","sa-label");
   node(title,"small","","Collection · Pinboard");
   node(title,"strong","","Pinboard Builder");
   const body=node(dlg,"div","sa-body"),actions=node(dlg,"div","sa-actions");
   let task=0;
   const close=()=>{task++;dlg.close()};
   dlg.onkeydown=e=>{e.stopPropagation();if(e.key==="Escape"){e.preventDefault();close()}};
   dlg.onclose=()=>{task++;dlg.remove();if(dialog===dlg)dialog=null;if(host.dialog.open)entry.focus()};
   function clear(){body.replaceChildren();actions.replaceChildren()}
   function message(text){
     clear();node(body,"p","sa-note",text);btn(actions,"Close",close);
   }
   function refresh(){
     clear();
     const snap=host.snapshot();
     if(!snap)return message("Finish live validation or return to your normal pinboard first.");
     const original=snap.state.pinboard, units=snap.state.units, stamp=inventoryKey(original);
     const name=id=>units[id]?.name||host.unit(id)?.name||id;
     const valid=()=>dlg.open&&host.dialog.open&&inventoryKey(host.data())===stamp;
     const current=host.current();
     const statsLine=node(body,"div","pb-totals");
     for(const [kind,field] of [["pin","pins"],["sticker","stickers"]]){
       const total=Object.values(original[field]||{}).reduce((a,b)=>a+b,0);
       const used=original.boards.reduce((a,b)=>a+boardPins(original,b,kind).length,0);
       node(statsLine,"span","",used+" / "+total+" "+field+" placed");
     }
     const fields=node(body,"div","pb-fields");
     const scope=select(fields,"Boards",[["allBoards","All unlocked boards"],...original.boards.map(k=>[k,(names[k]||host.boardName(k))+(k===current?" · current":"")])]);
     const strategy=select(fields,"Placement",[["rebuild","Rebuild selected boards"],["fill","Fill empty slots only"]]);
     const goal=select(fields,"Goal",["Team DPS","Focus DPS","Balanced"].map(x=>[x,x]));
     const preferred=host.selected()||localStorage.getItem("optimizerFocus");
     const carry=characterPicker(fields,units,name,faces,preferred);
     const hint=node(body,"p","sa-note");
     strategy.onchange=()=>hint.textContent=strategy.value==="fill"?"Keep every placed item where it is. Use spare pins and stickers only.":"Reassign pins and stickers on the selected boards. Other boards stay unchanged.";
     strategy.onchange();
     node(body,"p","sa-note","Only recruited characters receive new placements. One sticker gives three pins’ worth of bonuses.");
     if(undo&&layoutKey(original)===undo.after)btn(actions,"Undo build",()=>{
       if(!valid()||!host.snapshot()||!validPlan(host.data(),undo.before))return message("Board changed. Reopen Builder.");
       if(host.commit(undo.before)){undo=null;close()}
     });
     btn(actions,"Cancel",close);
     btn(actions,"Preview build",async()=>{
       if(!valid())return message("The pin case changed. Reopen Builder.");
       const id=++task;
       const options={scope:scope.value,fill:strategy.value==="fill",focus:carry.value,mode:goal.value};
       clear();
       const status=node(body,"p","sa-note","Preparing…");node(body,"progress","sa-meter");
       btn(actions,"Cancel",close);
       const alive=()=>dialog===dlg&&dlg.open&&host.dialog.open&&task===id;
       try{
         const r=await buildPins(snap,options,alive,text=>status.textContent=text);
         if(!alive())return;
         if(!valid())return message("Inventory changed during simulation. Reopen Builder.");
         clear();preview(body,r,original,units,name);
         const lower=r.after.team<r.baseline.team||r.after.focus<r.baseline.focus;
         if(lower)node(body,"p","sa-down","Estimated DPS drops for the team or selected character. Review before applying.");
         btn(actions,"Back",refresh);btn(actions,"Cancel",close);
         if(layoutKey(r.plan)===layoutKey(original))node(body,"p","sa-note","No changes available for this selection.");
         else btn(actions,lower?"Apply anyway":"Apply build",()=>{
           if(!valid()||!host.snapshot()||!validPlan(host.data(),r.plan))return message("The board changed. Reopen Builder.");
           if(!host.commit(r.plan))return message("Finish dragging or placing an item first.");
           undo={before:original,after:layoutKey(host.data())};
           close();
         },"sa-deep");
       }catch(e){if(alive())message(e.message)}
     },"sa-deep");
   }
   dlg.showModal();refresh();
 }
 host.dialog.addEventListener("close",()=>{if(dialog?.open)dialog.close()});
}
