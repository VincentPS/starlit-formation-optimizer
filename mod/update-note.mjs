// Short notes about new versions. They never block the game.
const pause=ms=>new Promise(done=>setTimeout(done,ms));

// "stay" is how long it stays, or null to keep it until the player clicks it.
export async function note(heading,line,{wait=pause,stay=9000}={}){
 // Leave the title screen, the return report and other windows alone first.
 for(let quiet=0,i=0;quiet<4;i++){
   if(i>1200)return false;
   await wait(500);
   quiet=document.hidden||document.querySelector("dialog[open]")||!document.getElementById("battle-skip")?.checkVisibility()?0:quiet+1;
 }
 document.getElementById("sa-updated")?.remove();
 const box=document.createElement("button");
 box.type="button";box.id="sa-updated";box.popover="manual";box.title="Close";
 const title=document.createElement("strong"),text=document.createElement("span");
 title.textContent=heading;text.textContent=line;
 box.append(title,text);
 box.style.cssText="position:fixed;inset:auto auto 28px 50%;transform:translateX(-50%);margin:0;padding:12px 22px;display:grid;gap:3px;text-align:center;cursor:pointer;color:#f6f7ff;background:#1d1f47f2;border:1px solid #ffdf92;border-radius:8px;box-shadow:0 8px 30px #0009;font:600 13px/1.3 var(--ui-font,sans-serif)";
 title.style.cssText="font-size:16px;color:#ffdf92";
 document.body.append(box);box.showPopover();
 const clicked=new Promise(done=>box.onclick=done);
 await (stay===null?clicked:Promise.race([wait(stay),clicked]));
 box.remove();
 return true;
}

// After the launcher has installed a new version.
export const show=(version,options)=>note("Starlit QoL Toolkit updated to "+version,"You can find what's new on GitHub",options);

const feed="https://api.github.com/repos/VincentPS/starlit-formation-optimizer/releases/latest";
const file="FormationOptimizer-Windows-x64.zip";
const parts=text=>/^v?(\d+)\.(\d+)\.(\d+)$/.exec(text||"")?.slice(1).map(Number);
export function newer(found,current){
 const a=parts(found),b=parts(current);
 if(!a||!b)return false;
 const i=a.findIndex((x,k)=>x!==b[k]);
 return i>=0&&a[i]>b[i];
}

// Asks GitHub now and then whether there is a newer version, while the game keeps running.
// Nothing about the player or the save is sent, and installing is left to the launcher.
export async function watch(current,{automatic=true,wait=pause,ask=url=>fetch(url,{credentials:"omit",referrerPolicy:"no-referrer",cache:"no-store"}),tell=note,first=5*60000,every=60*60000,times=Infinity}={}){
 let told="";
 for(let i=0;i<times;i++){
   await wait(i?every:first);
   try{
     const answer=await ask(feed);
     if(!answer.ok)continue;
     const release=await answer.json(),tag=String(release.tag_name||"");
     // A release without its download is still being published.
     if(tag===told||!newer(tag,current)||!release.assets?.some(x=>x.name===file))continue;
     const shown=await tell("Starlit QoL Toolkit "+tag.slice(1)+" is available",
       automatic?"Restart the game to install it · Click to close":"Automatic updates are off. You can download it from GitHub · Click to close",{stay:null});
     if(shown)told=tag;
   }catch{}
 }
}
