// The same units the game uses in English.
const units=["","K","M","B","T","Qa","Qi","Sx","Sp","Oc","No","Dc","Ud","Dd","Td","Qad","Qid","Sxd","Spd","Ocd","Nod","Vg"];

// Four significant digits, so two close results still look different: 2.094Qi and 2.438Qi.
export function short(value){
 if(!Number.isFinite(value))return "—";
 const size=Math.abs(value);
 if(size<1000)return String(Number(value.toFixed(2)));
 let step=Math.floor(Math.log10(size)/3+1e-9);
 if(Number((size/1000**step).toPrecision(4))>=1000)step++;
 if(step>=units.length)return value.toExponential(2).replace("e+","e");
 return Number((value/1000**step).toPrecision(4))+units[step];
}

// The change between two numbers. From ten times as much on, a percentage says nothing anymore.
export function change(from,to){
 if(!from)return to?"new":"—";
 if(to/from>=10)return "×"+short(Number((to/from).toPrecision(3)));
 const percent=100*(to-from)/Math.abs(from);
 return (percent>0?"+":"")+percent.toFixed(2)+"%";
}
