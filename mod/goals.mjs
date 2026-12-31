export const goals=[
 ["Damage","Focus DPS","focus","Maximize the selected character’s DPS."],
 ["Damage","Team DPS","team","Maximize damage across the roster."],
 ["Damage","Balanced","balance","Equal weight for focus and team gains."],
 ["Damage","Pure Hypercarry","focus","Prioritize the carry. Team DPS may drop."],
 ["Damage","Burst DPS","burst","Focus DPS in the first 10 seconds from a cold start."],
 ["Damage","Sustained DPS","focus","Focus DPS over 240 seconds after warm-up."],
 ["Damage","Consistent Damage","steady","Improve the weakest quarter of 10-second windows."],
 ["Stats","Focus Attack","attack","Average attack during combat."],
 ["Stats","Focus Speed","speed","Average attacks per second."],
 ["Stats","Focus Crit Rate","crit","Average critical chance, capped at 100%."],
 ["Stats","Focus Crit Damage","critHit","Average damage per critical strike."],
 ["Stats","Max Single Hit","peak","Average largest direct strike per simulation."],
 ["Support","Buff Uptime","uptime","Time with at least one active allied buff."],
 ["Support","Buff Stacking","stacks","Average active allied effects on the focus."],
 ["Support","Ability Potency","potency","Average trait potency bonus on the focus."],
 ["Support","Mutual Links","pairs","Reward reciprocal pairs and their benefit to each ally."],
 ["Support","Support Network","network","Active two-step support paths to the focus."],
 ["Support","Elemental Resonance","rows","Maximize the number of resonant rows."],
 ["Support","Zero Waste","repair","Repair missed targets with the fewest moves."],
 ["Advanced","Weakest Link","weak","Raise the lowest individual DPS on the team."],
 ["Advanced","Signature Synergy","signature","Extra team DPS compared with signatures disabled."],
 ["Advanced","Dual Carry","dual","Balance the relative gains of two characters."],
 ["Advanced","Custom","custom","Set weights and protection rules for your build."]
];
export const keys=Object.fromEntries(goals.map(([,m,k])=>[m,k]));
export const labels={points:"Link score",pairs:"Mutual pairs",covered:"Linked characters",arrows:"Paired arrows",attack:"Attack",speed:"Attacks / s",crit:"Crit chance",critMult:"Crit multiplier",critHit:"Critical hit",peak:"Peak hit",uptime:"Buff uptime",stacks:"Buff stacks",potency:"Ability potency",rows:"Resonant rows",network:"Support paths",weak:"Lowest DPS",burst:"Opening DPS",steady:"Low-window DPS",signature:"Signature DPS gain",focus:"Focus DPS",team:"Team DPS"};
export const defaultWeights={attack:50,speed:30,crit:30,critMult:30,uptime:20,potency:10,rows:10,focus:50,team:20};
export const requiresProbe=mode=>["attack","speed","crit","critHit","peak","uptime","stacks","potency","network","burst","steady","custom"].includes(keys[mode]);
export function ratio(x,y){
  if(x===y)return 1;
  return 1+(x-y)/Math.max(1,Math.abs(y));
}
export function objective(board,x,y){
  const k=keys[board.mode]||"balance";
  if(k==="pairs")return ratio(x.points+x.covered/(x.roster+1),y.points+y.covered/(y.roster+1));
  if(k==="repair")return 1;
  if(k==="balance")return (ratio(x.focus,y.focus)+ratio(x.team,y.team))/2;
  if(k==="dual"){
    const share=(board.share??70)/100;
    // Multiplied, not added. A second carry who starts near zero can grow a million times,
    // and added up that would hide the first one losing everything.
    const times=k=>Math.max(1,x[k])/Math.max(1,y[k]);
    return times("focus")**share*times("second")**(1-share);
  }
  if(k==="custom"){
    let score=0,total=0;
    for(const [key,w] of Object.entries(board.weights||defaultWeights)){
      if(!(w>0))continue;
      score+=w*(x[key]-y[key])/Math.max(key==="rows"?1:Math.max(1,Math.abs(y[key])),["crit","uptime","potency"].includes(key)?10:1);
      total+=w;
    }
    return total?1+score/total:1;
  }
  return ratio(x[k],y[k]);
}
export function safeguards(board){
  if(board.mode==="Pure Hypercarry")return ["focus"];
  if(board.mode==="Custom")return [...(board.keepFocus!==false?["focus"]:[]),...(board.keepTeam!==false?["team"]:[])];
  if(board.mode==="Dual Carry")return ["team"];
  return ["focus","team"];
}
export function validBuild(board,x,y){
  return (board.mode!=="Custom"||(!board.keepRows||x.rows>=y.rows)&&(!board.capCrit||x.crit>=99.999999));
}
export function metricsFor(board){
  const k=keys[board.mode];
  if(k==="pairs")return ["points","pairs","arrows","covered"];
  if(k==="dual")return ["second"];
  if(k==="custom")return Object.keys(defaultWeights).filter(x=>!["team","focus"].includes(x)&&((board.weights||defaultWeights)[x]>0||x==="crit"&&board.capCrit||x==="rows"&&board.keepRows));
  if(k==="critHit"||k==="crit")return ["crit","critMult","critHit"];
  if(k==="peak")return ["peak","critHit","critMult"];
  return k&&labels[k]&&!["team","focus"].includes(k)?[k]:[];
}
export function turboBias(board,type){
  const k=keys[board.mode];
  const stat=type?.startsWith("crit_mult")?"critMult":type?.startsWith("crit")?"crit":type?.startsWith("speed")?"speed":type?.startsWith("attack")?"attack":type==="trait_potency_add"?"potency":"all";
  if(k==="custom")return .25+((board.weights||defaultWeights)[stat]??25)/25;
  if(["critHit","peak"].includes(k))return ["attack","critMult"].includes(stat)?4:.4;
  if(["attack","speed","crit","potency"].includes(k))return k===stat?6:stat==="all"?2:.25;
  return 1;
}
export function makeProbe(id,seconds,network){
  let map,warm,values;
  const samples=[];
  function reset(){
    values={attack:0,speed:0,crit:0,critMult:0,uptime:0,stacks:0,potency:0,network:0,
      burst:0,critical:0,crits:0,peak:0,windows:Array(Math.floor(seconds/10)).fill(0)};
  }
  reset();
  function allies(u,ms){return (u?.activeBuffs||[]).filter(b=>b.sourceId&&b.sourceId!==u.id&&b.expiresAt>ms)}
  return {
    id,
    attach(units,delay){map=new Map(units.map(u=>[u.id,u]));warm=delay},
    observe(u,ms){
      if(ms<=warm*1000)return;
      const v=values,b=allies(u,ms);
      v.attack+=u.currentAttack;v.speed+=u.currentSpeed/1000;v.crit+=u.currentCritRate;
      v.critMult+=u.currentCritMult;v.potency+=u.traitPotencyBonus||0;
      v.uptime+=b.length?100:0;v.stacks+=b.length;
      if(network)for(const source of new Set(b.map(x=>x.sourceId))){
        v.network+=new Set(allies(map.get(source),ms).map(x=>x.sourceId).filter(x=>x!==id)).size;
      }
    },
    damage(amount,ms){
      if(ms<=10000)values.burst+=amount/10;
      const index=Math.floor((ms/1000-warm-1)/10);
      if(index>=0&&index<values.windows.length)values.windows[index]+=amount/10;
    },
    hit(ms,trace,one,plain,critical,follow){
      if(ms<=warm*1000)return;
      for(const [normal,crit,more,extra,weight] of trace){
        values.peak=Math.max(values.peak,one*weight*Math.max(normal?plain:0,crit?critical:0,more?plain*follow:0,extra?critical*follow:0));
        values.critical+=one*weight*critical*(crit+extra*follow);
        values.crits+=crit+extra;
      }
    },
    finish(){
      const v=values,stats={};
      for(const k of ["attack","speed","crit","critMult","uptime","stacks","potency","network"])stats[k]=v[k]/seconds;
      const low=v.windows.sort((a,b)=>a-b).slice(0,Math.ceil(v.windows.length/4));
      samples.push({...stats,peak:v.peak,burst:v.burst,critHit:v.crits?v.critical/v.crits:0,
        steady:low.reduce((a,b)=>a+b,0)/low.length});
      reset();
    },
    read(n){
      if(samples.length!==n)throw Error("Simulation metrics unavailable");
      return Object.fromEntries(Object.keys(samples[0]).map(k=>[k,samples.reduce((a,x)=>a+x[k],0)/n]));
    }
  };
}
