// Compare existing records only. Never activate achievements or request a stats write.
export async function inspectAchievements(api,local){
  const status=await api.steamAchievementStatus();
  if(status?.profileMismatch)return "Steam account mismatch. Check the active profile.";
  if(!status?.ready||!status.steamId)return "Steam is offline or unavailable.";
  const remote=await api.steamReadAchievements(status.steamId);
  if(!remote?.ok||remote.steamId!==status.steamId||!Array.isArray(remote.ids))
    return "Could not read Steam achievements. Try again later.";
  const ids=new Set(remote.ids), missing=local.filter(x=>!ids.has(x));
  return (local.length-missing.length)+" / "+local.length+" local achievements found in Steam. "+
    ids.size+" total in Steam."+(missing.length?" Missing: "+missing.slice(0,4).join(", "):"");
}
