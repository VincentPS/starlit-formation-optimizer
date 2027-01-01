import assert from "node:assert/strict";
import {findUpgrades,idleDews,rankEqually,upgradesFor,candidates,describe} from "../mod/upgrades.mjs";
const item=(slot,extra)=>({instanceId:"i"+slot,slot,quality:6,power:1,...extra});
const unit=(id,level,base,extra)=>({id,constellation:level,baseAttack:base,baseSpeed:1,baseCritRate:0,baseCritMult:1,trait:{type:"x",value:1},element:"fire",...extra});
const units={a:unit("a",10,100),b:unit("b",10,10),c:unit("c",999,1),d:unit("d",5,2)};
const equipment={byUnit:{a:{items:[item("weapon"),item("jewel",{signature:.4})],equipped:{weapon:"iweapon",jewel:"ijewel"}}}};
const game={open:true,done:new Set(["b"]),stock:{lr:1}};
const tools={hasSignature:(id,slot)=>id!=="c",isSignatureItem:i=>typeof i?.signature==="number",isQ7:i=>i.q7===true,isQ7Open:g=>g.open,
 equipmentReforgeReward:i=>i.quality===6?1:0,generateEquipment:(s,u,slot,o)=>({slot,quality:o.quality,signature:.5,power:1}),
 zenithTier:()=>"lr",zenithStats:id=>id!=="d",isZenith:(g,id)=>g.done.has(id),isZenithTierOpen:()=>true,zenithStock:(g,t)=>g.stock[t]||0,
 writeZenith:u=>{u.baseAttack*=3;u.trait.value=9;return true}};
let runs=0;
const estimate=async(state,seconds,{positions},helpers,control)=>{
 runs++;if(control.cancelled())return null;
 return new Map(Object.values(state.units).map(u=>{
   assert.ok(positions.has(u.id));
   const gear=state.equipment.byUnit[u.id],worn=(gear?.items||[]).filter(i=>gear.equipped[i.slot]===i.instanceId);
   return [u.id,helpers.getBaseStats(u).attack*u.constellation*worn.reduce((x,i)=>x*(i.q7?1.5:1)*(typeof i.signature==="number"?2:1),1)];
 }));
};
const snapshot={state:{units,lodgers:{},equipment},game,manaFor:()=>100,maxLevel:999,combat:{getBaseStats:u=>({attack:u.baseAttack})},estimateDpsByUnit:estimate};
const plan={cells:["a","b","c","d"],elements:{}},before=JSON.stringify([units,equipment]);
{
 const own=upgradesFor(units.a,{state:snapshot.state,game,tools,manaFor:()=>100,maxLevel:999,budget:500});
 assert.deepEqual(own.map(x=>x.text),["Lv 10 → 15","Signature weapon","Q7 weapon","Q7 jewel","Zenith Dew (LR)"]);
 const top=upgradesFor(units.c,{state:snapshot.state,game:{...game,open:false},tools,manaFor:()=>100,maxLevel:999,budget:500});
 assert.deepEqual(top.map(x=>x.kind),["zenith"],"Highest level, no signature and Q7 closed");
 assert.deepEqual(upgradesFor(units.b,{state:snapshot.state,game,tools,manaFor:()=>100,maxLevel:999,budget:0}).map(x=>x.text),["Signature weapon","Signature jewel"]);
}
{
 const r=await findUpgrades({snapshot,plan,links:[],tools});
 assert.equal(r.budget,2500);assert.equal(r.characters,4);
 assert.equal(r.list[0].id,"a");assert.equal(r.list[0].text,"Lv 10 → 35");
 for(let i=1;i<r.list.length;i++)assert.ok(r.list[i-1].gain>=r.list[i].gain);
 const find=t=>r.list.find(x=>x.id==="a"&&x.text.startsWith(t)).gain,team=1000*2+100+999+10;
 assert.ok(Math.abs(find("Signature weapon")-2000/team)<1e-9);assert.ok(Math.abs(find("Q7 weapon")-1000/team)<1e-9);assert.ok(Math.abs(find("Zenith")-4000/team)<1e-9);
 assert.ok(r.list.every(x=>x.gain>=.0005));
 assert.equal(JSON.stringify([units,equipment]),before,"The save is never changed");
}
{
 const closed={...tools,isZenithTierOpen:()=>false},{rows:r,zenith}=await rankEqually({snapshot,tools:closed});
 assert.deepEqual(r.map(x=>x.id),["a","b","d","c"]);assert.equal(r[0].dps,1200400,"Level 1 with two signatures and 3,000 of each essence");assert.deepEqual(zenith,[]);assert.equal(r[3].level,999);
 const all=await rankEqually({snapshot,tools});assert.deepEqual(all.zenith,["lr"]);assert.equal(all.rows[0].dps,1201200,"Zenith where it is open");
 const part=await rankEqually({snapshot,tools:{...tools,zenithTier:u=>u.id==="c"?"c":"lr",isZenithTierOpen:(game,tier)=>tier==="c"}});
 assert.deepEqual(part.zenith,["c"]);assert.equal(part.rows.find(x=>x.id==="a").dps,1200400,"No Zenith for a rarity that is still closed");
 const end=await rankEqually({snapshot,tools:{...tools,isZenithTierOpen:()=>false},endgame:true});assert.equal(end.rows[0].dps,1201200,"Endgame: Zenith for everyone");assert.equal(all.rows.length,4,"The supporters are not in the list");
 assert.equal(JSON.stringify([units,equipment]),before);
}
{
 const facts={mana:232602,crystals:30,q7Cost:100,targets:["a"]},say=x=>Object.values(describe(x,"Kanade",facts)).join(" | ");
 assert.equal(say({id:"b",kind:"q7",slot:"jewel",gain:17.33}),"×18.3 | Your team deals 18.3× the damage | Make Kanade's jewel Q7 | 100 reforge crystals per try · you have 30");
 assert.equal(say({id:"b",kind:"level",from:850,to:875,gain:.0291}),"+2.91% | Your team deals 2.91% more damage | Level Kanade from 850 to 875 | 232,602 mana");
 assert.equal(say({id:"a",kind:"signature",slot:"weapon",gain:.465}),"+46.5% | Your team deals 46.5% more damage | Get Kanade's signature weapon | Drops from Kanade · already your collection target");
 assert.match(say({id:"b",kind:"signature",slot:"weapon",gain:.5}),/set her as collection target$/);
 assert.match(say({id:"b",kind:"zenith",tier:"lr",stock:0,gain:.5}),/Use a Zenith Dew on Kanade \| Drops from LR opponents$/);
 assert.match(say({id:"b",kind:"zenith",tier:"lr",stock:2,gain:.5}),/You have 2 that fit$/);
 assert.match(say({id:"b",kind:"zenith",tier:"c",stock:1,gain:.5}),/You have 1 that fits$/);
 assert.match(Object.values(describe({id:"b",kind:"zenith",tier:"c",stock:2,gain:.5,swap:[9,1],other:"x"},"Hina",{mana:1,other:"Nebia"})).join(" | "),/Use a Zenith Dew on Hina \| You have 2 that fit · swap her with Nebia$/);
 const r=await findUpgrades({snapshot,plan,links:[],tools});assert.ok(r.list.every(x=>!x.unit&&!x.equipment));assert.equal(r.list.find(x=>x.kind==="q7").item.quality,6);
}
{
 // The carry stands at 2 and her neighbours at 1 and 3 make her stronger. "far" does nothing where she stands now.
 const cells=["w","n","carry","m","v",...Array(10).fill(null),"far"],people=Object.fromEntries(cells.filter(Boolean).map(id=>[id,unit(id,1,id==="carry"?1000:1,{trait:{type:"x",value:id==="n"?3:1}})]));
 const near=c=>[1,3].filter(i=>c[i]).map(i=>({from:i,to:2})),analyse=c=>({links:near(c)});
 const sim=async(state,seconds,{positions})=>{
   const at=new Map([...positions].map(([id,p])=>[p,id])),boost=[1,3].reduce((x,p)=>x*(state.units[at.get(p)]?.trait.value||1),1);
   return new Map(Object.values(state.units).map(u=>[u.id,u.baseAttack*(u.id==="carry"?boost:1)]));
 };
 const only={...tools,hasSignature:()=>false,zenithTier:u=>u.id==="far"?"c":"lr",isZenithTierOpen:(g,t)=>t==="c",zenithStock:(g,t)=>t==="c"?2:0,writeZenith:u=>{u.trait.value=9;return true}};
 const shot={...snapshot,state:{units:people,equipment:{byUnit:{}}},maxLevel:1,estimateDpsByUnit:sim},plan={cells,elements:{}};
 const [x,...more]=(await findUpgrades({snapshot:shot,plan,links:near(cells),analyse,tools:only})).list;
 assert.equal(more.length,0);assert.equal(x.id,"far");assert.deepEqual(x.swap,[15,3]);assert.equal(x.other,"m","Takes the place of whoever helps least");
 assert.ok(Math.abs(x.gain-24000/3004)<.02);
 assert.equal((await findUpgrades({snapshot:shot,plan,links:near(cells),tools:only})).list.length,0,"No use where she stands");
 const facts={...only,ZENITH_TIERS:["c","uc"],ZENITH:{perTier:10},zenithCount:()=>5};
 assert.deepEqual(idleDews([],facts,game),["You have 2 C Zenith Dews, but nobody makes this formation clearly stronger with one right now. Using one still counts: 10 C characters with Zenith open the next tier (UC), and you have 5."]);
 assert.deepEqual(idleDews([{kind:"zenith",tier:"c"}],facts,game),[]);assert.deepEqual(idleDews([],only,game),[]);
 // Moving alone already gives everything: then the dew gets no credit.
 people.far.trait.value=9;
 assert.equal((await findUpgrades({snapshot:shot,plan,links:near(cells),analyse,tools:only})).list.length,0);
}
await assert.rejects(findUpgrades({snapshot,plan,links:[],tools,alive:()=>runs<30}),/Cancelled/);
{
 // d feeds c, c feeds a: both count, even when they deal no damage themselves.
 const cells=["a","b","c","d","e"],links=[{from:2,to:0},{from:3,to:2},{from:4,to:3}];
 assert.deepEqual(candidates(cells,links,new Map([["a",9],["gone",99]]),{top:1}),["a","c","d"]);
 assert.equal(candidates(cells,links,new Map([["a",9]]),{top:1,limit:2}).length,2);
}
console.log("PASS upgrade advice: levels, signatures, Q7, Zenith, equal cost, order, feeders, Zenith from anywhere, equal ranking, cancel and unchanged save");
