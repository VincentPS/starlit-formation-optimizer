// A short note after the launcher has installed a new version. It never blocks the game.
export async function show(version,{wait=ms=>new Promise(done=>setTimeout(done,ms)),stay=9000}={}){
 // Leave the title screen, the return report and other windows alone first.
 for(let quiet=0,i=0;quiet<4;i++){
   if(i>1200)return false;
   await wait(500);
   quiet=document.hidden||document.querySelector("dialog[open]")||!document.getElementById("battle-skip")?.checkVisibility()?0:quiet+1;
 }
 const note=document.createElement("button");
 note.type="button";note.id="sa-updated";note.popover="manual";note.title="Close";
 const title=document.createElement("strong"),text=document.createElement("span");
 title.textContent="Starlit QoL Toolkit updated to "+version;
 text.textContent="Formerly Formation Optimizer. You can find what's new on GitHub";
 note.append(title,text);
 note.style.cssText="position:fixed;inset:auto auto 28px 50%;transform:translateX(-50%);margin:0;padding:12px 22px;display:grid;gap:3px;text-align:center;cursor:pointer;color:#f6f7ff;background:#1d1f47f2;border:1px solid #ffdf92;border-radius:8px;box-shadow:0 8px 30px #0009;font:600 13px/1.3 var(--ui-font,sans-serif)";
 title.style.cssText="font-size:16px;color:#ffdf92";
 document.body.append(note);note.showPopover();
 await Promise.race([wait(stay),new Promise(done=>note.onclick=done)]);
 note.remove();
 return true;
}
