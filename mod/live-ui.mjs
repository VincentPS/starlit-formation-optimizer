import {validation as live, WARMUP, WINDOW, dps, matches} from "./live-dps.mjs";

const number=new Intl.NumberFormat("en",{notation:"compact",maximumFractionDigits:2});
const fmt=x=>x==null?"—":number.format(x);
const pct=(x,y)=>x==null||y==null||!x?"—":(y>x?"+":"")+((y/x-1)*100).toFixed(1)+"%";
const phaseLabel={before:"Before",ready:"Baseline ready",after:"After",done:"Results",invalid:"Stopped"};

function status(r){
  const s=r[r.phase];
  if(!s)return phaseLabel[r.phase];
  const warm=s.warm<WARMUP;
  return phaseLabel[r.phase]+" · "+(warm?"Warm-up ":"")+Math.floor(warm?s.warm:s.seconds)+" / "+(warm?WARMUP:WINDOW)+"s";
}
export function attachLive(host,bar,node,button){
  let panel=null,timer;
  const strip=button(bar,"sa-live","",()=>open());
  strip.hidden=true;
  function paint(){
    const r=live.current;
    strip.hidden=!r;
    if(r)strip.textContent="Live DPS · "+r.name+" · "+status(r)+"   ›";
  }
  function close(){
    clearInterval(timer);
    if(panel){panel.close();panel.remove();panel=null}
  }
  function sync(){
    clearInterval(timer);
    paint();
    timer=setInterval(paint,400);
  }
  function open(){
    const r=live.current;
    if(!r||panel)return;
    const dialog=panel=node(document.body,"dialog","sa-report sa-validation");
    dialog.setAttribute("aria-label","Live DPS validation");
    const dismiss=()=>{close();sync()};
    dialog.oncancel=e=>{e.preventDefault();dismiss()};
    dialog.onkeydown=e=>{
      e.stopPropagation();
      if(e.key==="Escape"){e.preventDefault();dismiss()}
    };
    const head=node(dialog,"div","sa-head");
    host.faces.dress(node(head,"span","sa-face"),r.focus);
    const heading=node(head,"div","sa-label");
    node(heading,"small","",r.mode+" · "+r.name);
    node(heading,"strong","","Live DPS validation");
    const body=node(dialog,"div","sa-body");
    const note=node(body,"p","sa-note");
    const meter=node(body,"progress","sa-meter");
    const target=node(body,"div","");
    const warning=node(body,"p","sa-note");
    const actions=node(dialog,"div","sa-actions");
    const reset=button(actions,"","End test",()=>{live.reset();dismiss()});
    const preview=button(actions,"sa-deep","Preview formation",()=>{
      live.check(host.liveUnits());
      if(r.phase!=="ready")return;
      if(host.analyse(r.next.cells,r.next.elements).misses.length){live.fail();return}
      host.unpick();
      host.commit(Object.freeze({cells:Object.freeze(r.next.cells.slice()),elements:Object.freeze({...r.next.elements})}));
      dismiss();
      host.say("Use this formation to begin the after test");
    });
    button(actions,"","Close",dismiss);
    let last="";
    function update(){
      if(!panel||r!==live.current)return;
      live.check(host.liveUnits());
      const mark=status(r)+r.phase+r.note;
      if(mark===last)return;
      last=mark;
      reset.textContent=["invalid","done"].includes(r.phase)?"Clear":"End test";
      preview.hidden=r.phase!=="ready";
      const s=r[r.phase];
      meter.hidden=!s;
      if(s){
        meter.max=s.warm<WARMUP?WARMUP:WINDOW;
        meter.value=s.warm<WARMUP?s.warm:s.seconds;
      }
      const instructions={
        before:"Keep your current formation. Close this panel and let normal battles run.",
        ready:"Preview the saved proposal, then click Use this formation to start the second measurement.",
        after:"Keep this formation active until the after test finishes.",
        done:"Both measurements complete. Gap compares live DPS with the estimate.",
        invalid:""
      };
      note.textContent=status(r)+" · "+(r.note||instructions[r.phase]);
      target.replaceChildren();
      for(const [key,label] of [["focus",r.name],["team","Team"]]){
        const table=node(target,"table","sa-stats");
        const header=node(table,"tr","");
        for(const x of [label,"Before","After","Change"])node(header,"th","",x);
        const a=r.estimate.before[key], b=r.estimate.after[key];
        const x=dps(r.before,key),y=dps(r.after,key);
        for(const row of [["Estimated",fmt(a),fmt(b),pct(a,b)],["Live",fmt(x),fmt(y),pct(x,y)],["Gap",pct(a,x),pct(b,y),""]]){
          const tr=node(table,"tr","");
          row.forEach((value,i)=>node(tr,"td",i===3&&value.endsWith("%")?(value.startsWith("-")?"sa-down":"sa-up"):"",value));
        }
      }
      warning.textContent=(r.changed?"Levels or gear changed. Treat the comparison as approximate. ":"")+
        "Each side uses 15s warm-up and 120s of normal combat. Fever, solo and challenges are excluded. Results last until you quit.";
    }
    clearInterval(timer);
    update();
    timer=setInterval(()=>{paint();update()},400);
    dialog.showModal();
  }
  function offer(actions,proposal,finish){
    const existing=live.current;
    if(existing&&!["invalid","done"].includes(existing.phase)){
      node(actions,"small","","Live test active");return;
    }
    const btn=button(actions,"","Validate live",()=>{
      if(host.analyse(proposal.best.cells,proposal.best.elements).misses.length){
        btn.textContent="Board changed. Optimize again.";
        btn.disabled=true;return;
      }
      if(!host.startLive(proposal)){
        btn.textContent="Use current formation first";
        btn.disabled=true;return;
      }
      finish("validate");
      paint();
    });
    btn.title="Compare normal battles before and after the proposed changes";
    if(!matches(proposal.start,host.liveUnits())){
      btn.disabled=true;
      btn.textContent="Live needs active board";
      btn.title="Choose From current, then optimize again";
    }
  }
  return {sync,close,open,offer};
}
