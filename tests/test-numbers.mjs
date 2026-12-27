import assert from "node:assert/strict";
import {short} from "../mod/numbers.mjs";
const cases=[[0,"0"],[2.345,"2.35"],[999,"999"],[1000,"1K"],[1023,"1.023K"],[12345,"12.35K"],[999949,"999.9K"],[999960,"1M"],[3e9,"3B"],
 [368835.99e12,"368.8Qa"],[2093909.86e12,"2.094Qi"],[2437747.4e12,"2.438Qi"],[1107246.82e12,"1.107Qi"],[1109495.82e12,"1.109Qi"],
 [1e15,"1Qa"],[1e18,"1Qi"],[204.8e18,"204.8Qi"],[1e21,"1Sx"],[1e63,"1Vg"],[1.234e66,"1.23e66"],[-1500,"-1.5K"],[NaN,"—"],[undefined,"—"]];
for(const [value,text] of cases)assert.equal(short(value),text,String(value));
for(let e=3;e<63;e++)assert.match(short(10**e),/^(1|10|100)[A-Z][a-z]*$/,"1e"+e);
console.log("PASS numbers: game units, close results, rounding up and limits");
