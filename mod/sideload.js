// Entry point of the local copy. The game itself runs from Steam's own archive.
// Only the patched files and the mod's files, listed in sideload.json, come from this folder.
const {app,protocol}=require("electron");
const path=require("path");
const {fileURLToPath}=require("url");
const {archive,files}=require("./sideload.json");

const replacements=new Map(files.map(file=>[path.join(archive,file).toLowerCase(),path.join(__dirname,file)]));

function serve(request,done){
  let file;
  try{file=fileURLToPath(request.url)}
  catch{return done({error:-300})}
  done({path:replacements.get(file.toLowerCase())||file});
}

function noteUpdate(version){
  let shown=false;
  app.on("web-contents-created",(event,contents)=>contents.on("did-finish-load",()=>{
    if(shown||!/\/renderer\/index\.html(?:[?#]|$)/.test(contents.getURL()))return;
    shown=true;
    contents.executeJavaScript(`import(new URL("ui/update-note.mjs",location.href).href).then(m=>{m.show(${JSON.stringify(version)})})`)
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
  });
  // Set by the launcher on the first start of a new version.
  const updated=process.env.FORMATION_OPTIMIZER_UPDATED||"";
  if(/^\d+\.\d+\.\d+$/.test(updated))noteUpdate(updated);
  require(path.join(archive,"main.js"));
}
