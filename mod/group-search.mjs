// Finds the strongest group around the carry. One simple idea: take a few people out, try everyone in
// those places in simulated battles, and keep the best. It never looks at where someone stands on the board.
export const rows=7,columns=5,size=rows*columns,middle=3*columns;

// The places closest to the carry first.
const around=home=>Array.from({length:size},(_,p)=>p).filter(p=>p!==home).sort((a,b)=>{
 const far=p=>Math.max(Math.abs(Math.floor(p/5)-Math.floor(home/5))*1.1,Math.abs(p%5-home%5)*.6);
 return far(a)-far(b);
});

// The 7 rows around the carry on a board, with her in the middle row.
export function groupOf(cells,carry){
 const at=cells.indexOf(carry);
 if(at<0)return null;
 const from=(Math.floor(at/5)-3)*5;
 return Array.from({length:size},(_,p)=>cells[from+p]||null);
}

// fight(groups,battles,seconds) returns a score for every group. allowed(id,column) is false where part of
// her ability would miss. "starts" are groups that exist already.
export async function searchGroup({carry,everyone,allowed,fight,starts=[],until,stop=()=>false,random=Math.random,now=()=>performance.now(),report=()=>{}}){
 const others=everyone.filter(id=>id!==carry),useful=new Set(),began=now();
 const over=()=>stop()||now()>=until;
 async function best(groups){
   if(!groups.length)return null;
   const quick=await fight(groups,1,25);
   const top=quick.map((score,i)=>[score,i]).sort((a,b)=>b[0]-a[0]).slice(0,10).map(x=>x[1]);
   const sure=await fight(top.map(i=>groups[i]),4,40);
   let k=0;sure.forEach((score,i)=>{if(score>sure[k])k=i});
   return {group:groups[top[k]],score:sure[k],top};
 }
 // The best person for one place. Most characters never help, so they only get a try now and then.
 async function fill(group,place,score,wide){
   const who=others.filter(id=>(wide||useful.has(id))&&!group.includes(id)&&allowed(id,place%5));
   const found=await best(who.map(id=>{const next=group.slice();next[place]=id;return next}));
   if(!found)return [group,score];
   for(const i of found.top.slice(0,6))useful.add(who[i]);
   return found.score>score*1.0001?[found.group,found.score]:[group,score];
 }
 // The same people in each other's places.
 async function shuffle(group,score,home){
   for(let turn=0;turn<6&&!over();turn++){
     const list=[];
     for(let a=0;a<size;a++)for(let b=a+1;b<size;b++){
       if(a===home||b===home||!group[a]&&!group[b])continue;
       if(group[a]&&!allowed(group[a],b%5)||group[b]&&!allowed(group[b],a%5))continue;
       const next=group.slice();[next[a],next[b]]=[next[b],next[a]];list.push(next);
     }
     const found=await best(list);
     if(!found||!(found.score>score*1.003))break;
     group=found.group;score=found.score;
   }
   return [group,score];
 }
 // One battle is partly luck, so a group only counts after a longer measurement.
 const measure=async group=>(await fight([group],14,40))[0];
 const tell=()=>report({score:Math.max(...list.map(x=>x.score)),spent:(now()-began)/(until-began)});

 const list=[];
 for(const group of starts)list.push({group,score:await measure(group),home:group.indexOf(carry),ready:true});
 for(const column of [2,1,3,0,4]){
   if(over())break;
   if(!allowed(carry,column))continue;
   const home=middle+column;let group=Array(size).fill(null),score=0;group[home]=carry;
   for(const place of around(home).slice(0,12)){if(over())break;[group,score]=await fill(group,place,score,true)}
   list.push({group,score,home,ready:false});
 }
 async function improve(item,end){
   const order=around(item.home).slice(0,24),finished=()=>over()||now()>=end;
   // Less than 2% better in an eighth of the time: no use in going on with this one.
   const patience=(until-began)/8;let mark=item.score,since=now();
   let {group,score}=item,stale=0;
   if(!item.ready){
     for(const place of order.slice(12)){if(finished())break;[group,score]=await fill(group,place,score,true)}
     [group,score]=await shuffle(group,score,item.home);score=await measure(group);
     item.ready=true;item.group=group;item.score=score;
   }
   mark=item.score;since=now();
   for(let turn=1;!finished();turn++){
     if(item.score>=mark*1.02){mark=item.score;since=now()}else if(now()-since>patience)break;
     const wide=turn%5===0||useful.size<40,near=order[Math.floor(random()*order.length)];
     const far=p=>Math.abs(Math.floor(p/5)-Math.floor(near/5))+Math.abs(p%5-near%5);
     const out=order.map(p=>[far(p)+random()*2.5,p]).sort((a,b)=>a[0]-b[0]).slice(0,2+Math.floor(random()*4)).map(x=>x[1]);
     let next=group.slice(),value=0;
     for(const place of out)next[place]=null;
     for(const place of out)[next,value]=await fill(next,place,value,wide);
     // Once more, now that the others are there.
     for(const place of out){
       if(finished())break;
       const again=next.slice();again[place]=null;
       const [other,better]=await fill(again,place,0,wide);
       if(better>value){next=other;value=better}
     }
     if(value>score*.8)[next,value]=await shuffle(next,value,item.home);
     if(value>score*.9)value=await measure(next);
     if(value>item.score*1.001){item.score=value;item.group=next;stale=0;tell()}else stale++;
     // Sometimes one step back is the way to a higher top.
     if(value>score*(stale<8?.97:.9)){score=value;group=next}
     if(stale>14){score=item.score;group=item.group;stale=0}
   }
 }
 const sort=()=>list.sort((a,b)=>b.score-a.score);
 sort();tell();
 // New groups get most of the time, also when they are still far behind the team there is now. Improving only
 // that team ends at its own top, and a group built from nothing often finds a much higher one.
 const fresh=list.filter(x=>!x.ready),left=until-now();let end=now();
 if(list.length>1){
   for(const item of fresh.filter(x=>x.score>fresh[0].score*.02)){end+=left*.08;await improve(item,end)}
   fresh.sort((a,b)=>b.score-a.score);
   for(const item of fresh.slice(0,2)){end+=left*.13;await improve(item,end)}
 }
 // The best of all, new or old, gets the rest.
 sort();await improve(list[0],until);
 return sort().slice(0,3).map(({group,score})=>({group,score}));
}
