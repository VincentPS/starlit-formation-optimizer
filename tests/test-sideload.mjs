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
 assert.deepEqual(exits,[]);
 delete require.cache[join(local,"sideload.js")];delete require.cache[join(steam,"main.js")];
 globalThis.started="";electron.protocol={};
 const log=console.error;console.error=()=>{};
 require(join(local,"sideload.js"));console.error=log;
 assert.deepEqual([globalThis.started,exits],["",[1]]);
 console.log("PASS sideload: patched files, Steam files, queries, bad addresses and unsupported Electron");
}finally{Module._load=load;rmSync(root,{recursive:true,force:true})}
