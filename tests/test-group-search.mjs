import assert from "node:assert/strict";
import {searchGroup,groupOf,size} from "../mod/group-search.mjs";
// Points for the right people next to the carry, and a pair that needs each other: one of them alone loses to someone else.
const everyone=Array.from({length:60},(_,i)=>"u"+i),carry="u0";
const row=p=>Math.floor(p/5),beside=(g,dr,dc)=>{const at=g.indexOf(carry),c=at%5+dc;return c<0||c>4?null:g[at+dr*5+dc]};
const points=g=>{let v=1;if(beside(g,0,1)==="u7")v*=3;if(beside(g,0,-1)==="u9")v*=3;const up=beside(g,-1,0),down=beside(g,1,0);v*=up==="u11"&&down==="u12"?10:(up==="u20"?2:up==="u11"?1.5:1)*(down==="u12"?1.5:1);return v};
let clock=0,fights=0;const luck=(()=>{let s=5;return()=>(s=s*16807%2147483647)/2147483647})();
const fight=async(groups,battles)=>{fights+=groups.length;clock+=groups.length;return groups.map(g=>{
 assert.equal(g.length,size);assert.equal(g.filter(x=>x===carry).length,1);const all=g.filter(Boolean);assert.equal(new Set(all).size,all.length,"Nobody twice");
 return points(g)*(1+(luck()-.5)*.1/battles)})};
const base={carry,everyone,allowed:(id,column)=>!(id==="u7"&&column===0),fight,random:luck,now:()=>clock};
{
 const seen=[],[top]=await searchGroup({...base,until:clock+400000,report:x=>seen.push(x.score)});
 assert.equal(points(top.group),90,"Finds the pair, although someone else looks better at first");
 assert.ok(seen.every((x,i)=>!i||x>=seen[i-1]),"Never reports less than before");
}
{
 // The same people on another part of the board give the same group: only the group counts.
 const board=Array.from({length:60},(_,i)=>everyone[i]),later=[...Array(25).fill(null),...board];
 const a=groupOf(board,carry),b=groupOf(later,carry);assert.equal(a.indexOf(carry),15);assert.deepEqual(a.slice(15),b.slice(15));assert.equal(a[14],null);assert.equal(groupOf(board,"x"),null);
}
{
 // A strong team that exists already is never made worse, however short the search.
 const own=Array(size).fill(null);own[17]=carry;own[18]="u7";own[16]="u9";own[12]="u11";own[22]="u12";
 for(const time of [100,3000]){const [top]=await searchGroup({...base,starts:[own],until:clock+time});assert.equal(points(top.group),90)}
 let calls=0;const [top]=await searchGroup({...base,starts:[own],until:Infinity,stop:()=>++calls>40});assert.equal(points(top.group),90,"Stops when asked");
}
{
 // The team there is now sits on a small top of its own. A much better group is still found from nothing.
 const own=Array(size).fill(null);own[17]=carry;own[18]="u30";own[16]="u31";own[12]="u32";own[22]="u33";
 const trap=g=>beside(g,0,1)==="u30"&&beside(g,0,-1)==="u31"&&beside(g,-1,0)==="u32"&&beside(g,1,0)==="u33"?60:points(g);
 const [top]=await searchGroup({...base,starts:[own],until:clock+400000,fight:async groups=>{clock+=groups.length;return groups.map(trap)}});
 assert.equal(trap(top.group),90,"Not stuck in the team there is now");
}
{
 await assert.rejects(searchGroup({...base,until:clock+9999,fight:async()=>{throw Error("Cancelled")}}),/Cancelled/);
 const [top]=await searchGroup({...base,until:clock+100000});assert.ok(!(top.group.indexOf("u7")%5===0),"Nobody where her ability would miss");
}
console.log("PASS group search: pairs, no board bias, own team never worse, forbidden places, stop and cancel");
