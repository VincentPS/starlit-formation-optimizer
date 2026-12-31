import assert from "node:assert/strict";
import Module,{createRequire} from "node:module";
import {copyFileSync,mkdtempSync,mkdirSync,rmSync,writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {dirname,join} from "node:path";
import {fileURLToPath,pathToFileURL} from "node:url";
// Runs sideload.js against a fake Steam folder and a fake Electron.
const root=mkdtempSync(join(tmpdir(),"sideload test "));
const steam=join(root,"Steam #1","app"),local=join(root,"local");
mkdirSync(steam,{recursive:true});mkdirSync(local);
writeFileSync(join(steam,"main.js"),"globalThis.started=__dirname");
writeFileSync(join(local,"sideload.json"),JSON.stringify({archive:steam,files:["src/renderer/ui/pinboard.js","src/renderer/ui/optimizer.mjs"]}));
copyFileSync(join(dirname(fileURLToPath(import.meta.url)),"../mod/sideload.js"),join(local,"sideload.js"));
let serve,exits=[];
const electron={app:{whenReady:()=>Promise.resolve(),exit:code=>exits.push(code)},protocol:{interceptFileProtocol(scheme,handler){assert.equal(scheme,"file");serve=handler;return true}}};
const passed=[],web={onBeforeRequest(...given){passed.push(given)}};electron.session={defaultSession:{webRequest:web}};
const load=Module._load;
Module._load=function(name,...rest){return name==="electron"?electron:load.call(this,name,...rest)};
const require=createRequire(import.meta.url);
try{
 require(join(local,"sideload.js"));
 await new Promise(done=>setTimeout(done));
 assert.equal(globalThis.started,steam);
 const ask=url=>{let answer;serve({url},x=>answer=x);return answer};
 const url=file=>pathToFileURL(join(steam,file)).href;
 assert.deepEqual(ask(url("src/renderer/ui/pinboard.js")),{path:join(local,"src/renderer/ui/pinboard.js")});
 assert.deepEqual(ask(url("src/renderer/ui/OPTIMIZER.mjs")+"?v=1#x"),{path:join(local,"src/renderer/ui/optimizer.mjs")});
 assert.deepEqual(ask(url("data/bgm/song.ogg")),{path:join(steam,"data/bgm/song.ogg")});
 assert.ok(ask("file:///%2F").error<0);
 // The game's own redirect for a player's pictures.
 const own=pathToFileURL(join(root,"my art #1.webp")).href;
 web.onBeforeRequest({urls:["file://*"]},(details,answer)=>answer(details.url.endsWith("card.png")?{redirectURL:own}:{}));
 assert.deepEqual(ask(url("data/png/card.png")),{path:join(root,"my art #1.webp")});
 assert.deepEqual(ask(url("data/png/other.png")),{path:join(steam,"data/png/other.png")});
 assert.deepEqual(ask(url("src/renderer/ui/pinboard.js")),{path:join(local,"src/renderer/ui/pinboard.js")});
 web.onBeforeRequest({urls:["file://*"]},null);
 assert.deepEqual(ask(url("data/png/card.png")),{path:join(steam,"data/png/card.png")});
 web.onBeforeRequest({urls:["https://*/*"]},()=>{});assert.equal(passed.length,1,"Other requests keep Electron's own handling");
 assert.deepEqual(exits,[]);
 // The note after an update: once, in the game window only, and only for a real version number.
 const again=value=>{
  delete require.cache[join(local,"sideload.js")];process.env.FORMATION_OPTIMIZER_UPDATED=value;
  let created=null;electron.app.on=(name,handler)=>{assert.equal(name,"web-contents-created");created=handler};
  require(join(local,"sideload.js"));delete process.env.FORMATION_OPTIMIZER_UPDATED;return created;
 };
 assert.equal(again('1.2.3");alert("'),null);assert.equal(again(""),null);
 const created=again("1.2.3"),ran=[];
 for(const page of ["splash.html","renderer/index.html","renderer/index.html"])
  created({},{getURL:()=>url("src/"+page),executeJavaScript:code=>{ran.push(code);return Promise.resolve()},on:(name,handler)=>{assert.equal(name,"did-finish-load");handler()}});
 assert.equal(ran.length,1);assert.ok(ran[0].includes('m.show("1.2.3")'));
 // Looking for a newer version while the game runs, with the player's own choice about updates.
 for(const [version,updates,want] of [["1.4.4","",'m.watch("1.4.4",{automatic:true})'],["1.4.4","off",'m.watch("1.4.4",{automatic:false})'],['1.4.4");x("',"",null]]){
  process.env.FORMATION_OPTIMIZER_VERSION=version;process.env.FORMATION_OPTIMIZER_UPDATES=updates;
  const made=again(""),code=[];delete process.env.FORMATION_OPTIMIZER_VERSION;delete process.env.FORMATION_OPTIMIZER_UPDATES;
  if(!want){assert.equal(made,null);continue}
  made({},{getURL:()=>url("src/renderer/index.html"),executeJavaScript:x=>{code.push(x);return Promise.resolve()},on:(name,handler)=>handler()});
  assert.equal(code.length,1);assert.ok(code[0].includes(want),code[0]);
 }
 delete require.cache[join(local,"sideload.js")];delete require.cache[join(steam,"main.js")];
 globalThis.started="";electron.protocol={};
 const log=console.error;console.error=()=>{};
 require(join(local,"sideload.js"));console.error=log;
 assert.deepEqual([globalThis.started,exits],["",[1]]);
 console.log("PASS sideload: patched files, Steam files, queries, bad addresses and unsupported Electron, note after an update, own pictures");
}finally{Module._load=load;rmSync(root,{recursive:true,force:true})}
