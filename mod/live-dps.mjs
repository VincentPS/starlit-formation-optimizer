// Session-only validation. No timers drive the counters: only completed combat ticks.
export const WARMUP=15, WINDOW=120;
function sample(){
  return {warm:0,seconds:0,team:0,focus:0};
}
export function matches(plan,units){
  units=units.filter(u=>!u.host);
  if(!plan||units.length!==plan.cells.filter(Boolean).length)return false;
  return units.every(u=>plan.cells[u.position]===u.id &&
    (plan.elements[u.id]??u.element)===u.element);
}
function freezePlan(plan,units){
  const elements=Object.fromEntries(units.map(u=>[u.id,plan.elements[u.id]??u.element]));
  return {cells:plan.cells.slice(),elements};
}
function loadout(units,state){
  return JSON.stringify(units.map(u=>[u.id,u.constellation,u.permanentItemUses,
    state.equipment?.byUnit?.[u.id]?.equipped,u.equipmentCombat]).sort((a,b)=>a[0].localeCompare(b[0])));
}
export function dps(s,key){return s.seconds>0?s[key]/s.seconds:null}
export function createValidation(){
  let run=null, frame=null;
  function stop(reason){
    frame=null;
    if(run){run.phase="invalid";run.note=reason}
  }
  function check(units){
    if(!run||["invalid","done"].includes(run.phase))return;
    if(run.phase==="ready"&&matches(run.next,units)){
      run.phase="after";run.note="";return;
    }
    if(!matches(run.phase==="after"?run.next:run.start,units))
      stop("The active formation or roster changed. Optimize again for a new comparison.");
  }
  return {
    get current(){return run},
    reset(){run=frame=null},
    start({start,best,focus,base,name,mode},units,state){
      if(!best||!matches(start,units)||!units.some(u=>u.id===focus))return false;
      const next=freezePlan(best,units);
      if(matches(next,units))return false;
      const gear=loadout(units,state);
      frame=null;
      run={phase:"before",focus,name,mode,start:freezePlan(start,units),next,
        estimate:{before:{team:base.team,focus:base.focus},after:{team:best.stats.team,focus:best.stats.focus}},
        before:sample(),after:sample(),gear,changed:false,note:""};
      return true;
    },
    check,
    begin(state,units,dt){
      frame=null;
      if(!run||run.phase==="done"||run.phase==="invalid")return;
      check(units);
      if(!["before","after"].includes(run.phase))return;
      if(state.battleMode!=="normal"||state.battleFever>0){
        run.note="Paused until the next normal battle without Fever.";return;
      }
      run.note="";
      if(dt>0&&Number.isFinite(dt))frame={dt,team:0,focus:0};
    },
    hit(amount,id){
      if(!frame||!Number.isFinite(amount)||amount<=0)return;
      frame.team+=amount;
      if(id===run.focus)frame.focus+=amount;
    },
    end(state,units){
      if(!frame)return;
      const tick=frame;frame=null;
      const s=run[run.phase];
      // Never split or prorate individual hits at a sampling boundary.
      if(s.warm<WARMUP){s.warm+=tick.dt;return}
      s.team+=tick.team;s.focus+=tick.focus;s.seconds+=tick.dt;
      if(s.seconds+1e-8<WINDOW)return;
      if(loadout(units,state)!==run.gear)run.changed=true;
      run.phase=run.phase==="before"?"ready":"done";
    },
    fail(){stop("Measurement stopped. Start a new validation.")}
  };
}
export const validation=createValidation();
