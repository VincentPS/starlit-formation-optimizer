import {short,change} from "./numbers.mjs";
import {createGoals,showMetrics} from "./goal-ui.mjs";
import {attachLive} from "./live-ui.mjs";
import {inspectAchievements} from "./achievements.mjs";
import {runOptimizer,searchesFor} from "./optimizer.mjs";
import {mountTools,icon,icons} from "./tools-ui.mjs";

const css=document.createElement("link");
css.rel="stylesheet";
css.href=new URL("./optimizer.css",import.meta.url).href;
document.head.append(css);

function node(parent,tag,cls,text){
  const n=document.createElement(tag);
  n.className=cls;
  if(text!==undefined)n.textContent=text;
  parent.append(n);
  return n;
}
function button(parent,cls,text,fn){
  const b=node(parent,"button",cls,text);
  b.type="button";b.onclick=fn;
  return b;
}
export function mountOptimizer(host){
  const {left,apply,faces}=host;
  const bar=node(left,"div","sa-bar");
  const picker=button(bar,"sa-focus","",openPicker);
  picker.setAttribute("aria-haspopup","dialog");
  picker.setAttribute("aria-expanded","false");
  const mode=createGoals({node,button,host,bar});
  const deep=button(bar,"sa-deep","✦ Deep Optimize",()=>start());
  deep.title="Searches for a better formation until it stops improving";
  const turbo=button(host.tools,"fb-button sa-tool sa-turbo","",()=>{
    localStorage.setItem("optimizerTurbo",String(!useTurbo()));
    refreshTurbo();
  });
  const useTurbo=()=>localStorage.getItem("optimizerTurbo")!=="false";
  function refreshTurbo(){
    turbo.textContent=useTurbo()?"Turbo · On":"Turbo · Off";
    icon(turbo,icons.turbo);
    turbo.setAttribute("aria-pressed",String(useTurbo()));
    turbo.title="Turbo screens every legal swap and focus position. Strict DPS checks always apply.";
  }
  refreshTurbo();
  const verify=button(host.tools,"fb-button sa-tool sa-steam","Steam achievements",async()=>{
    verify.disabled=true;
    const session=host.session();
    let text;
    try{text=await inspectAchievements(window.gameApi,host.achievementIds())}
    catch{text="Steam achievements unavailable."}
    finally{verify.disabled=false}
    if(session!==host.session()||!host.dialog.open||job)return;
    const report=node(document.body,"dialog","sa-report");
    report.setAttribute("aria-label","Steam achievements");
    node(report,"div","sa-head","Steam achievements");
    const content=node(report,"div","sa-body");
    node(content,"p","",text);
    node(content,"p","sa-note","This checks the current Steam client. Verify new unlocks on your Steam profile.");
    button(node(report,"div","sa-actions"),"sa-deep","Close",()=>report.close());
    report.onclose=()=>report.remove();
    report.showModal();
  });
  icon(verify,icons.steam);
  mountTools({host,node,button,faces,busy:()=>Boolean(job)});
  const second=mode.attach(()=>openPicker(true));
  second.setAttribute("aria-haspopup","dialog");
  let secondary="",choosingSecond=false;
  const live=attachLive(host,bar,node,button);
  const menu=node(host.dialog,"div","sa-picker");
  menu.popover="auto";
  menu.setAttribute("role","dialog");
  menu.setAttribute("aria-label","Choose focus");
  const input=node(menu,"input","sa-search");
  input.type="search";input.placeholder="Search characters";
  input.setAttribute("aria-label",input.placeholder);
  const list=node(menu,"div","sa-roster");
  let selected="", roster=[], job=null;
  function face(p,id){
    const pic=node(p,"span","sa-face",id?"":"✦");
    if(id)faces.dress(pic,id);
    pic.setAttribute("aria-hidden","true");
  }
  function label(p,r,role="Focus"){
    face(p,r?.id);
    const copy=node(p,"span","sa-label");
    node(copy,"small","",r?role+" · Lv "+r.level:role);
    node(copy,"strong","",r?.name||(role==="Second"?"Auto · 2nd highest DPS":"Auto · highest DPS"));
  }
  function paint(){
    second.replaceChildren();
    label(second,roster.find(r=>r.id===secondary),"Second");
    node(second,"span","sa-arrow","▾");
    picker.replaceChildren();
    label(picker,roster.find(r=>r.id===selected));
    node(picker,"span","sa-arrow","▾");
  }
  function filter(){
    list.replaceChildren();
    const q=input.value.trim().toLowerCase();
    const pair=mode.value==="Dual Carry";
    for(const r of [null,...roster]){
      if(pair&&r&&r.id===(choosingSecond?selected:secondary))continue;
      const id=r?.id||"";
      if(!(r?.name||"Auto highest DPS").toLowerCase().includes(q))continue;
      const item=button(list,"sa-option","",()=>{
        if(choosingSecond){secondary=id;localStorage.setItem("optimizerSecond",id)}
        else{
          selected=id;localStorage.setItem("optimizerFocus",id);
          if(selected===secondary){secondary="";localStorage.removeItem("optimizerSecond")}
        }
        paint();menu.hidePopover();(choosingSecond?second:picker).focus();
      });
      item.setAttribute("aria-pressed",String(id===(choosingSecond?secondary:selected)));
      label(item,r,choosingSecond?"Second":"Focus");
    }
    if(!list.children.length)node(list,"p","","No matching characters");
  }
  input.oninput=filter;
  menu.onkeydown=e=>{
    e.stopPropagation();
    if(e.key==="Escape"){e.preventDefault();menu.hidePopover();(choosingSecond?second:picker).focus()}
    if(e.key==="Enter"&&e.target===input){e.preventDefault();list.querySelector("button")?.click()}
    if(["ArrowDown","ArrowUp"].includes(e.key)){
      e.preventDefault();
      const next=e.key==="ArrowDown"?e.target.nextElementSibling:e.target.previousElementSibling;
      (e.target===input?list.querySelector("button"):next||input)?.focus();
    }
  };
  menu.ontoggle=()=>{picker.setAttribute("aria-expanded",String(!choosingSecond&&menu.matches(":popover-open")));second.setAttribute("aria-expanded",String(choosingSecond&&menu.matches(":popover-open")))};
  function openPicker(secondaryPicker=false){
    if(menu.matches(":popover-open"))return menu.hidePopover();
    choosingSecond=secondaryPicker===true;
    menu.setAttribute("aria-label",choosingSecond?"Second carry":"Focus");
    const rect=(choosingSecond?second:picker).getBoundingClientRect();
    menu.style.left=Math.max(6,Math.min(rect.left,innerWidth-360))+"px";
    menu.style.top=rect.bottom+5+"px";
    menu.style.maxHeight=Math.max(110,innerHeight-rect.bottom-16)+"px";
    input.value="";filter();menu.showPopover();input.focus();
    list.scrollTop=0;
  }
  function close(){
    mode.close();live.close();
    if(menu.matches(":popover-open"))menu.hidePopover();
    if(job)job.finish("");
  }
  async function start(){
    if(job)return;
    const config={...mode.config(),secondary};
    if(config.mode==="Dual Carry"&&(selected&&selected===secondary||roster.length<2)){
      host.say("Choose a different second carry");openPicker(true);return;
    }
    const session=host.session();
    const dialog=node(document.body,"dialog","sa-report");
    const fast=useTurbo()||config.mode==="Zero Waste",runs=searchesFor(config.mode,fast);
    const title=config.mode==="Zero Waste"?"Zero Waste":fast?"Deep Optimize · Turbo":"Deep Optimize";
    dialog.setAttribute("aria-label",title);
    let resolve;
    const active={finish(choice){
      if(active!==job)return;
      job=null;
      dialog.close();dialog.remove();resolve?.(choice);
    }};
    job=active;
    const cancel=()=>active.finish("");
    dialog.oncancel=e=>{e.preventDefault();cancel()};
    dialog.onkeydown=e=>{
      e.stopPropagation();
      if(e.key==="Escape"){e.preventDefault();cancel()}
    };
    const name=id=>roster.find(r=>r.id===id)?.name||id;
    const isOpen=()=>job===active&&host.dialog.open&&host.session()===session;
    const head=node(dialog,"div","sa-head");
    face(head,selected);
    const heading=node(head,"div","sa-label");
    node(heading,"small","",mode.value);
    node(heading,"strong","",title);
    const body=node(dialog,"div","sa-body");
    const line=node(body,"p","sa-note","Preparing formation…");
    const meter=node(body,"progress","sa-meter");
    const counts=fast&&config.mode!=="Zero Waste"?node(body,"p","sa-note","Preparing zero-waste scan…"):null;
    let summary="";
    function coverage({swaps,positions,screened,pairs}){
      if(pairs!==undefined){
        summary=pairs+" mutual pairs · "+swaps.toLocaleString("en")+" swaps checked · "+screened+" selected for simulation";
        if(counts)counts.textContent=summary;
        return;
      }
      summary=swaps.toLocaleString("en")+" legal swaps · "+positions+" focus positions · "+screened+" selected for simulation";
      if(counts)counts.textContent=summary;
    }
    const actions=node(dialog,"div","sa-actions");
    const stop=button(actions,"","Cancel",cancel);
    dialog.showModal();
    const progress=(text,i,n)=>{
      text=text.replace("Run 1/1 · ","").replace(/^Run /,"Search ");
      line.textContent=n?text+"  ·  "+i+" / "+n:text;
      if(n){meter.max=n;meter.value=i}else meter.removeAttribute("value");
    };
    let completed=0,early=false;
    const finish=button(actions,"","Finish after this round",()=>{
      early=true;
      finish.disabled=true;
      finish.textContent="Finishing this round…";
    });
    const verifying=()=>finish.remove();
    const detail=node(body,"p","sa-note","Searching for zero wasted targets…");
    function passDone(pass,best){
      completed=pass;
      detail.textContent=(runs>1?pass+" / "+runs+" complete · ":"")+(best?
        (config.mode==="Mutual Links"?best.stats.pairs+" pairs · "+best.stats.covered+" linked · Focus ":"Preliminary (5 samples) · Focus ")+short(best.stats.focus)+" · Team "+short(best.stats.team)+" · 0 wasted":
        "No improvement yet");
    }
    const wait=preview=>new Promise(done=>{
      resolve=done;
      stop.textContent=preview?"Cancel":"Close";
      if(preview)button(actions,"sa-deep","Preview formation",()=>done("preview"));
    });
    async function compare({inUse,focus,secondary:chosen,before,start,base,baseline,holdout,best,repair,minimum,candidate,unused}){
      verifying();
      if(chosen)config.secondary=chosen;
      head.replaceChildren();face(head,focus);head.append(heading);
      heading.lastChild.textContent=name(focus)+(config.mode==="Dual Carry"?" + "+name(config.secondary):"");
      heading.firstChild.textContent=mode.value==="Zero Waste"?"Zero Waste · Minimum moves":title+" · "+mode.value;
      body.replaceChildren();
      dialog.classList.add("sa-review");
      if(fast&&summary)node(body,"p","sa-note","Last scan · "+summary);
      node(body,"p","sa-note",mode.protection(config)+(config.mode==="Dual Carry"?" · "+config.share+"% / "+(100-config.share)+"%":"")+" · 0 wasted required");
      const rejected=Boolean(candidate?.reasons.length);
      const choices=[];
      if(best)choices.push(["preview",best,"Best verified"]);
      if(repair&&repair!==best)choices.push(["repair",repair,"Minimum moves"]);
      if(candidate&&candidate!==best&&candidate!==repair)
        choices.push([rejected?"experimental":"candidate",candidate,config.mode==="Mutual Links"?"Most mutual links":"Preliminary winner"]);
      if(!choices.length){
        node(body,"p","sa-note",config.mode==="Zero Waste"&&!before?"Already at zero wasted. No moves needed.":"No distinct zero-waste proposal found. Your draft is unchanged.");
        showMetrics(node,body,config,{stats:base},base,name);
        return wait(false);
      }
      const locked=candidate?.reasons.includes("Custom requirements not met");
      // The board can hold a draft that is weaker than the formation in use. Then a gain on that draft means little.
      const weaker=stats=>inUse&&(stats.team<inUse.stats.team||stats.focus<inUse.stats.focus);
      const warn=(parent,stats)=>{
        if(!weaker(stats))return;
        const alert=node(parent,"div","sa-risk");alert.setAttribute("role","alert");
        node(alert,"strong","","The formation you use now is stronger");
        node(alert,"div","",short(inUse.stats.team)+" team DPS in use · "+short(stats.team)+" here. Cancel, click From current and search from there.");
      };
      if(!best&&rejected&&!locked&&!before){
        const box=node(body,"div","sa-best");
        node(box,"strong","","Nothing better found");
        node(box,"span","sa-big",short(base.team)+" team DPS");
        node(box,"span","","This search could not improve the formation on the board. Try again after your next upgrade.");
        warn(body,base);
        actions.replaceChildren(stop);stop.textContent="Close";
        const next=await new Promise(done=>{resolve=done;button(actions,"","Show the closest one",()=>done("look"))});
        if(next!=="look")return next;
        box.remove();for(const old of body.querySelectorAll(".sa-risk"))old.remove();
      }
      const controls=node(body,"div","sa-controls");
      let policy=null;
      if(rejected&&!locked&&!fast){
        policy=node(controls,"select","sa-proposal");
        policy.setAttribute("aria-label","DPS protection");
        policy.add(new Option("Strict mode","strict"));
        policy.add(new Option("Experimental mode","experimental"));
      }
      const selector=node(controls,"select","sa-proposal");
      selector.setAttribute("aria-label","Formation to compare");
      for(const [id,t,label] of choices)
        selector.add(new Option(label+" · "+t.moved+" moved",id));
      const result=node(body,"div","");
      return new Promise(done=>{
        resolve=done;
        function render(){
          const [id,t]=choices[selector.selectedIndex];
          const failed=id==="experimental";
          const override=failed&&policy?.value==="experimental";
          const allowed=!failed||override;
          actions.replaceChildren(stop);
          stop.textContent=allowed||failed&&!locked?"Cancel":"Close";
          result.replaceChildren();
          warn(result,t.stats);
          if(failed){
            const alert=node(result,"div","sa-risk");
            node(alert,"strong","",locked?"Custom requirements not met":"DPS warning · Not recommended");
            for(const reason of t.reasons)node(alert,"div","",reason);
            node(alert,"div","",locked?"Change your Custom settings and search again.":"Use anyway opens this formation as a draft. DPS may drop. Undo reverts it.");
          }else if(candidate&&candidate!==t){
            node(result,"p","sa-note","Preliminary winner · "+short(candidate.preliminary.focus)+" focus DPS. Select it above to inspect the final checks.");
          }
          showMetrics(node,result,config,t,base,name);
          const table=node(result,"table","sa-stats");
          const header=node(table,"tr","");
          for(const x of ["Estimated DPS","Current","Candidate","Change"])node(header,"th","",x);
          for(const [key,text] of [["focus",name(focus)],["team","Team"]]){
            const group=node(table,"tr","sa-group");
            node(group,"th","",text).colSpan=4;
            for(const [label,a,b] of [["First 5",baseline,t.preliminary],["Extra 10",holdout,t.fresh],["Final · 15",base,t.stats]]){
              const row=node(table,"tr",a===base?"sa-final":"");
              node(row,"td","",label);
              for(const x of [a[key],b[key]]){
                const cell=node(row,"td","",short(x));
                cell.title=Math.round(x).toLocaleString("en");
              }
              const diff=b[key]-a[key];
              node(row,"td",diff>0?"sa-up":diff<0?"sa-down":"",
                change(a[key],b[key]));
            }
          }
          const foot=node(result,"div","sa-summary");
          node(foot,"span","","Wasted  "+before+" → 0");
          if(unused||t.unused){
            const line=node(foot,"span","","Unused ability strength  "+unused+" → "+t.unused);
            line.title="Ability strength does nothing for a character whose own ability also gives ability strength.";
          }
          node(foot,"span","","Resonance  "+start.rows+" → "+t.rows);
          node(foot,"span","",t.moved+" moved"+(before?" · minimum "+minimum:""));
          node(result,"p","sa-note","Each sample covers "+(config.mode==="Sustained DPS"?240:120)+" combat seconds. Preview changes only the draft."+(fast&&!failed&&config.mode!=="Zero Waste"&&config.mode!=="Mutual Links"?" Run it again afterwards: once small changes stop helping, it tries moving your carry with her whole group.":""));
          if(allowed){
            live.offer(actions,{start,base,best:t,focus,name:name(focus),mode:(override?"Experimental · ":"")+mode.value},done);
            if(!failed)button(actions,"sa-deep",id==="repair"?"Preview repair":"Preview formation",()=>done(id));
          }
          if(failed&&!locked){
            const use=button(actions,"sa-deep","Use anyway",()=>done("use-anyway"));
            use.title="Preview this candidate despite the DPS warning. Nothing is saved yet.";
          }
        }
        if(policy)policy.onchange=()=>{
          selector.value=policy.value==="experimental"?"experimental":choices[0][0];
          render();
        };
        selector.onchange=render;
        render();
      }).then(choice=>{
        if(choice==="validate"){
          cancel();
          if(host.dialog.open)live.open();
        }
        return choice;
      });
    }
    try{
      await new Promise(done=>setTimeout(done,25));
      if(!isOpen())return;
      const startingIds=host.liveUnits().map(u=>u.id).sort().join(",");
      const startPool=async(...x)=>(await import("./battle-pool.mjs")).createPool(...x);
      await runOptimizer({...host,...config,startPool,loadReach:()=>import("./signature-reach.mjs"),turbo:fast,coverage,runs,passDone,roundDone:best=>passDone(completed,best),stopAfterRun:()=>early,verifying,
        rosterOk:()=>startingIds===host.liveUnits().map(u=>u.id).sort().join(","),mode:mode.value,focus:selected,
        isOpen,name,progress,compare,question:(_,msg)=>{verifying();body.replaceChildren();node(body,"p","sa-note",msg);return wait(false)}});
    }finally{cancel()}
  }
  return {close,sync(){
    live.sync();
    roster=host.records().slice().sort((a,b)=>a.name.localeCompare(b.name));
    const previous=localStorage.getItem("optimizerFocus");
    selected=roster.some(r=>r.id===previous)?previous:"";
    const previousSecond=localStorage.getItem("optimizerSecond");
    secondary=roster.some(r=>r.id===previousSecond&&r.id!==selected)?previousSecond:"";
    paint();
  }};
}
