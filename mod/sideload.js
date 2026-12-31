// Entry point of the local copy. The game itself runs from Steam's own archive.
// Only the patched files and the mod's files, listed in sideload.json, come from this folder.
const {app,protocol,session}=require("electron");
const path=require("path");
const {fileURLToPath}=require("url");
const {archive,files}=require("./sideload.json");

const replacements=new Map(files.map(file=>[path.join(archive,file).toLowerCase(),path.join(__dirname,file)]));

// The game shows a player's own pictures by redirecting file requests. Electron skips that step
// for requests handled here, so the game's own redirect is asked directly.
let redirect=null;
function takeRedirects(web){
  const original=web.onBeforeRequest.bind(web);
  web.onBeforeRequest=(filter,listener)=>{
    if(!filter?.urls?.length||!filter.urls.every(url=>url.startsWith("file:")))return listener===undefined?original(filter):original(filter,listener);
    redirect=listener||null;
  };
}
function redirected(url){
  let target=url;
  try{redirect?.({url},answer=>{if(answer?.redirectURL)target=answer.redirectURL})}
  catch(error){console.warn("Own pictures:",error.message)}
  return target;
}

function serve(request,done){
  let file;
  try{file=fileURLToPath(redirected(request.url))}
  catch{return done({error:-300})}
  done({path:replacements.get(file.toLowerCase())||file});
}

function noteUpdate(call){
  let shown=false;
  app.on("web-contents-created",(event,contents)=>contents.on("did-finish-load",()=>{
    if(shown||!/\/renderer\/index\.html(?:[?#]|$)/.test(contents.getURL()))return;
    shown=true;
    contents.executeJavaScript(`import(new URL("ui/update-note.mjs",location.href).href).then(m=>{m.${call}})`)
      .catch(error=>console.warn("Update note:",error.message));
  }));
}

if(!protocol.interceptFileProtocol){
  console.error("This game version cannot load the mod.");
  app.exit(1);
}else{
  // Registered before the game's own startup, so it is active when the first page loads.
  app.whenReady().then(()=>{
    if(!protocol.interceptFileProtocol("file",serve))app.exit(1);
    takeRedirects(session.defaultSession.webRequest);
  });
  // Set by the launcher on the first start of a new version.
  const updated=process.env.FORMATION_OPTIMIZER_UPDATED||"";
  if(/^\d+\.\d+\.\d+$/.test(updated))noteUpdate(`show("${updated}")`);
  // The version that runs now, to notice a newer one while the game is open.
  const version=process.env.FORMATION_OPTIMIZER_VERSION||"";
  if(/^\d+\.\d+\.\d+$/.test(version))noteUpdate(`watch("${version}",{automatic:${process.env.FORMATION_OPTIMIZER_UPDATES!=="off"}})`);
  require(path.join(archive,"main.js"));
}
