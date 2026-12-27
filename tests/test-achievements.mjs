import assert from "node:assert/strict";
import {inspectAchievements} from "../mod/achievements.mjs";
const api={steamAchievementStatus:async()=>({ready:true,steamId:"mock"}),
steamReadAchievements:async()=>({ok:true,steamId:"mock",ids:["one"]})};
assert.match(await inspectAchievements(api,["one"]),/1 \/ 1/);
assert.match(await inspectAchievements(api,["one","two"]),/Missing: two/);
assert.match(await inspectAchievements({...api,steamAchievementStatus:async()=>({ready:false})},[]),/offline/);
assert.match(await inspectAchievements({...api,steamAchievementStatus:async()=>({profileMismatch:true})},[]),/mismatch/);
assert.match(await inspectAchievements({...api,steamReadAchievements:async()=>({ok:true,steamId:"wrong",ids:[]})},[]),/Could not read/);
console.log("PASS Steam read-only comparison, pending, offline and account checks");
