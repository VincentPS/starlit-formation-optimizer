const interval=300;

// Starts the next challenge through the game's own start function, only after the
// previous result is in. Battles, rewards and saves are all left to the game.
export function createFarm(host,paint,schedule=setTimeout,clear=clearTimeout){
 let active=false,timer=null,phase="idle",stage=0,climb=false,limit=0;
 let run="",tries=0,wins=0,resume=false,gained={};
 const render=()=>paint({active,phase,stage,climb,limit,wins,gained});
 function stop(reason="stopped"){
   if(timer!==null)clear(timer);
   timer=null;active=false;phase=reason;render();
 }
 function count(result){
   if(!result.defeated)return;
   wins++;
   for(const {itemId,count} of result.rewards)gained[itemId]=(gained[itemId]||0)+count;
 }
 function next(){
   if(!host.start(stage)){
     if(++tries>=20)return stop("stalled");
     phase="waiting";return;
   }
   tries=0;resume=false;run=host.state().challengeRun.id;phase="fighting";
 }
 function step(){
   const s=host.state();
   if(host.blocked()){phase="waiting";return}
   // Seal 11 plays the ending. The game returns to normal battles afterwards.
   if(s.endingOpen||s.endingState?.pendingVictory){
     const result=s.challengeRun?.id===run&&s.challengeRun.result;
     if(result&&!resume&&finish(result))return;
     resume=true;phase="waiting";return;
   }
   if(resume){
     if(s.battlePhase==="result"&&!s.challengeSelecting&&s.battleMode==="normal")next();
     else phase="waiting";
     return;
   }
   if(s.battleMode!=="challenge"||s.challengeRun?.id!==run)return stop("left");
   if(s.battlePhase!=="result"){phase="fighting";return}
   if(!s.challengeRun.result||s.challengeSelecting||s.isResultPaused){phase="paused";return}
   if(tries||!finish(s.challengeRun.result))next();
 }
 // Counts a result once and picks the next seal. Returns true when the farm is over.
 function finish(result){
   count(result);
   if(!result.defeated){
     if(!climb||stage<=1){stop("failed");return true}
     climb=false;stage--;
   }else if(limit&&wins>=limit){stop("done");return true}
   else if(climb)stage=Math.min(stage+1,host.unlocked());
   return false;
 }
 function tick(){
   timer=null;
   if(!active)return;
   try{
     step();
     if(!active)return;
     render();timer=schedule(tick,interval);
   }catch(error){console.error("Seal farm",error);stop("stalled")}
 }
 return {
   get active(){return active},
   // The first challenge has already been started by the game's own button.
   start(options){
     const s=host.state();
     if(active||s.battleMode!=="challenge"||!s.challengeRun||s.challengeRun.result)return false;
     active=true;climb=!!options.climb;limit=options.limit||0;
     stage=s.challengeRun.stage.id;run=s.challengeRun.id;
     tries=wins=0;resume=false;gained={};phase="fighting";
     render();timer=schedule(tick,interval);
     return true;
   },
   stop
 };
}

// Empty means no limit.
export function parseLimit(value){
 const text=String(value).trim();
 if(!text)return 0;
 return /^\d{1,6}$/.test(text)&&+text>0?+text:null;
}

export function mountSealFarm(host){
 const launch=document.querySelector("#challenge-dialog .cg-launch"),begin=launch?.querySelector(".cg-go");
 const skip=document.getElementById("battle-skip"),anchor=skip?.closest(".help-anchor")||skip;
 if(!begin||!anchor?.parentElement||document.getElementById("sa-farm"))return;
 const sheet=document.createElement("link");
 sheet.rel="stylesheet";sheet.href=new URL("seal-farm.css",import.meta.url).href;document.head.append(sheet);
 function add(parent,tag,cls,text=""){
   const n=document.createElement(tag);n.className=cls;n.textContent=text;
   if(tag==="button")n.type="button";
   parent.append(n);return n;
 }
 const items=[["attack_up","Attack","#ff9d93"],["crit_rate_up","Crit chance","#84c9ff"],["crit_mult_up","Crit damage","#cda6ff"],["speed_up","Speed","#7ee6b0"]];
 const reasons={stopped:"Stopped",failed:"Seal not broken",done:"Finished",left:"Challenge left",stalled:"Stopped by the game"};
 const number=new Intl.NumberFormat("en",{notation:"compact",maximumFractionDigits:1});

 const row=document.createElement("div");row.className="sf-setup";
 begin.after(row);
 const modes=add(row,"div","sf-modes");modes.setAttribute("role","group");modes.setAttribute("aria-label","Farm mode");
 const repeat=add(modes,"button","","Repeat"),climb=add(modes,"button","","Climb");
 repeat.title="Break the selected seal again and again. Stops if it holds.";
 climb.title="Move on to the next seal after every win. If one holds, go back one seal and farm that.";
 const field=add(row,"label","sf-runs","Wins");
 const runs=add(field,"input","");
 runs.inputMode="numeric";runs.placeholder="∞";runs.maxLength=6;
 runs.title="Stop after this many wins. Leave empty to keep going.";
 const go=add(row,"button","sf-go","Auto farm");
 let mode=localStorage.getItem("saFarmMode")==="climb"?"climb":"repeat";
 runs.value=localStorage.getItem("saFarmWins")||"";
 function choose(value){
   mode=value;localStorage.setItem("saFarmMode",value);
   repeat.setAttribute("aria-pressed",String(value==="repeat"));
   climb.setAttribute("aria-pressed",String(value==="climb"));
 }
 repeat.onclick=()=>choose("repeat");climb.onclick=()=>choose("climb");choose(mode);
 runs.oninput=()=>runs.setCustomValidity("");
 // The dialog uses the arrow keys to change seals.
 runs.onkeydown=event=>{
   event.stopPropagation();
   if(event.key==="Enter"){event.preventDefault();go.click()}
   if(event.key==="Escape")begin.focus();
 };

 const bar=document.createElement("div");bar.id="sa-farm";bar.hidden=true;
 anchor.before(bar);
 const copy=add(bar,"div","sf-copy"),title=add(copy,"small",""),gains=add(copy,"strong","");
 const end=add(bar,"button","sf-stop","Stop");
 let last="";
 function paint({active,phase,stage,climb,limit,wins,gained}){
   const got=items.filter(([id])=>gained[id]);
   const key=[active,phase,stage,climb,limit,wins].join("|");
   if(key===last)return;last=key;
   bar.hidden=false;bar.dataset.phase=active?phase:"ended";
   document.getElementById("sa-encounter")?.toggleAttribute("hidden",true);
   title.textContent=(active?(climb?"Climbing":"Farming"):reasons[phase]||reasons.stopped)+" · Seal "+stage+" · "+wins+(limit?" / "+limit:"")+(wins===1&&!limit?" win":" wins");
   gains.textContent=got.length?"":"No essences yet";
   for(const [id,,color] of got)add(gains,"span","","+"+number.format(gained[id])).style.color=color;
   gains.title=got.map(([id,name])=>name+" essence +"+gained[id].toLocaleString("en")).join("\n");
   end.textContent=active?"Stop":"Close";
   end.title=active?"Stop farming. The current battle continues.":"";
 }
 const farm=createFarm(host,paint);
 go.onclick=()=>{
   const limit=parseLimit(runs.value);
   runs.setCustomValidity(limit===null?"Enter a whole number, or leave it empty.":"");
   if(!runs.reportValidity()||begin.disabled||farm.active)return;
   localStorage.setItem("saFarmWins",limit?String(limit):"");
   begin.click();
   farm.start({climb:mode==="climb",limit});
 };
 end.onclick=()=>{
   if(farm.active)return farm.stop();
   bar.hidden=true;last="";
   document.getElementById("sa-encounter")?.removeAttribute("hidden");
 };
 window.addEventListener("pagehide",()=>farm.active&&farm.stop(),{once:true});
}
