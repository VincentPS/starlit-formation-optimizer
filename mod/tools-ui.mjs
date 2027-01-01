import {encodeShare,decodeShare} from "./share-code.mjs";
import {findUpgrades,idleDews,rankEqually,describe,kinds,fair} from "./upgrades.mjs";

// Icons for our buttons, drawn on a 24 x 24 grid.
export const icons={turbo:"M13 2 4.5 13.5H11L10 22l8.5-11.5H12Z",
 steam:"M11.979 0C5.678 0 .511 4.86.022 11.037l6.432 2.658c.545-.371 1.203-.59 1.912-.59.063 0 .125.004.188.006l2.861-4.142V8.91c0-2.495 2.028-4.524 4.524-4.524 2.494 0 4.524 2.031 4.524 4.527s-2.03 4.525-4.524 4.525h-.105l-4.076 2.911c0 .052.004.105.004.159 0 1.875-1.515 3.396-3.39 3.396-1.635 0-3.016-1.173-3.331-2.727L.436 15.27C1.862 20.307 6.486 24 11.979 24c6.627 0 11.999-5.373 11.999-12S18.605 0 11.979 0zM7.54 18.21l-1.473-.61c.262.543.714.999 1.314 1.25 1.297.539 2.793-.076 3.332-1.375.263-.63.264-1.319.005-1.949s-.75-1.121-1.377-1.383c-.624-.26-1.29-.249-1.878-.03l1.523.63c.956.4 1.409 1.5 1.009 2.455-.397.957-1.497 1.41-2.454 1.012H7.54zm11.415-9.303c0-1.662-1.353-3.015-3.015-3.015-1.665 0-3.015 1.353-3.015 3.015 0 1.665 1.35 3.015 3.015 3.015 1.663 0 3.015-1.35 3.015-3.015zm-5.273-.005c0-1.252 1.013-2.266 2.265-2.266 1.249 0 2.266 1.014 2.266 2.266 0 1.251-1.017 2.265-2.266 2.265-1.253 0-2.265-1.014-2.265-2.265z"};
export function icon(b,path){
  const ns="http://www.w3.org/2000/svg",svg=document.createElementNS(ns,"svg"),line=document.createElementNS(ns,"path");
  svg.setAttribute("viewBox","0 0 24 24");svg.setAttribute("aria-hidden","true");line.setAttribute("d",path);
  svg.append(line);b.prepend(svg);
}

export function mountTools({host,node,button,faces,busy}){
 const name=id=>host.records().find(r=>r.id===id)?.name||id;
 function open(title,note){
   const dialog=node(document.body,"dialog","sa-report sa-extra");
   dialog.setAttribute("aria-label",title);
   const head=node(dialog,"div","sa-head"),label=node(head,"div","sa-label");
   node(label,"small","",note);node(label,"strong","",title);
   const body=node(dialog,"div","sa-body"),actions=node(dialog,"div","sa-actions");
   dialog.onkeydown=e=>e.stopPropagation();
   dialog.onclose=()=>dialog.remove();
   const session=host.session();
   return {dialog,body,actions,alive:()=>dialog.open&&host.dialog.open&&host.session()===session};
 }

 async function share(){
   if(busy())return;
   let code="";
   try{code=encodeShare(await host.encode())}catch(error){console.error("[share code]",error)}
   if(!host.dialog.open)return;
   const {dialog,body,actions,alive}=open("Share code","Your formation as text");
   const alert=node(body,"div","sa-alert");
   alert.setAttribute("role","alert");alert.hidden=true;
   const warn=text=>{alert.textContent=text;alert.hidden=!text;input.setAttribute("aria-invalid",String(!!text));if(text)dialog.scrollTop=0};
   node(body,"p","sa-note","Anyone with this mod can paste this code to see your formation. It holds the characters, their places and elements. Levels and gear are not included.");
   const own=node(body,"textarea","sa-code",code);
   own.readOnly=true;own.rows=4;own.spellcheck=false;own.setAttribute("aria-label","Your share code");
   own.onfocus=()=>own.select();
   const copy=button(node(body,"div","sa-row"),"sa-deep","Copy code",async()=>{
     let done=false;
     try{await navigator.clipboard.writeText(code);done=true}
     catch{own.focus();own.select();done=document.execCommand("copy")}
     copy.textContent=done?"Copied":"Press Ctrl + C";
     setTimeout(()=>copy.textContent="Copy code",1800);
   });
   copy.disabled=!code;
   node(body,"p","sa-note","Got a code from someone else? Paste it here. It only changes the draft, so Undo brings your own formation back.");
   const input=node(body,"textarea","sa-code");
   input.rows=4;input.spellcheck=false;input.placeholder="SQT1-…";input.setAttribute("aria-label","Share code from someone else");
   button(actions,"","Close",()=>dialog.close());
   const load=button(actions,"sa-deep","Preview formation",()=>{
     if(!alive())return;
     const text=decodeShare(input.value);
     if(!text){warn("This code is not complete. Copy it again, from SQT1- to the end.");return}
     const plan=host.decode(text),wanted=text.split(" ").filter(x=>x!=="-").length,found=plan.cells.filter(Boolean).length;
     if(!found){warn("You don't have any of these characters yet.");return}
     host.unpick();host.commit(plan);dialog.close();
     host.say(found<wanted?(wanted-found)+" you don't have yet · their places are empty":"Shared formation loaded");
   });
   load.disabled=true;
   input.oninput=()=>{load.disabled=!input.value.trim();warn("")};
   dialog.showModal();(code?copy:input).focus();
 }

 // Loaded when needed, so a change in the game can never stop the rest of the mod.
 async function gameTools(){
   const [equipment,q7,signatures,zenith]=await Promise.all(["equipment","q7","signature-abilities","zenith"].map(x=>import("../systems/"+x+".js")));
   const tools={...equipment,...q7,...signatures,...zenith};
   for(const key of ["generateEquipment","equipmentReforgeReward","isQ7","isQ7Open","hasSignature","isSignatureItem","zenithTier","zenithStats","zenithStock","isZenith","isZenithTierOpen","writeZenith"])
     if(typeof tools[key]!=="function")throw Error("Missing "+key);
   return tools;
 }

 // Pictures are extra: without them the advice still works.
 async function pictures(){
   const [gear,dew]=await Promise.all(["equipment-art","zenith-drop-art"].map(x=>import("./"+x+".js").catch(()=>({}))));
   return x=>{
     const box=document.createElement("span");box.className="sa-item";box.setAttribute("aria-hidden","true");
     try{
       if(x.item)box.append(gear.equipmentArt(x.item));
       else if(x.kind==="zenith"){const img=document.createElement("img");img.alt="";img.src=dew.zenithDropUrl(x.tier);box.append(img)}
     }catch{}
     if(x.kind==="q7")node(box,"b","","Q7");
     if(x.kind==="level")node(box,"b","","+"+(x.to-x.from));
     return box;
   };
 }

 function upgrades(){
   if(busy())return;
   const {dialog,body,actions,alive}=open("Upgrade advice","What to invest in");
   const tabs=node(body,"div","sa-row sa-tabs"),result=node(body,"div","");
   let turn=0,endgame=false;
   const views=[["Next upgrade",next],["Best carries",equal]].map(([text,fn])=>{
     const b=button(tabs,"",text,()=>show(b,fn));return b;
   });
   const row=(parent,id,small,value,share)=>{
     const line=node(parent,"div","sa-line"),pic=node(line,"span","sa-face");faces.dress(pic,id);pic.setAttribute("aria-hidden","true");
     const copy=node(line,"span","sa-label");node(copy,"small","",small);node(copy,"strong","",name(id));
     node(line,"span","sa-gain",value);line.style.setProperty("--share",Math.max(0,Math.min(1,share)));
     return line;
   };
   async function show(tab,fn){
     const mine=++turn,open=()=>mine===turn&&alive();
     for(const b of views)b.setAttribute("aria-pressed",String(b===tab));
     result.replaceChildren();
     const line=node(result,"p","sa-note","Preparing…"),meter=node(result,"progress","sa-meter");
     line.setAttribute("aria-live","polite");
     const progress=(text,i,n)=>{line.textContent=n?text+"  ·  "+i+" / "+n:text;if(n){meter.max=n;meter.value=i}else meter.removeAttribute("value")};
     try{
       const tools=await gameTools();
       if(!open())return;
       await fn({snapshot:host.snapshot(),tools,alive:open,progress});
     }catch(error){
       if(!open())return;
       console.error("[upgrade advice]",error);
       result.replaceChildren();node(result,"p","sa-note","This didn't work with the current version of the game.");
     }
   }
   async function next(job){
     const plan=host.wholePlan(host.getDraft());
     const picture=await pictures();
     const found=await findUpgrades({...job,plan,analyse:host.analyse,links:host.analyse(plan.cells,plan.elements).links});
     if(!job.alive())return;
     result.replaceChildren();
     node(result,"p","sa-note","These single upgrades help the formation you have open the most:");
     const filter=node(result,"div","sa-row"),list=node(result,"div","");
     const {equipment}=job.snapshot.state,facts={mana:found.budget,crystals:equipment.reforgeCrystals||0,q7Cost:job.tools.Q7?.cost,targets:[equipment.targetUnitId,...equipment.extraTargetUnitIds||[]]};
     const idle=idleDews(found.list,job.tools,job.snapshot.game);
     const present=Object.keys(kinds).filter(k=>found.list.some(x=>x.kind===k)||k==="zenith"&&idle.length);
     const paint=kind=>{
       for(const b of filter.children)b.setAttribute("aria-pressed",String(b.dataset.kind===kind));
       list.replaceChildren();
       if(kind==="zenith")for(const text of idle)node(list,"p","sa-note",text);
       const [first,...rest]=found.list.filter(x=>!kind||x.kind===kind),say=x=>describe(x,name(x.id),{...facts,other:x.other?name(x.other):""});
       if(!first)return;
       const top=say(first),hero=node(list,"div","sa-hero"),art=node(hero,"span","sa-art"),url=host.card(first.id)?.url||job.snapshot.state.units[first.id]?.fileUrl;
       if(url)art.style.backgroundImage="url("+JSON.stringify(url)+")";
       const copy=node(hero,"div","sa-what");
       node(copy,"span","sa-tag","Best upgrade");node(copy,"strong","",top.title);node(copy,"span","sa-big",top.long);node(copy,"small","",top.cost);
       hero.append(picture(first));
       const lines=node(list,"div","sa-steps");
       rest.forEach((x,i)=>{
         const text=say(x),line=node(lines,"div","sa-step");
         node(line,"span","sa-rank",String(i+2));
         const pic=node(line,"span","sa-face");faces.dress(pic,x.id);pic.setAttribute("aria-hidden","true");
         line.append(picture(x));
         const what=node(line,"span","sa-what");node(what,"strong","",text.title);node(what,"small","",text.cost);
         const gain=node(line,"span","sa-gain",text.short);node(gain,"small","","team DPS");
       });
     };
     if(present.length>1)for(const kind of ["",...present]){const b=button(filter,"",kinds[kind]||"All",()=>paint(kind));b.dataset.kind=kind}
     if(found.list.length)paint("");
     else node(list,"p","sa-note","No single upgrade made a clear difference.");
     node(result,"p","sa-note","Estimates from the game's own simulator, with "+found.tried+" upgrades tried. Gear is an average roll. How long something takes to farm is not counted.");
   }
   async function equal(job){
     // Starts with what you can get now. The other list shows strengths that open much later in the game.
     const {rows,zenith}=await rankEqually({...job,endgame});
     if(!job.alive())return;
     result.replaceChildren();
     const when=node(result,"div","sa-row sa-tabs");
     for(const [text,later,title] of [["Now",false,"Zenith only for the rarities that have it open now"],["Endgame",true,"Assuming every character can Zenith"]]){
       const b=button(when,"",text,()=>{if(endgame!==later){endgame=later;show(views[1],equal)}});
       b.title=title;b.setAttribute("aria-pressed",String(endgame===later));
     }
     node(result,"p","sa-note","Who is worth investing in? This compares everyone as if they had the same level and gear, so it doesn't matter who you leveled most.");
     const list=node(result,"div","sa-lines");
     node(result,"p","sa-note","Damage of each character at level 1, in average Q6 gear with signatures"+(endgame?", assuming every character can Zenith":zenith.length?", with Zenith for the rarities that have it now ("+["c","uc","r","sr","lr","angel","demon"].filter(t=>zenith.includes(t)).map(t=>({angel:"angels",demon:"demons"})[t]||t.toUpperCase()).join(", ")+")":"")+", with "+fair.essences.toLocaleString("en")+" of each essence and the buffs of a strong team. Without favorite, relics, stars and pins. Characters who mainly buff others score low here, but can still be great for your team.");
     rows.slice(0,50).forEach((x,i)=>row(list,x.id,"#"+(i+1)+" · now Lv "+x.level,(100*x.dps/rows[0].dps).toFixed(x.dps<rows[0].dps/10?1:0)+"%",x.dps/rows[0].dps));
   }
   button(actions,"","Close",()=>dialog.close());
   dialog.showModal();
   show(views[0],next);
 }

 const code=button(host.tools,"fb-button sa-tool sa-share","Share code",share);
 icon(code,"M8.6 10.6 15.4 6.7M8.6 13.4l6.8 3.9M9 12a3 3 0 1 1-6 0a3 3 0 0 1 6 0ZM21 5.2a3 3 0 1 1-6 0a3 3 0 0 1 6 0ZM21 18.8a3 3 0 1 1-6 0a3 3 0 0 1 6 0Z");
 code.title="Copy this formation as a code, or load one from someone else";
 const advice=button(host.tools,"fb-button sa-tool sa-advice","Upgrade advice",upgrades);
 icon(advice,"M4 20h16M12 16V4M6.5 9.5 12 4l5.5 5.5");
 advice.title="See which upgrade gives your team the most DPS";
}
