import {keys,objective,safeguards,validBuild,requiresProbe,makeProbe,turboBias} from "./goals.mjs";
import {short} from "./numbers.mjs";
// Minimum-cost perfect assignment. Rows are sources, columns are occupied cells.
export function assign(cost) {
  const n = cost.length;
  const zeros = () => new Int32Array(n + 1);
  const u = zeros(), v = zeros(), owner = zeros(), prev = zeros();
  for (let i = 1; i <= n; i++) {
    owner[0] = i;
    const min = zeros().fill(0x3fffffff), used = zeros();
    let j = 0;
    do {
      used[j] = 1;
      const row = owner[j];
      let delta = Infinity, next = 0;
      for (let k = 1; k <= n; k++) {
        if (used[k]) continue;
        const d = cost[row - 1][k - 1] - u[row] - v[k];
        if (d < min[k]) { min[k] = d; prev[k] = j; }
        if (min[k] < delta) { delta = min[k]; next = k; }
      }
      if (!next) throw Error("Invalid assignment");
      for (let k = 0; k <= n; k++) {
        if (used[k]) { u[owner[k]] += delta; v[k] -= delta; }
        else min[k] -= delta;
      }
      j = next;
    } while (owner[j]);
    do {
      const k = prev[j];
      owner[j] = owner[k];
      j = k;
    } while (j);
  }
  return Array.from(owner.slice(1), x => x - 1);
}


// Rotate the roster to obtain the exact reach and waste of each possible placement.
// "reach" adds the places that only a signature jewel reaches.
function geometry(plan, analyse, reach) {
  const {cells,elements}=plan;
  const slots=cells.flatMap((id,i)=>id?[i]:[]);
  const ids=slots.map(i=>cells[i]), n=ids.length;
  if (!n || new Set(ids).size!==n) throw Error("Invalid roster");
  const valid=ids.map(()=>new Uint8Array(n));
  const links=ids.map(()=>ids.map(()=>[]));
  const index=new Map(slots.map((x,j)=>[x,j]));
  const tmp=cells.slice();
  for(let s=0;s<n;s++){
    for(let j=0;j<n;j++)tmp[slots[j]]=ids[(j+s)%n];
    const model=analyse(tmp,elements);
    const bad=new Set(model.misses.map(x=>x.from));
    slots.forEach((x,j)=>valid[(j+s)%n][j]=Number(!bad.has(x)));
    for(const {from,to} of model.links){
      const j=index.get(from);
      links[(j+s)%n][j].push(to);
    }
  }
  if(reach)ids.forEach((id,i)=>{
    for(const [r,c] of reach.get(id)||[])slots.forEach((x,j)=>{
      const column=x%5+c,to=x+r*5+c;
      if(column>=0&&column<5&&index.has(to)&&!links[i][j].includes(to))links[i][j].push(to);
    });
  });
  return {slots,ids,valid,links};
}

const types=["fire","dark","wind","water"];
function fitRow(ids,units,elements,type){
  let own=false;
  const choices={};
  for(const id of ids){
    if(!id)return null;
    const u=units[id], now=elements[id]||u.element, options=u.elementOptions;
    const pick=now===type||now==="light"?now:options.includes(type)?type:options.includes("light")?"light":null;
    if(!pick)return null;
    if(pick===type)own=true;
    if(pick!==now)choices[id]=pick;
  }
  if(!own){
    const id=ids.find(x=>units[x].elementOptions.includes(type));
    if(!id)return null;
    choices[id]=type;
  }
  return choices;
}

function candidates(plan,board,units,focus,damage,focusOnly) {
  const {slots,ids,valid,links}=geometry(plan,board.analyse);
  const a=ids.indexOf(focus),n=ids.length;
  if(a<0)throw Error("Focus missing");
  const result=[], seen=new Set();
  function add(cells,elements){
    const key=JSON.stringify([cells,ids.map(id=>elements[id]||units[id].element)]);
    if(seen.has(key))return;
    seen.add(key);
    const model=board.analyse(cells,elements);
    if(model.misses.length)return;
    const rows=model.outlook.filter(x=>x?.full).length;
    const moved=slots.filter(i=>cells[i]!==plan.cells[i]).length;
    result.push({cells,elements,rows,moved});
  }
  const mainRow=Math.floor(slots[a]/5);
  const rows=Array.from(new Set(slots.map(x=>Math.floor(x/5))));
  const can=ids.map(id=>units[id].elementOptions);
  const power=ids.map(id=>{
    const {type,value}=units[id].trait||{};
    if(["attack_mult","speed_mult","crit_mult"].includes(type))return Math.max(1,Math.round((value-1)*100));
    return type==="trait_potency_add"?1:Math.max(1,Math.round((value||0)/2));
  });
  const maxDps=Math.max(1,...damage.values());
  function solve(center,type,weight){
    const target=slots[center], row=Math.floor(target/5);
    const cost=ids.map((id,i)=>slots.map((pos,j)=>{
      if(!valid[i][j]||(center>=0&&(i===a)!==(j===center)))return 10000000;
      if(type&&Math.floor(pos/5)===row&&!can[i].includes(type)&&!can[i].includes("light"))return 10000000;
      let bonus=0;
      if(weight){
        for(const to of links[i][j]){
          const importance=to===target?1:focusOnly?0:(damage.get(plan.cells[to])||0)/maxDps;
          const recipient=to===target?focus:plan.cells[to];
          const effective=board.linkValue?100*board.linkValue(id,recipient,pos,to):power[i];
          bonus+=Math.min(500,effective)*importance;
        }
      }
      return (i===j?0:12)+Math.min(8,Math.abs(slots[i]-pos))-Math.round(bonus*weight);
    }));
    const perm=assign(cost);
    if(perm.some((i,j)=>cost[i][j]===10000000))return;
    const cells=plan.cells.slice(),elements={...plan.elements};
    perm.forEach((i,j)=>cells[slots[j]]=ids[i]);
    if(type){
      const pick=fitRow(cells.slice(5*row,5*row+5),units,elements,type);
      if(!pick)return;
      Object.assign(elements,pick);
    }
    add(cells,elements);
    const more={...elements};
    for(const r of rows){
      const line=cells.slice(5*r,5*r+5);
      if(line.length<5||line.some(x=>!x))continue;
      if(types.some(t=>line.some(id=>(more[id]||units[id].element)===t)&&line.every(id=>[t,"light"].includes(more[id]||units[id].element))))continue;
      for(const t of types){
        const fit=fitRow(line,units,more,t);
        if(fit){Object.assign(more,fit);break}
      }
    }
    add(cells,more);
  }
  solve(-1,null,0);
  const centers=slots.map((_,j)=>j).filter(j=>valid[a][j]).sort((i,j)=>{
    const rank=k=>k===a?-1:Math.abs(slots[k]%5-2)+Math.abs(Math.floor(slots[k]/5)-mainRow)*0.4;
    return rank(i)-rank(j);
  }).slice(0,n>100?2:4);
  for(const center of centers){
    solve(center,null,2);
    for(const type of types){
      if(can[a].includes(type)||can[a].includes("light"))solve(center,type,2);
    }
  }
  return result;
}

export function score(mode,stats,base){
  const f=stats.focus/Math.max(1,base.focus), t=stats.team/Math.max(1,base.team);
  return mode==="Focus DPS"?f:mode==="Team DPS"?t:(f+t)/2;
}

function safe(stats,base,board){
  return safeguards(board).every(k=>stats[k]>=base[k])&&validBuild(board,stats,base);
}
function movedFrom(cells,original){
  return cells.reduce((n,id,i)=>n+Number(Boolean(id)&&id!==original[i]),0);
}

// A changed cell costs more than every secondary preference combined.
// Each assignment therefore moves the fewest units for the occupied slots.
export function repairs(plan,analyse,focus,linkValue){
  const m=analyse(plan.cells,plan.elements);
  const {slots,ids,valid,links}=geometry(plan,analyse);
  const n=ids.length,origin=plan.cells.indexOf(focus);
  const support=new Set(m.links.filter(l=>l.to===origin).map(l=>l.from));
  const protect=p=>p===origin?500:support.has(p)?250:
    Math.floor(p/5)===Math.floor(origin/5)?160:m.outlook[Math.floor(p/5)]?.full?80:0;
  const stride=1+800*n,invalid=(n+1)*stride;
  const found=new Map();
  for(let variant=0;variant<8;variant++){
    const cost=slots.map((p,i)=>slots.map((q,j)=>{
      if(!valid[i][j])return invalid;
      if(p===q)return 0;
      const distance=Math.min(299,Math.abs(p-q));
      const noise=((i+7)*(j+17)*(variant+43)*71)%100;
      if(linkValue&&variant>=2){
        let gain=0;
        for(const to of links[i][j])gain+=linkValue(ids[i],plan.cells[to],q,to);
        return stride+protect(p)+Math.round(175/(1+gain*10))+noise;
      }
      return stride+(variant===0?distance:protect(p)+(variant===1?distance:noise));
    }));
    const perm=assign(cost);
    if(perm.some((i,j)=>!valid[i][j]))break;
    const cells=plan.cells.slice();
    perm.forEach((i,j)=>cells[slots[j]]=ids[i]);
    const model=analyse(cells,plan.elements);
    if(model.misses.length)continue;
    const disruption=slots.reduce((total,p)=>total+(cells[p]!==plan.cells[p]?protect(p):0),0);
    found.set(perm.join(","),{cells,elements:plan.elements,moved:movedFrom(cells,plan.cells),
      rows:model.outlook.filter(x=>x?.full).length,disruption});
  }
  return [...found.values()];
}

export function parseRuns(value){
  const n=Number(value);
  return /^[0-9]+$/.test(String(value))&&Number.isSafeInteger(n)&&n>0?n:null;
}

// Index the formation once. A source at i can move to j iff valid[i][j].
// From a legal seed, i -> j is feasible exactly when j can reach i via
// legal moves. A reverse BFS gives a shortest return path for every slot.
export async function scanTurbo(plan,board,units,damage,alive){
  const {slots,ids,links,valid}=geometry(plan,board.analyse,board.reach);
  const n=ids.length,f=ids.indexOf(board.focus);
  if(f<0||ids.some((_,i)=>!valid[i][i]))throw Error("Expected a complete zero-waste seed");
  const index=new Map(slots.map((p,i)=>[p,i]));
  const next=new Int32Array(n).fill(-1), queue=[f];
  next[f]=f;
  for(let h=0;h<queue.length;h++){
    const j=queue[h];
    for(let i=0;i<n;i++)if(next[i]<0&&valid[i][j]){next[i]=j;queue.push(i)}
  }
  const weights=[],boost=[],potency=[],native=[],targets=ids.map(()=>[]);
  const total=[...damage.values()].reduce((s,d)=>s+d,0)||1;
  const goal=keys[board.mode];
  const dual=goal==="dual",split=(board.share??70)/100;
  const teamWeight=["team","signature"].includes(goal)?1:goal==="balance" ? .5 : goal==="custom" ? .25 : 0;
  const weak=Math.max(1,Math.min(...ids.map(id=>damage.get(id)||0)));
  const targetWeight=id=>dual?(id===board.focus?split:id===board.secondary?1-split:0):Number(id===board.focus);
  for(let i=0;i<n;i++){
    const id=ids[i], u=units[id], t=u.trait||{};
    const p=board.profile?.(u)||t;
    const value=Number(p.value)||0;
    const amount=["attack_mult","speed_mult","crit_mult"].includes(t.type)?value-1:value/100;
    boost[i]=Math.min(3,Math.max(0,amount))*(p.uptime??.5);
    potency[i]=t.type==="trait_potency_add"?boost[i]:0;
    if(potency[i])boost[i]=goal==="potency"||goal==="custom"?potency[i]:0;
    if(["network","uptime","stacks"].includes(goal))boost[i]=p.uptime??.5;
    boost[i]*=turboBias(board,t.type);
    if(board.linkValue&&p.type)boost[i]=Math.max(.00001,boost[i]);
    if(goal==="signature"&&(u.equipmentCombat?.weaponSignature||u.equipmentCombat?.jewelSignature))boost[i]*=3;
    weights[i]=goal==="weak"?weak/Math.max(1,damage.get(id)||0):teamWeight*(damage.get(id)||0)/total+targetWeight(id)*(1-teamWeight);
    native[i]=plan.elements[id]||u.element;
    for(let j=0;j<n;j++){
      links[i][j]=links[i][j].map(x=>index.get(x)).filter(x=>x!==undefined);
      if(valid[i][j]&&boost[i]>0)for(const to of links[i][j])targets[to].push([i,j]);
    }
  }
  const rows=[];
  for(let p=0;p<plan.cells.length;p+=5)if([0,1,2,3,4].every(x=>index.has(p+x)))rows.push(index.get(p));
  const benefit={fire:.5,water:.26,wind:.2,dark:.65};
  if(goal==="attack")benefit.fire=4;
  if(goal==="crit")benefit.water=4;
  if(goal==="speed")benefit.wind=4;
  if(["critHit","peak"].includes(goal))benefit.dark=3;
  const benefitOf=(i,j,x,receiver)=>{
    if(!board.linkValue)return boost[i];
    const value=board.linkValue(ids[i],ids[receiver],slots[j],slots[x]);
    if(goal!=="signature")return value;
    const eq=units[ids[receiver]].equipmentCombat;
    return value*(eq?.weaponSignature||eq?.jewelSignature?3:1);
  };
  const amps=new Float64Array(n), support=new Float64Array(n);
  function estimate(arr,changes){
    amps.fill(0);support.fill(0);
    for(let j=0;j<n;j++){
      const i=arr[j];
      if(potency[i])for(const x of links[i][j])amps[x]+=potency[i];
    }
    for(let j=0;j<n;j++){
      const i=arr[j];
      for(const x of links[i][j])support[x]+=benefitOf(i,j,x,arr[x])*(1+amps[j]);
    }
    let score=0;
    for(let j=0;j<n;j++){
      const i=arr[j];
      score+=weights[i]*support[j];
      if(support[j])for(const x of links[i][j])score+=.16*weights[arr[x]]*benefitOf(i,j,x,arr[x])*support[j];
    }
    for(const j of rows){
      let type="",sum=0;
      for(let x=j;x<j+5;x++){
        const i=arr[x],el=changes?.[ids[i]]||native[i];
        if(el!=="light"){
          if(type&&type!==el){type="";break}
          type=el;
        }
        sum+=weights[i]*(1+support[x]);
      }
      if(type)score+=goal==="rows"?1000:(benefit[type]||0)*(sum+.0002);
    }
    return score;
  }
  const identity=ids.map((_,i)=>i);
  const swap=(arr,a,b)=>{const x=arr[a];arr[a]=arr[b];arr[b]=x};
  const groups={swap:[],center:[],cluster:[],row:[]};
  const pass=board.pass||0;
  if(goal==="rows"||goal==="custom"||board.keepRows){
    const changes={};
    for(const j of rows){
      const line=ids.slice(j,j+5);
      const fits=types.map(t=>fitRow(line,units,plan.elements,t)).filter(Boolean);
      if(fits.length)Object.assign(changes,fits[pass%fits.length]);
    }
    if(Object.keys(changes).length)groups.row.push({value:Infinity,arr:identity.slice(),changes});
  }
  let swaps=0,positions=0,visited=0;
  function collect(kind,arr,changes=null){
    const value=estimate(arr,changes);
    visited++;
    const pool=groups[kind];
    const varied=value+(pass?Math.random()*.002:0);
    if(pool.length>=48&&pool[47].value>=varied)return;
    pool.push({value:varied,arr:arr.slice(),changes});
    pool.sort((a,b)=>b.value-a.value);
    if(pool.length>48)pool.pop();
  }
  let last=performance.now();
  async function checkpoint(label,i){
    if(performance.now()-last<14)return;
    board.progress(label,i,n);
    await new Promise(done=>setTimeout(done,0));
    if(!alive())throw Error("Cancelled");
    last=performance.now();
  }
  const temp=identity.slice();
  for(let i=0;i<n;i++){
    for(let j=0;j<i;j++){
      if(!valid[i][j]||!valid[j][i])continue;
      swap(temp,i,j);
      collect("swap",temp);
      swaps++;
      swap(temp,i,j);
    }
    await checkpoint("Scanning swaps",i+1);
  }
  for(let center=0;center<n;center++){
    if(!valid[f][center]||next[center]<0)continue;
    const arr=identity.slice();
    arr[center]=f;
    for(let j=center;j!==f;j=next[j])arr[next[j]]=j;
    positions++;
    collect("center",arr);
    // Seed a second, support-heavy configuration for this position.
    const where=new Int32Array(n);
    arr.forEach((v,j)=>where[v]=j);
    const used=new Set([center]);
    const noise=ids.map(()=>pass ? .8+.4*Math.random():1);
    const priority=(i,j)=>benefitOf(i,j,center,f)*noise[i];
    for(let step=0;step<6;step++){
      let gain=0,from=-1,to=-1;
      for(const [i,j] of targets[center]){
        const a=where[i], b=arr[j];
        if(a===j||used.has(a)||used.has(j)||!valid[b][a])continue;
        const delta=priority(i,j)-(links[b][j].includes(center)?priority(b,j):0)
          -(links[i][a].includes(center)?priority(i,a):0)+(links[b][a].includes(center)?priority(b,a):0);
        if(delta>gain){gain=delta;from=a;to=j}
      }
      if(from<0)break;
      swap(arr,from,to);where[arr[from]]=from;where[arr[to]]=to;
      used.add(to);
      collect("cluster",arr);
    }
    const row=index.get(slots[center]-slots[center]%5);
    if(rows.includes(row)){
      const line=arr.slice(row,row+5).map(i=>ids[i]);
      for(const type of types){
        const fit=fitRow(line,units,plan.elements,type);
        if(fit&&Object.keys(fit).length)collect("row",arr,fit);
      }
    }
    await checkpoint("Scanning focus positions",center+1);
  }
  const pool=[],seen=new Set();
  for(const [kind,count] of [["swap",8],["center",4],["cluster",6],["row",3]]){
    let taken=0;
    for(const {arr,changes} of groups[kind]){
      const cells=plan.cells.slice(),elements={...plan.elements,...changes};
      arr.forEach((i,j)=>cells[slots[j]]=ids[i]);
      const key=JSON.stringify(arr.map(i=>[ids[i],elements[ids[i]]||native[i]]));
      if(seen.has(key)||board.tested?.has(key))continue;
      const moved=movedFrom(cells,plan.cells);
      if(!moved&&!changes)continue;
      const model=board.analyse(cells,elements);
      if(model.misses.length)continue;
      seen.add(key);board.tested?.add(key);
      pool.push({cells,elements,moved,rows:model.outlook.filter(x=>x?.full).length});
      if(++taken>=count)break;
    }
  }
  const report={swaps,positions,visited,screened:pool.length};
  board.coverage?.(report);
  return {pool,report};
}

// Static screening uses the game's own reference stats, share conversions and
// overflow rules. Dynamic signature interactions stay in the combat simulator.
export async function receiverValues(snapshot,plan,board,alive){
  if(!snapshot.linkTools)return null;
  const {calculateEquipmentStats:calc,applyEquipmentAbilityBuff:apply,getEquipmentAbilityProfile:profile,
    estimateEquipmentUptime:uptime,equipmentReachSpots:spots}=snapshot.linkTools;
  const positions=new Map();
  plan.cells.forEach((id,pos)=>{if(id)positions.set(id,pos)});
  const units=Object.values(snapshot.state.units).map(u=>({...u,position:positions.get(u.id),
    element:plan.elements[u.id]||u.element,activeBuffs:[],traitPotencyBonus:0}));
  const rows=snapshot.combat.getRowBonuses(units,new Map(units.map(u=>[u.position,u])));
  const power=s=>s.attack*s.speed*(1+s.critRate/100*(s.critMult-1));
  const info=units.map(u=>{
    const base=snapshot.combat.getBaseStats(u);
    const row=rows.get(Math.floor(u.position/5))?.multipliers||{};
    const stats=buffs=>calc(base,u.equipmentCombat||{}, {},row,buffs,u.relicBonuses,u.starMultiplier,u.achievementBonuses,u.pinBonuses);
    const raw=stats([]);
    const p=profile({...u,currentSpeed:raw.speed});
    const rate=uptime(raw.speed,p.procChance,p.duration,p.cooldown).uptime;
    const offsets=new Map();
    for(const [tokens,factor] of [[p.targets,1],[[p.focus],p.focusScale],[[p.extra],p.extraScale],[p.beyond,p.beyondScale]]){
      if(!tokens?.[0]||!(factor>0))continue;
      for(const [r,c] of spots(52,tokens)){
        const key=(r-10)*16+c-2;
        offsets.set(key,Math.max(offsets.get(key)||0,factor));
      }
    }
    for(const [r,c,scale] of board.reach?.get(u.id)||[])offsets.set(r*16+c,Math.max(offsets.get(r*16+c)||0,scale));
    return {u,stats,raw,p,rate,offsets};
  });
  const totalPower=info.reduce((s,x)=>s+power(x.raw),0)||1;
  const matrix=new Map(),index=new Map(info.map((x,i)=>[x.u.id,i]));
  const goal=keys[board.mode],byStat={attack:"attack",speed:"speed",crit:"critRate"};
  let time=performance.now();
  for(const s of info){
    const values=new Float64Array(info.length);
    matrix.set(s.u.id,{values,offsets:s.offsets});
    if(!s.p.type||!s.rate)continue;
    const potency=s.p.type==="trait_potency_add";
    const source={...s.u,equipmentReference:s.raw.reference,activeBuffs:[]};
    const proxy={id:"target",trait:{type:"attack_mult"},activeBuffs:[]};
    if(!apply(proxy,source,{...s.p,signature:null},0,1))continue;
    for(let i=0;i<info.length;i++){
      const to=info[i];
      if(to===s)continue;
      const x=to.raw,y=to.stats(proxy.activeBuffs);
      let gain=Math.max(0,power(y)/Math.max(1e-12,power(x))-1);
      const invalid=potency&&(!to.p.type||to.p.type==="trait_potency_add");
      if(invalid)continue;
      if(potency){
        const improved=profile({...to.u,traitPotencyBonus:y.traitPotencyBonus});
        const neutral=["attack_mult","speed_mult","crit_mult"].includes(to.p.type)?1:0;
        gain=Math.max(0,(improved.value-to.p.value)/Math.max(.001,to.p.value-neutral))*to.rate;
      }
      const key=byStat[goal];
      if(key)gain=.1*gain+Math.max(0,(y[key]-x[key])/Math.max(1,x[key]));
      if(goal==="critHit"||goal==="peak")gain=.1*gain+Math.max(0,y.attack*y.critMult/Math.max(1,x.attack*x.critMult)-1);
      if(goal==="potency"&&potency)gain+=y.traitPotencyBonus/100;
      if(["uptime","stacks","network"].includes(goal))gain+=1;
      if(Number.isFinite(gain)){
        // A huge relative gain on a tiny base must not swamp the entire team.
        const contribution=gain*power(x)/totalPower;
        const benefit=gain/(1+gain)+contribution/(1+contribution);
        values[i]=benefit*s.rate*turboBias(board,s.p.type);
      }
    }
    if(performance.now()-time>20){
      await new Promise(resolve=>setTimeout(resolve,0));if(!alive())throw Error("Cancelled");
      time=performance.now();
    }
  }
  return (from,to,a,b)=>{
    const row=matrix.get(from);
    if(!row)return 0;
    const direction=(Math.floor(b/5)-Math.floor(a/5))*16+b%5-a%5;
    return (row.values[index.get(to)]||0)*(row.offsets.get(direction)??1);
  };
}

function mutualPoints(value,a,b,i,j){
  if(!value)return 100;
  const bonus=value(a,b,i,j)+value(b,a,j,i);
  return 100+Math.round(100*bonus);
}
export function linkStats(links,cells,value){
  const edges=new Set(),people=new Set();
  for(const {from,to} of links)if(from!==to)edges.add(from+":"+to);
  let pairs=0,points=0;
  for(const edge of edges){
    const [a,b]=edge.split(":").map(Number);
    if(a<b&&edges.has(b+":"+a)){pairs++;people.add(a);people.add(b);points+=mutualPoints(value,cells?.[a],cells?.[b],a,b)}
  }
  return {pairs,covered:people.size,arrows:pairs*2,points};
}

// Evaluate the reciprocal edges incident to the two changed cells only.
// Each extra pair outweighs any change in the number of participants.
export async function connectPairs(plan,board,alive){
  const {slots,ids,valid,links}=geometry(plan,board.analyse);
  const n=ids.length,index=new Map(slots.map((x,i)=>[x,i]));
  for(const row of links)for(let i=0;i<n;i++)row[i]=[...new Set(row[i].map(p=>index.get(p)).filter(j=>j!==undefined&&j!==i))];
  const pool=new Map(),initial=board.analyse(plan.cells,plan.elements);
  const focus=plan.cells.indexOf(board.focus);
  const keep=new Set([focus,...initial.links.filter(x=>x.to===focus).map(x=>x.from)]);
  let seed=8123+Math.imul(board.pass||0,3529),swaps=0,last=performance.now();
  const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  for(const protect of [true,false]){
    const arr=ids.map((_,i)=>i),order=arr.filter(i=>!protect||!keep.has(slots[i]));
    const degree=new Int32Array(n);
    let value=0;
    function edge(i,j,sign){
      degree[i]+=sign;degree[j]+=sign;
      value+=sign*(mutualPoints(board.linkValue,ids[arr[i]],ids[arr[j]],slots[i],slots[j])*(n+1)+Number(degree[i]===(sign>0?1:0))+Number(degree[j]===(sign>0?1:0)));
    }
    for(let i=0;i<n;i++)for(const j of links[i][i])if(i<j&&links[j][j].includes(i))edge(i,j,1);
    function touch(i,ignore,sign){
      for(const j of links[arr[i]][i])if(j!==ignore&&links[arr[j]][j].includes(i))edge(i,j,sign);
    }
    function flip(i,j){
      touch(i,-1,-1);touch(j,i,-1);
      const old=arr[i];arr[i]=arr[j];arr[j]=old;
      touch(i,-1,1);touch(j,i,1);
    }
    const rounds=board.turbo?3:6;
    for(let step=0;step<rounds;step++){
      const prior=value;
      for(let k=order.length-1;k>0;k--){
        const other=Math.floor(random()*(k+1));
        [order[k],order[other]]=[order[other],order[k]];
      }
      for(const i of order){
        let best=value,partner=-1;
        for(const j of order){
          if(i===j||!valid[arr[i]][j]||!valid[arr[j]][i])continue;
          swaps++;flip(i,j);
          if(value>best){best=value;partner=j}
          flip(i,j);
        }
        if(partner>=0)flip(i,partner);
        if(performance.now()-last>14){
          board.progress("Connecting pairs",step+1+(protect?0:rounds),rounds*2);
          await new Promise(resolve=>setTimeout(resolve,0));
          if(!alive())throw Error("Cancelled");
          last=performance.now();
        }
      }
      if(prior===value)break;
      const cells=plan.cells.slice();
      slots.forEach((s,i)=>cells[s]=ids[arr[i]]);
      const model=board.analyse(cells,plan.elements);
      if(model.misses.length)continue;
      const exact=linkStats(model.links,cells,board.linkValue);
      if(exact.points*(n+1)+exact.covered!==value)throw Error("Link score mismatch");
      pool.set(cells.join(","),{cells,elements:plan.elements,moved:movedFrom(cells,plan.cells),
        rows:model.outlook.filter(x=>x?.full).length,...exact});
    }
  }
  const found=[...pool.values()].sort((a,b)=>b.points-a.points||b.pairs-a.pairs||b.covered-a.covered||b.rows-a.rows);
  board.coverage?.({swaps,pairs:found[0]?.pairs??linkStats(initial.links).pairs,screened:found.length});
  return found;
}

async function pairPass(board,plan,alive,units,measure,base){
  const pool=await connectPairs(plan,board,alive);
  for(const [i,t] of pool.entries()){
    board.progress("Checking pair formation DPS",i+1,pool.length);
    t.stats=await measure(t,120,5);
    t.value=objective(board,t.stats,base);
  }
  return pool;
}

// Deep Optimize goes on by itself until it stops improving, so one search is enough to start with.
// Mutual Links has no rounds, and without Turbo every search tries something else.
export const searchesFor=(mode,turbo)=>mode==="Zero Waste"?1:mode==="Mutual Links"?6:turbo?1:3;

// Goes through a list, several at a time when the battles can run next to each other.
async function each(board,list,fn){
  const size=board.pool?.size||1;let next=0;
  await Promise.all(Array.from({length:Math.min(size,list.length)},async()=>{while(next<list.length){const i=next++;if(await fn(list[i],i)===false)next=list.length}}));
}

async function turboPass(board,plan,alive,units,measure,base){
  board.progress("DPS…");
  const screening=await measure(plan,40,1),short3=await measure(plan,20,3);
  const dual=board.mode==="Dual Carry"&&board.secondary;
  const {pool,report}=await scanTurbo(plan,dual?{...board,coverage:null}:board,units,screening.byId,alive);
  if(board.mode==="Dual Carry"&&board.secondary){
    const second=await scanTurbo(plan,{...board,coverage:null,focus:board.secondary,secondary:board.focus,share:100-(board.share??70)},units,screening.byId,alive);
    pool.push(...second.pool);
    board.coverage?.({...report,positions:report.positions+" + "+second.report.positions,screened:pool.length});
  }
  await each(board,pool,async(t,i)=>{
    board.progress("Short simulations",i+1,pool.length);
    t.value=objective(board,await measure(t,20,3),short3);
  });
  const top=pool.sort((a,b)=>b.value-a.value||a.moved-b.moved).slice(0,5);
  await each(board,top,async(t,i)=>{
    board.progress("Verifying finalists",i+1,top.length);
    t.stats=await measure(t,120,5);
    t.value=objective(board,t.stats,base);
  });
  return top.sort((a,b)=>b.value-a.value||a.moved-b.moved);
}

// Ability strength does nothing for someone whose own ability gives ability strength, or who has none.
// The game does not count such a buff as wasted, so these are counted here.
const strength=u=>u?.trait?.type==="trait_potency_add";
const unmoved=u=>!u?.trait?.type||strength(u);
export function unusedBoosts(cells,links,units){
  return links.filter(l=>strength(units[cells[l.from]])&&unmoved(units[cells[l.to]])).length;
}

// Swaps characters to put those buffs to use. Never wastes a target, breaks a full row
// or touches the carries and everyone who feeds them.
export function tidyBoosts(plan,board,units,keep){
  const {slots,ids,valid,links}=geometry(plan,board.analyse),n=ids.length;
  if(ids.some((_,i)=>!valid[i][i]))return null;
  const at=new Map(slots.map((p,j)=>[p,j])),arr=ids.map((_,i)=>i);
  const reach=links.map(row=>row.map(cells=>cells.map(p=>at.get(p)).filter(x=>x!==undefined))),to=(i,j)=>reach[i][j];
  const strong=ids.map(id=>strength(units[id])),idle=ids.map(id=>unmoved(units[id]));
  const count=()=>{let sum=0;for(let j=0;j<n;j++)if(strong[arr[j]])for(const x of to(arr[j],j))if(idle[arr[x]])sum++;return sum};
  const fixed=new Set(ids.flatMap((id,i)=>keep.includes(id)?[i]:[]));
  for(let hop=0;hop<2;hop++){
    const now=new Set(fixed);
    for(let j=0;j<n;j++)if(to(j,j).some(x=>now.has(x)))fixed.add(j);
  }
  const elementOf=i=>plan.elements[ids[i]]||units[ids[i]].element;
  const full=j=>{
    const row=slots[j]-slots[j]%5,line=[0,1,2,3,4].map(x=>at.get(row+x));
    if(line.some(x=>x===undefined))return false;
    return new Set(line.map(x=>elementOf(arr[x])).filter(e=>e!=="light")).size===1;
  };
  const swap=(a,b)=>{const x=arr[a];arr[a]=arr[b];arr[b]=x};
  const before=count();let now=before;
  for(let round=0;now&&round<60;round++){
    let best=null;
    for(let a=0;a<n;a++){
      if(!strong[arr[a]]||fixed.has(arr[a]))continue;
      for(let b=0;b<n;b++){
        if(a===b||fixed.has(arr[b])||!valid[arr[a]][b]||!valid[arr[b]][a])continue;
        const rows=Number(full(a))+Number(full(b));
        swap(a,b);
        const left=count();
        if(left<(best?.left??now)&&Number(full(a))+Number(full(b))>=rows)best={a,b,left};
        swap(a,b);
      }
    }
    if(!best)break;
    swap(best.a,best.b);now=best.left;
  }
  if(now===before)return null;
  const cells=plan.cells.slice();
  arr.forEach((i,j)=>cells[slots[j]]=ids[i]);
  const model=board.analyse(cells,plan.elements);
  return model.misses.length?null:{cells,elements:plan.elements,rows:model.outlook.filter(x=>x?.full).length,unused:now};
}

// The final round looks at the places that feed the carries, directly or through one other
// character, and picks who could do better there. Only swaps without wasted targets count.
export function finalSwaps(plan,board,units,dps,keep,{limit=600,perPlace=16}={}){
  const {slots,ids,valid,links}=geometry(plan,board.analyse,board.reach),n=ids.length;
  const at=new Map(slots.map((p,j)=>[p,j])),all=ids.map((_,i)=>i);
  const strongest=all.slice().sort((a,b)=>(dps?.get(ids[b])||0)-(dps?.get(ids[a])||0)).slice(0,2);
  const weight=new Map([...all.filter(i=>keep.includes(ids[i])),...strongest].map(i=>[i,1]));
  const fixed=new Set(weight.keys()),places=[];
  let ring=new Set(fixed);
  for(const w of [.5,.25]){
    const next=all.filter(j=>!weight.has(j)&&links[j][j].some(p=>ring.has(at.get(p))));
    for(const j of next)weight.set(j,w);
    places.push(...next);
    // Also the places right next to the carries where nobody helps them yet.
    if(w===.5)places.push(...all.filter(j=>!weight.has(j)&&[...fixed].some(f=>Math.abs(Math.floor(slots[j]/5)-Math.floor(slots[f]/5))<2&&Math.abs(slots[j]%5-slots[f]%5)<2)));
    ring=new Set(next);
  }
  // How much character i would bring from place j to those who matter.
  const worth=(i,j)=>links[i][j].reduce((sum,p)=>{
    const r=at.get(p);
    return r===undefined||r===i||!weight.has(r)?sum:sum+weight.get(r)*board.linkValue(ids[i],ids[r],slots[j],p);
  },0);
  const lists=places.map(j=>{
    const options=all.filter(i=>i!==j&&!fixed.has(i)&&valid[i][j]&&valid[j][i])
      .map(i=>({a:ids[i],b:ids[j],type:units[ids[i]].trait?.type,gain:worth(i,j)+worth(j,i)-worth(j,j)-worth(i,i)}))
      .sort((x,y)=>y.gain-x.gain);
    const seen=new Set(options.slice(0,perPlace).map(x=>x.type));
    // One of every other kind, because the estimate cannot see everything.
    return [...options.slice(0,perPlace),...options.slice(perPlace).filter(x=>!seen.has(x.type)&&seen.add(x.type))];
  });
  const swaps=[],known=new Set();
  for(let k=0;swaps.length<limit&&lists.some(l=>k<l.length);k++)for(const list of lists){
    const x=list[k];if(!x||swaps.length>=limit)continue;
    const key=[x.a,x.b].sort().join(" ");
    if(!known.has(key)){known.add(key);swaps.push([x.a,x.b])}
  }
  return swaps;
}

function swapPair(board,plan,[a,b]){
  const cells=plan.cells.slice(),i=cells.indexOf(a),j=cells.indexOf(b);
  cells[i]=b;cells[j]=a;
  const model=board.analyse(cells,plan.elements);
  return model.misses.length?null:{cells,elements:plan.elements,rows:model.outlook.filter(x=>x?.full).length};
}

// Swaps never use an empty place. So fill the gaps first, with whoever stands furthest away.
export function fillGaps(plan,board,keep=[]){
  let cells=plan.cells.slice();
  const last=()=>cells.findLastIndex(Boolean);
  for(let gap=0;gap<cells.length;gap++){
    if(cells[gap]||gap>last())continue;
    const misses=board.analyse(cells,plan.elements).misses.length;
    for(let from=last(),tries=0;from>gap&&tries<60;from--){
      if(!cells[from]||keep.includes(cells[from]))continue;
      tries++;
      const next=cells.slice();next[gap]=cells[from];next[from]=null;
      if(board.analyse(next,plan.elements).misses.length>misses)continue;
      cells=next;break;
    }
  }
  if(cells.every((id,i)=>id===plan.cells[i]))return null;
  const model=board.analyse(cells,plan.elements);
  return model.misses.length?null:{cells,elements:plan.elements,rows:model.outlook.filter(x=>x?.full).length};
}

// Moves the carry sideways together with everyone around her. On her own she would leave her buffers behind,
// so a normal search never gets her out of a corner. Whoever drops off one side comes back on the other.
// "reach" is how many rows above and below come along. Gives every way to do it without wasted targets.
export function shiftGroup(plan,board,carry,by,reach=Infinity){
  const row=Math.floor(plan.cells.indexOf(carry)/5),cells=plan.cells.slice();
  for(let r=Math.max(0,row-reach);r<=row+reach&&r*5+4<cells.length;r++){
    const line=plan.cells.slice(r*5,r*5+5);
    line.forEach((id,c)=>cells[r*5+(c+by+5)%5]=id);
  }
  if(cells.every((id,i)=>id===plan.cells[i]))return [];
  const moved={cells,elements:plan.elements},model=board.analyse(cells,plan.elements);
  if(model.misses.length)return repairs(moved,board.analyse,carry,board.linkValue);
  return [{...moved,rows:model.outlook.filter(x=>x?.full).length}];
}

// The formation in use, which can be another one than the draft on the board.
export function formationInUse(units,plan){
  const list=Object.values(units),cells=plan.cells.map(()=>null);
  for(const u of list){
    if(!Number.isInteger(u.position)||u.position<0||cells[u.position])return null;
    cells[u.position]=u.id;
  }
  const elements=Object.fromEntries(list.map(u=>[u.id,u.element]));
  const same=cells.length===plan.cells.length&&cells.every((id,i)=>(id||null)===(plan.cells[i]||null))&&list.every(u=>(plan.elements[u.id]??u.element)===u.element);
  return same?null:{cells:Array.from(cells,id=>id||null),elements};
}

// Tries those swaps in the simulator and keeps the ones that really help, one after another.
async function finalRound(from,board,units,measure,baseline,keep,{budget=45000,limit=200,rough=false}={}){
  if(!board.linkValue)return null;
  board.progress("Final round");
  // Luck decides a single battle, however long it is. A few tell much more,
  // and 40 seconds is enough for buffs that build up.
  const quick=await measure(from,40,1),short3=rough?quick:await measure(from,40,3),started=performance.now(),found=[];
  const swapped=(plan,pair)=>swapPair(board,plan,pair);
  const swaps=finalSwaps(from,board,units,quick.byId,keep,{limit});
  await each(board,swaps,async(pair,i)=>{
    if(performance.now()-started>budget)return false;
    board.progress("Final round · trying swaps",i+1,swaps.length);
    const t=swapped(from,pair);
    if(t)found.push({pair,t,value:objective(board,rough?await measure(t,40,1):await measure(t,40,3),short3)});
  });
  found.sort((x,y)=>y.value-x.value);
  // Far below the top the gains are large, so short battles and more swaps at once are fine.
  const top=found.filter(x=>x.value>1).slice(0,rough?16:8),check=t=>rough?measure(t,40,3):measure(t,120,5);
  if(rough)baseline=await check(from);
  // Measured next to each other first. The loop below then mostly finds them ready.
  if(board.pool)await each(board,top,x=>check(x.t).then(()=>{}));
  const moved=new Set();
  let best=null,stats=rough?baseline:from.stats||baseline,value=objective(board,stats,baseline);
  for(const [i,{pair}] of top.entries()){
    board.progress("Final round · checking swaps",i+1,top.length);
    if(pair.some(id=>moved.has(id)))continue;
    const t=swapped(best||from,pair);
    if(!t)continue;
    t.stats=await check(t);t.value=objective(board,t.stats,baseline);
    if(t.value<=value||!safe(t.stats,stats,board)||!safe(t.stats,baseline,board))continue;
    best=t;stats=t.stats;value=t.value;pair.forEach(id=>moved.add(id));
  }
  return best;
}

// Puts the carry in the middle and picks, place by place, whoever makes her strongest in a simulated
// battle. Only this small group fights, so every try takes a few milliseconds.
async function buildAround(board,snapshot,plan,carry,alive,budget=60000){
  const {slots,ids,valid,links}=geometry(plan,board.analyse,board.reach),at=new Map(slots.map((p,j)=>[p,j])),started=performance.now();
  const me=ids.indexOf(carry),middle=Math.floor(slots.length/10)*5+2;
  const home=slots.filter(p=>valid[me][at.get(p)]).sort((a,b)=>Math.abs(a-middle)-Math.abs(b-middle))[0];
  if(home===undefined)return new Map();
  const group=new Map([[home,carry]]),control={sliceMs:12,cancelled:()=>!alive()};
  async function strength(cells){
    const positions=new Map([...cells].map(([p,id])=>[id,p]));
    const units=Object.fromEntries([...positions].map(([id,position])=>[id,{...snapshot.state.units[id],position,element:plan.elements[id]}]));
    const small=[];if(board.pool)for(const [p,id] of cells)small[p]=id;
    const dps=board.pool?await board.pool.run({cells:Array.from(small,id=>id||null),elements:plan.elements},40,3,true):
      await snapshot.estimateDpsByUnit({...snapshot.state,units},40,{positions,samples:1},snapshot.combat,control);
    if(!dps||!alive())throw Error("Cancelled");
    return dps.get(carry)||0;
  }
  // Places from which someone can reach one of these.
  const feeding=targets=>slots.filter((p,j)=>p!==home&&ids.some((_,i)=>i!==me&&valid[i][j]&&links[i][j].some(x=>targets.has(x))));
  const near=feeding(new Set([home])).sort((a,b)=>Math.abs(a-home)-Math.abs(b-home));
  const far=feeding(new Set(near)).filter(p=>!near.includes(p)).sort((a,b)=>Math.abs(a-home)-Math.abs(b-home));
  let best=await strength(group),tried=0;
  for(let sweep=0;sweep<4;sweep++){
    const before=best;
    for(const p of [...near,...far]){
      const j=at.get(p),used=new Set(group.values());
      let pick=null;
      await each(board,ids,async(id,i)=>{
        if(used.has(id)||!valid[i][j]||!links[i][j].some(x=>x!==p&&group.has(x)))return;
        if(performance.now()-started>budget)return false;
        if(++tried%25===0)board.progress("Building around "+board.name(carry)+" · "+group.size+" placed");
        const value=await strength(new Map(group).set(p,id));
        if(value>best*1.0005){best=value;pick=id}
      });
      if(pick)group.set(p,pick);
    }
    // The same people, but in each other's places.
    for(const [a,x] of group)for(const [b,y] of group){
      if(a>=b||x===carry||y===carry||group.get(a)!==x||group.get(b)!==y)continue;
      const i=ids.indexOf(x),k=ids.indexOf(y);
      if(!valid[i][at.get(b)]||!valid[k][at.get(a)])continue;
      const value=await strength(new Map(group).set(a,y).set(b,x));
      if(value>best*1.0005){best=value;group.set(a,y).set(b,x);break}
    }
    if(best<before*1.01||performance.now()-started>budget)break;
  }
  return group;
}

// An empty board, filled around the carry and then by the game's own Auto. Nothing of the
// current formation counts: everyone is measured alone, far from the others, with her own first element.
export async function freshPlan(board,plan,alive){
  const snapshot=board.snapshot(),ids=plan.cells.filter(Boolean).sort(),elements={},positions=new Map(ids.map((id,i)=>[id,i*20+2]));
  const units=Object.fromEntries(ids.map((id,i)=>{
    const u=snapshot.state.units[id];elements[id]=u.elementOptions?.[0]||u.element;
    return [id,{...u,position:i*20+2,element:elements[id]}];
  }));
  const dps=await snapshot.estimateDpsByUnit({...snapshot.state,units},40,{positions,samples:1},snapshot.combat,{sliceMs:12,cancelled:()=>!alive()});
  if(!dps||!alive())throw Error("Cancelled");
  const waiting=[...ids].sort((a,b)=>(dps.get(b)||0)-(dps.get(a)||0));
  const auto=placed=>{
    const seated=new Set(placed.values());
    return Array.from(board.arrange(plan.cells.map((_,p)=>placed.get(p)||null),elements,waiting.filter(id=>!seated.has(id))),id=>id||null);
  };
  let cells=auto(new Map());
  if(snapshot.linkTools)cells=auto(await buildAround(board,snapshot,{cells,elements},board.focus||waiting[0],alive));
  if(cells.filter(Boolean).length!==ids.length||new Set([...cells.filter(Boolean),...ids]).size!==ids.length)throw Error("Auto left someone out");
  return {cells,elements};
}

export async function search(board,plan,alive){
  const snapshot=board.startPool?board.snapshot():null;
  const pool=snapshot?await board.startPool(snapshot,plan).catch(()=>null):null;
  // Cancel stops the battles right away.
  const watch=pool&&setInterval(()=>{if(!alive())pool.close()},200);
  const signatureReach=board.loadReach?await board.loadReach().then(x=>x.signatureReach,()=>null):null;
  try{return await searchAll({...board,signatureReach,pool,...snapshot?{snapshot:()=>snapshot}:{}},plan,alive)}
  finally{if(pool){clearInterval(watch);pool.close()}}
}

async function searchAll(board,plan,alive){
  if(!board.fresh)return searchPlan(board,plan,alive);
  board.progress("Fresh start");
  const blank=await freshPlan(board,plan,alive);
  const found=await searchPlan({...board,progress:(text,i,n)=>board.progress("Fresh start · "+text,i,n),verifying:null},blank,alive);
  const seed=found.best||found.candidate||blank;
  // Only what beats the current formation counts, with the same checks as always.
  return searchPlan({...board,focus:board.focus||found.focus,secondary:board.secondary||found.secondary,seed},plan,alive);
}

async function searchPlan(board,plan,alive){
  const runs=parseRuns(board.runs??1);
  if(!runs)throw new RangeError("Enter a positive whole number of runs.");
  const snapshot=board.snapshot();
  const model=board.analyse(plan.cells,plan.elements);
  const before=model.misses.length;
  const start={cells:plan.cells,elements:plan.elements,rows:model.outlook.filter(x=>x?.full).length,moved:0};
  const source=Object.values(snapshot.state.units);
  // Characters sharing someone else's place deal damage but have no place of their own.
  const lodgers=snapshot.state.lodgers||{};
  if(source.length!==plan.cells.filter(Boolean).length)throw Error("Roster changed");
  let focus=board.focus;
  if(board.mode==="Dual Carry"&&board.secondary&&(!snapshot.state.units[board.secondary]||focus===board.secondary))throw Error("Choose two different carries");
  board.progress("Evaluating buffs per recipient");
  if(board.signatureReach&&!board.reach){
    const reach=new Map();
    for(const u of source)try{
      const places=[...board.signatureReach(u)].map(([key,scale])=>[...key.split(",").map(Number),scale]);
      if(places.length)reach.set(u.id,places);
    }catch{}
    board={...board,reach};
  }
  board={...board,linkValue:board.linkValue||await receiverValues(snapshot,start,board,alive)};
  const measurements=new Map();
  const measured=requiresProbe(board.mode);
  const noSign=board.mode==="Signature Synergy"?structuredClone(snapshot.state.equipment):null;
  if(noSign)for(const owner of Object.values(noSign.byUnit))for(const item of owner.items||[])delete item.signature;
  const control={sliceMs:12,cancelled:()=>!alive()};
  async function measure(candidate,seconds,samples){
    if(!alive())throw Error("Cancelled");
    if(board.mode==="Sustained DPS"&&samples>1)seconds=240;
    const cacheKey=samples>1?JSON.stringify([seconds,samples,candidate.cells,candidate.elements]):null;
    if(cacheKey&&measurements.has(cacheKey))return measurements.get(cacheKey);
    const positions=new Map();
    candidate.cells.forEach((id,i)=>{if(id)positions.set(id,i)});
    const units={...Object.fromEntries(source.map(u=>[u.id,{...u,position:positions.get(u.id),
      element:candidate.elements[u.id]||u.element}])),...lodgers};
    const simulate=(helpers,count,gear)=>snapshot.estimateDpsByUnit({...snapshot.state,units,equipment:gear},seconds,{positions,samples:count},helpers,control);
    function pickFocus(dps){
      const entry=[...dps].filter(([id])=>!lodgers[id]&&(board.mode!=="Dual Carry"||id!==board.secondary)).sort((a,b)=>b[1]-a[1])[0];
      return entry?.[0]||source.find(u=>u.id!==board.secondary)?.id;
    }
    if(!focus&&measured){
      const first=await simulate(snapshot.combat,1,snapshot.state.equipment);
      if(!first||!alive())throw Error("Cancelled");
      focus=pickFocus(first);
    }
    const probe=measured?makeProbe(focus,seconds,board.mode==="Support Network"):null;
    const byId=board.pool&&!probe?await board.pool.run(candidate,seconds,samples):
      await simulate(probe?{...snapshot.combat,saProbe:probe}:snapshot.combat,samples,snapshot.state.equipment);
    if(!byId||!alive())throw Error("Cancelled");
    if(!focus)focus=pickFocus(byId);
    const team=[...byId.values()].reduce((s,x)=>s+x,0);
    if(!Number.isFinite(team)||!focus||team<=0)throw Error("No simulated damage");
    const result={focus:byId.get(focus)||0,team,second:byId.get(board.secondary)||0,rows:candidate.rows??0,
      weak:Math.min(...source.map(u=>byId.get(u.id)||0)),...probe?.read(samples)};
    if(board.mode==="Mutual Links")Object.assign(result,linkStats(board.analyse(candidate.cells,candidate.elements).links,candidate.cells,board.linkValue),{roster:source.length});
    if(noSign){
      const reference=await simulate(snapshot.combat,samples,noSign);
      if(!reference||!alive())throw Error("Cancelled");
      result.signature=team-[...reference.values()].reduce((a,b)=>a+b,0);
    }
    if(Object.values(result).some(v=>!Number.isFinite(v)))throw Error("Invalid simulation metric");
    if(cacheKey){
      if(measurements.size>=1024)measurements.delete(measurements.keys().next().value);
      measurements.set(cacheKey,result);
    }
    else result.byId=byId;
    return result;
  }
  if(board.mode==="Dual Carry"&&!board.secondary){
    // Auto: whoever does the most DPS after the first carry.
    const quick=await measure(start,40,1);
    const next=[...quick.byId].filter(([id])=>id!==focus&&!lodgers[id]).sort((a,b)=>b[1]-a[1])[0];
    if(!next)throw Error("Choose two different carries");
    board={...board,secondary:next[0]};
  }
  board.progress("Measuring current formation");
  const baseline=await measure(start,120,5);
  const unused=t=>t.unused??=unusedBoosts(t.cells,board.analyse(t.cells,t.elements).links,snapshot.state.units);
  const rank=(a,b)=>b.value-a.value||unused(a)-unused(b)||a.moved-b.moved||b.rows-a.rows;
  const repairOnly=board.mode==="Zero Waste";
  const attempts=before&&!board.seed?repairs(start,board.analyse,focus,board.linkValue):[];
  if(before&&!attempts.length&&!board.seed)return {before,focus,secondary:board.secondary,start,best:null};
  for(const [i,t] of attempts.entries()){
    board.progress("Repairing wasted targets",i+1,attempts.length);
    t.stats=await measure(t,120,5);
    t.value=objective(board,t.stats,baseline);
  }
  attempts.sort((a,b)=>b.value-a.value||b.stats.team-a.stats.team||a.disruption-b.disruption||b.rows-a.rows);
  const repair=attempts.find(t=>safe(t.stats,baseline,board));
  let winner=repair||null;
  const changed=t=>t.moved>0||source.some(u=>(t.elements[u.id]??u.element)!==(start.elements[u.id]??u.element));
  let alternative=attempts[0]||null;
  const provisional=()=>!winner||alternative&&alternative.value>winner.value?alternative:winner;
  const options=[],tested=new Set();
  const filled=!before&&!repairOnly&&!board.seed?fillGaps(start,board,[focus,board.secondary].filter(Boolean)):null;
  if(filled){
    filled.moved=movedFrom(filled.cells,plan.cells);
    filled.stats=await measure(filled,120,5);filled.value=objective(board,filled.stats,baseline);
    if(safe(filled.stats,baseline,board)){winner=filled;options.push(filled)}
  }
  async function searchFrom(pass,label,linkValue){
    if(!alive())throw Error("Cancelled");
    // The automatic recommendation still respects both DPS checks.
    const seed=board.mode==="Mutual Links"&&pass%2&&alternative?alternative:
      winner||(attempts.length?attempts[pass%attempts.length]:start);
    const floor=winner?.stats||baseline;
    if(tested.size>4096)tested.clear();
    const found=await (board.mode==="Mutual Links"?pairPass:board.turbo?turboPass:deepPass)({...board,linkValue,pass,focus,tested,profile:snapshot.profile,
      progress:(text,i,n)=>board.progress(label+" · "+text,i,n)
    },seed,alive,snapshot.state.units,measure,baseline);
    for(const t of found){
      if((!alternative||rank(t,alternative)<0)&&changed(t)){
        alternative={...t,moved:movedFrom(t.cells,plan.cells)};
      }
      if(!safe(t.stats,floor,board)||!safe(t.stats,baseline,board))continue;
      if(board.analyse(t.cells,t.elements).misses.length)continue;
      const candidate={...t,moved:movedFrom(t.cells,plan.cells)};
      options.push(candidate);
      if((before||candidate.value>1)&&(!winner||safe(candidate.stats,winner.stats,board)&&rank(candidate,winner)<0))winner=candidate;
    }
    options.sort(rank);
    options.length=Math.min(5,options.length);
  }
  if(board.seed){
    const t={cells:board.seed.cells,elements:board.seed.elements,moved:movedFrom(board.seed.cells,plan.cells),
      rows:board.analyse(board.seed.cells,board.seed.elements).outlook.filter(x=>x?.full).length};
    t.stats=await measure(t,120,5);t.value=objective(board,t.stats,baseline);
    alternative=t;options.push(t);
    if(safe(t.stats,baseline,board)&&(before||t.value>1)&&!board.analyse(t.cells,t.elements).misses.length)winner=t;
  }
  for(let pass=0;!repairOnly&&!board.seed&&pass<runs;pass++){
    await searchFrom(pass,"Run "+(pass+1)+"/"+runs,board.linkValue);
    board.passDone?.(pass+1,provisional());
    if(board.stopAfterRun?.()||board.rosterOk?.()===false)break;
  }

  const carries=[focus,board.secondary].filter(Boolean);
  if(!repairOnly&&!board.seed&&board.mode!=="Mutual Links"&&(winner||!before)){
    // Every better formation opens up new possibilities. So search again from there, the same as
    // starting over with it, until a whole round brings almost nothing.
    const started=performance.now();
    for(let round=1;round<=12;round++){
      const was=round>1?winner.value:1,label=round>1?"Round "+round+" · ":"";
      let linkValue=board.linkValue;
      if(round>1){
        if(snapshot.linkTools)linkValue=await receiverValues(snapshot,winner,board,alive);
        tested.clear();
        await searchFrom(0,"Round "+round,linkValue);
      }
      const polished=await finalRound(winner||start,{...board,linkValue,progress:(text,i,n)=>board.progress(label+text,i,n)},snapshot.state.units,measure,baseline,carries);
      if(polished){
        polished.moved=movedFrom(polished.cells,plan.cells);
        options.push(polished);winner=polished;
      }
      if(winner)board.roundDone?.(winner);
      if(!winner||winner.value<was*1.02||performance.now()-started>150000||board.stopAfterRun?.()||board.rosterOk?.()===false)break;
    }
  }

  // Stuck right away? Then take the carry to another column with her whole group and climb on from there.
  // At first that is much weaker, because everyone around has to be found again. So every column gets
  // rough and quick rounds first, and only the best two are worked out in full.
  if(board.pool&&board.turbo&&!before&&!repairOnly&&!board.seed&&board.mode!=="Mutual Links"&&(winner?.value??1)<1.02){
    const started=performance.now(),stop=()=>performance.now()-started>200000||board.stopAfterRun?.()||board.rosterOk?.()===false;
    const from=winner||start,column=from.cells.indexOf(focus)%5;
    board.progress("Moving the whole group");
    const ways=[2,1,3,0,4].filter(x=>x!==column).flatMap(x=>[Infinity,2,4].flatMap(reach=>shiftGroup(from,board,focus,x-column,reach)));
    await each(board,ways,async(t,i)=>{
      board.progress("Moving the whole group",i+1,ways.length);
      t.value=objective(board,await measure(t,40,3),baseline);
    });
    // Whatever starts far behind the best one never catches up.
    ways.sort((a,b)=>b.value-a.value);
    let list=ways.filter((t,i)=>t.value>ways[0].value*.15&&!ways.slice(0,i).some(x=>x.cells.every((id,k)=>id===t.cells[k]))).slice(0,5);
    for(const t of list)t.stats=await measure(t,120,5);
    async function climb(t,rounds,rough){
      for(let round=0;round<rounds&&!stop();round++){
        const label="Moving the whole group · "+(list.indexOf(t)+1)+" / "+list.length+" · ";
        const up=await finalRound(t,{...board,progress:(text,i,n)=>board.progress(label+text.replace("Final round · ",""),i,n)},snapshot.state.units,measure,t.stats,carries,{rough});
        if(up)Object.assign(t,{cells:up.cells,rows:up.rows,stats:up.stats});
        if(!up||up.value<(rough?1.1:1.02))break;
      }
      if(rough)t.stats=await measure(t,120,5);
      t.value=objective(board,t.stats,baseline);
    }
    for(const t of list)await climb(t,4,true);
    list.sort((a,b)=>b.value-a.value);list.length=Math.min(2,list.length);
    for(const t of list){
      await climb(t,6,false);
      // The wide search sees other swaps than the rounds do.
      if(stop())break;
      const seen=(await turboPass({...board,focus,tested:new Set(),profile:snapshot.profile,coverage:null,progress:(text,i,n)=>board.progress("Moving the whole group · "+text,i,n)},t,alive,snapshot.state.units,measure,t.stats))
        .find(x=>x.value>1.02&&!board.analyse(x.cells,x.elements).misses.length);
      if(seen){Object.assign(t,{cells:seen.cells,elements:seen.elements,rows:seen.rows,stats:seen.stats});await climb(t,6,false)}
    }
    list.sort((a,b)=>b.value-a.value);
    const t=list[0];
    if(t&&t.value>(winner?.value??1)*1.002&&safe(t.stats,winner?.stats||baseline,board)){
      winner={...t,moved:movedFrom(t.cells,plan.cells)};options.push(winner);board.roundDone?.(winner);
    }
  }

  // Last step: put ability strength to use where it does nothing now, as long as no DPS is lost.
  if(!repairOnly&&board.mode!=="Mutual Links"&&(winner||!before&&!board.seed)){
    const from=winner||start,tidy=tidyBoosts(from,board,snapshot.state.units,carries);
    if(tidy){
      board.progress("Putting ability strength to use");
      tidy.moved=movedFrom(tidy.cells,plan.cells);
      tidy.stats=await measure(tidy,120,5);tidy.value=objective(board,tidy.stats,baseline);
      if(safe(tidy.stats,winner?.stats||baseline,board)&&tidy.value>=(winner?.value??1)){
        options.push(tidy);
        winner=tidy;
      }
    }
  }

  // Check both the combined 15 samples and the ten new seeds separately.
  board.verifying?.();
  board.progress("Verifying original DPS");
  const base=await measure(start,120,15);
  const extra=(all,first)=>Object.fromEntries(Object.keys(all).map(k=>[k,(3*all[k]-first[k])/2]));
  const holdout=extra(base,baseline);
  const checked=new Map();
  async function verify(t){
    if(!t)return null;
    if(checked.has(t))return checked.get(t);
    const stats=await measure(t,120,15);
    const fresh=extra(stats,t.stats);
    if(board.analyse(t.cells,t.elements).misses.length)return null;
    const reasons=[];
    function check(actual,reference,label){
      const losses=safeguards(board).filter(k=>actual[k]<reference[k]);
      if(losses.length)reasons.push(label+" · "+losses.join(" and ")+" DPS below current");
    }
    check(t.stats,baseline,"First 5");
    check(stats,base,"All 15");
    check(fresh,holdout,"Extra 10");
    const result={...t,unused:unused(t),preliminary:t.stats,stats,fresh,value:objective(board,stats,base),reasons};
    if(!validBuild(board,stats,base))reasons.push("Custom requirements not met");
    // The same DPS is fine when it puts unused ability strength to work.
    const tidier=result.value>=1&&unused(t)<unused(start);
    if(!before&&result.value<=1&&!tidier&&!reasons.length)reasons.push("No gain in the selected score");
    checked.set(t,result);return result;
  }
  if(board.pool)await each(board,[...new Set([...attempts,winner,...options.sort(rank).slice(0,5),provisional()])].filter(Boolean),t=>verify(t).then(()=>{}));
  let minimal=null;
  for(const t of attempts){
    const verified=await verify(t);
    if(verified&&!verified.reasons.length&&(!minimal||rank(verified,minimal)<0))minimal=verified;
  }
  let best=minimal;
  const shortlist=[...new Set([winner,...options.sort(rank).slice(0,5)])].filter(Boolean);
  for(const [i,t] of shortlist.entries()){
    board.progress("Checking both DPS totals",i+1,shortlist.length);
    const v=await verify(t);
    if(!v||v.reasons.length)continue;
    if(minimal&&(!safe(v.stats,minimal.stats,board)||!safe(v.fresh,minimal.fresh,board)))continue;
    if(!best||rank(v,best)<0)best=v;
  }
  // Retain the exact formation shown in progress even if it failed the final gates.
  const candidate=await verify(provisional());
  if(candidate&&minimal&&candidate!==minimal&&!candidate.reasons.length&&
      (!safe(candidate.stats,minimal.stats,board)||!safe(candidate.fresh,minimal.fresh,board)))
    candidate.reasons.push("Lower DPS than the minimum-move repair");
  const inUse=board.seed?null:formationInUse(snapshot.state.units,plan);
  if(inUse){board.progress("Measuring the formation you use now");inUse.stats=await measure(inUse,120,15)}
  return {inUse,before,focus,secondary:board.secondary,start,base,baseline,holdout,best,candidate,repair:minimal,minimum:attempts[0]?.moved??0,unused:unused(start)};
}

async function deepPass(board,plan,alive,units,measure,base){
  const focus=board.focus,list=Object.values(units);
  const initial=list.map(u=>u.element);

  board.progress("DPS…");
  const screeningBase=await measure(plan,40,1);
  const options=[false,true].flatMap(flag=>candidates(plan,board,units,focus,screeningBase.byId,flag));
  const pool=[...new Map(options.map(x=>[JSON.stringify([x.cells,x.elements]),x])).values()];
  if(!pool.length)return [];
  function rank(a,b){return b.value-a.value||b.rows-a.rows||a.moved-b.moved}
  for(const [i,c] of pool.entries()){
    board.progress("Testing formations",i+1,pool.length);
    c.screening=await measure(c,40,1);
  }
  // Improve the short list with legal swaps of supports around the carry.
  const modes=[board.mode,"Team DPS","Balanced","Focus DPS"];
  function shortlist(limit){
    const unique=new Set();
    for(const mode of modes){
      for(const entry of pool)entry.value=objective({...board,mode},entry.screening,screeningBase);
      for(const entry of [...pool].sort(rank).slice(0,limit))unique.add(entry);
    }
    return [...unique];
  }
  for(const top of shortlist(2)){
  const origin=top.cells.indexOf(focus);
  const near=board.analyse(top.cells,top.elements).links.filter(l=>l.to===origin).map(l=>l.from);
  const swaps=[];
  for(const from of near){
    for(const to of near){
      if(to<=from)continue;
      const cells=top.cells.slice();
      [cells[from],cells[to]]=[cells[to],cells[from]];
      const m=board.analyse(cells,top.elements);
      if(m.misses.length)continue;
      swaps.push({cells,elements:top.elements,rows:m.outlook.filter(x=>x?.full).length,
        moved:cells.filter((x,i)=>x!==plan.cells[i]).length});
    }
  }
  for(const c of swaps.sort((a,b)=>b.rows-a.rows).slice(0,6)){
    if(pool.some(x=>x.cells.every((id,i)=>id===c.cells[i])&&JSON.stringify(x.elements)===JSON.stringify(c.elements)))continue;
    c.screening=await measure(c,40,1);
    pool.push(c);
  }
  }
  const finalists=list.length<=80?pool:shortlist(6);
  if(!finalists.includes(pool[0]))finalists.push(pool[0]);
  board.progress("Check…");

  for(const [i,c] of finalists.entries()){
    board.progress("Comparing finalists",i+1,finalists.length);
    c.stats=await measure(c,120,5);
    c.value=objective(board,c.stats,base);
  }
  const defaults=new Map(list.map((u,i)=>[u.id,initial[i]]));
  const key=p=>p.cells.map(id=>id?id+"="+(p.elements[id]||defaults.get(id)):"").join(",");
  const seen=new Set(pool.map(key));
  const slots=plan.cells.flatMap((id,i)=>id?[i]:[]);
  let seed=8077+Math.imul(board.pass||0,104729);
  const pick=arr=>arr[Math.floor((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296*arr.length)];
  const limit=list.length>100?20:36;
  for(let round=1;round<=4;round++){
    const parents=finalists.sort(rank).slice(0,4), trials=[];
    for(let attempt=0;attempt<limit*35&&trials.length<limit;attempt++){
      if(attempt%80===0){
        await new Promise(resolve=>setTimeout(resolve,0));
        if(!alive())throw Error("Cancelled");
      }
      const parent=attempt%3?parents[0]:pick(parents);
      const cells=parent.cells.slice(),elements={...parent.elements};
      const origin=cells.indexOf(focus);
      const local=slots.filter(i=>Math.abs(Math.floor(i/5)-Math.floor(origin/5))<=1);
      const a=pick(attempt%4?local:slots),b=pick(slots);
      if(a===b)continue;
      if(attempt%7===0){
        const c=pick(slots);
        if(c===a||c===b)continue;
        [cells[a],cells[b],cells[c]]=[cells[c],cells[a],cells[b]];
      }else if(attempt%5===0){
        elements[cells[a]]=pick(units[cells[a]].elementOptions);
      }else [cells[a],cells[b]]=[cells[b],cells[a]];
      for(const row of new Set([a,b,origin].map(i=>i-i%5))){
        const line=cells.slice(row,row+5);
        if(line.length<5||line.some(x=>!x))continue;
        const fits=types.map(t=>fitRow(line,units,elements,t)).filter(Boolean);
        if(fits.length)Object.assign(elements,pick(fits));
      }
      const id=key({cells,elements});
      if(seen.has(id))continue;
      seen.add(id);
      const m=board.analyse(cells,elements);
      if(m.misses.length)continue;
      const t={cells,elements,rows:m.outlook.filter(x=>x?.full).length,
        moved:slots.filter(i=>cells[i]!==plan.cells[i]).length};
      board.progress("Deep search · "+round+" of 4",trials.length+1,limit);
      t.value=objective(board,await measure(t,40,1),screeningBase);
      trials.push(t);
    }
    if(!trials.length)break;
    const check=trials.sort(rank).slice(0,5);
    for(const [i,t] of check.entries()){
      board.progress("Verifying round "+round,i+1,check.length);
      t.stats=await measure(t,120,5);
      t.value=objective(board,t.stats,base);
      finalists.push(t);
    }
  }
  return finalists.sort(rank);
}

export async function runOptimizer(board){
  const draft=board.getDraft();
  const alive=()=>board.isOpen()&&board.getDraft()===draft;
  try{
    if(!draft.cells.some(Boolean))return board.say("Place units first.");
    const report=await search(board,board.wholePlan(draft),alive);
    const {before,focus,base,best,repair,candidate}=report;
    if(!alive())return;
    if(board.rosterOk&&!board.rosterOk()){
      await board.question("Roster changed","New units joined. Reopen the board and search again.",[["","Close",true]]);
      return;
    }
    const title=board.mode+" · "+board.name(focus);
    let answer;
    if(board.compare&&base)answer=await board.compare(report);
    else if(!best){
      await board.question(title,before?(base?"No zero-waste plan preserved both DPS estimates.":"Zero wasted is impossible on these occupied cells."):"Already at zero wasted. No better score found.",[["","Close",true]]);
      return;
    }else{
      const change=k=>short(base[k])+" → "+short(best.stats[k]);
      answer=await board.question(title,"Estimated DPS · Focus "+change("focus")+" · Team "+change("team")+
        " · Wasted "+before+" → 0",[["","Cancel"],["preview","Preview",true]]);
    }
    const explicit=answer==="use-anyway"||(!board.turbo&&answer==="experimental");
    const experimental=explicit&&candidate?.reasons.length>0&&validBuild(board,candidate.stats,base);
    const chosen=experimental||answer==="candidate"?candidate:answer==="repair"?repair:answer==="preview"?best:null;
    if(!chosen||!alive()||!validBuild(board,chosen.stats,base)||(!experimental&&(!safe(chosen.stats,base,board)||chosen.reasons.length)))return;
    if(board.rosterOk&&!board.rosterOk())return board.say("Roster changed. Reopen the board.");
    if(board.analyse(chosen.cells,chosen.elements).misses.length)return board.say("Board changed. Run Deep Optimize again.");
    board.unpick();
    board.commit(Object.freeze({cells:Object.freeze(chosen.cells),elements:Object.freeze(chosen.elements)}));
    board.say(experimental?"DPS warning · Preview only · Undo to revert":"Preview only · Undo to revert");
  }catch(error){
    if(alive()){console.error("Formation Optimizer",error);board.say("Optimizer unavailable")}
  }
}

