using System;
using System.IO;
using System.Text;
using System.Reflection;
using System.Diagnostics;
using System.Linq;
using System.Collections.Generic;
using System.Security.Cryptography;
using System.Web.Script.Serialization;
using System.Windows.Forms;
using System.Drawing;
using D=System.Collections.Generic.Dictionary<string,object>;

[assembly: AssemblyVersion("1.4.7.0")]
[assembly: AssemblyInformationalVersion("1.4.7")]
[assembly: AssemblyProduct("Starlit QoL Toolkit")]
[assembly: AssemblyTitle("Starlit QoL Toolkit launcher")]
[assembly: AssemblyDescription("Unofficial mod launcher for Starlit Archive: Idle Collector. https://github.com/VincentPS/starlit-formation-optimizer")]
[assembly: AssemblyCompany("VincentPS")]
[assembly: AssemblyCopyright("Unofficial fan project. Not affiliated with Prismaiden.")]
partial class Launcher {
 const string Title="Starlit QoL Toolkit · Unofficial mod for Starlit Archive";
 const string Game="Starlit Archive Idle Collector.exe";
 const string Board="src/renderer/ui/formation-board.js", Runtime="src/renderer/systems/runtime.js";
 static readonly string Self=Assembly.GetExecutingAssembly().Location;
 static string Home{get{return Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"StarlitFormationOptimizer");}}
 static readonly JavaScriptSerializer Json=new JavaScriptSerializer{MaxJsonLength=32000000};
 static readonly UTF8Encoding Utf=new UTF8Encoding(false,true);
 static byte[] Resource(string name){
  using(var s=Assembly.GetExecutingAssembly().GetManifestResourceStream(name))
  using(var b=new MemoryStream()){s.CopyTo(b);return b.ToArray();}
 }
 static string Digest(byte[] bytes){
  using(var h=SHA256.Create())return BitConverter.ToString(h.ComputeHash(bytes)).Replace("-","").ToLowerInvariant();
 }
 static void Require(bool ok,string msg){if(!ok)throw new InvalidDataException(msg);}
 static string Replace(string s,string from,string to,int count=1){
  Require(s.Split(new[]{from},StringSplitOptions.None).Length==count+1,"Game interface has changed: "+from);
  return s.Replace(from,to);
 }
 static string Patch(string name,string s){
  var rules=Json.Deserialize<D>(Utf.GetString(Resource("integration.json")));
  if(name==Board){
   string anchor=(string)rules["anchor"];
   s=Replace(s,anchor,anchor+(string)rules["hook"]);
   s=Replace(s,"records=host.records();","records=host.records();optimizer.sync();",2);
   s=Replace(s,"visit+=1;window.clearInterval(looking);","visit+=1;optimizer.close();window.clearInterval(looking);");
   return "import {mountOptimizer} from \"./optimizer-ui.mjs\";\n"+s;
  }
  foreach(string marker in new[]{"const getOwnedUnits=","const analyseFormation=","const getUnitElementOptions=","const getBaseStatsWithConstellation=","figures:()=>","steamAchievementIds","getEquipmentAbilityProfile","estimateEquipmentUptime"})
   Require(s.Contains(marker),"Unsupported combat interface");
  foreach(System.Collections.IList step in (System.Collections.IEnumerable)rules["steps"])s=Replace(s,(string)step[0],(string)step[1]);
  string m=(string)rules["marker"];
  string raid=(string)rules["raidMarker"];
  if(s.Contains(raid))m=raid;
  return "import {mountEncounterSearch} from \"../ui/encounter.mjs\";\nimport {mountSealFarm} from \"../ui/seal-farm.mjs\";\nimport {mountAutoSolo} from \"../ui/auto-solo.mjs\";\nimport {validation as saValidation} from \"../ui/live-dps.mjs\";\n"+Replace(s,m,m+(string)rules["bridge"]);
 }
 static void Walk(D tree,string prefix,Dictionary<string,D> entries){
  foreach(var pair in (D)tree["files"]){
   string n=pair.Key;
   Require(n.Length>0 && n!="." && n!=".." && n.IndexOfAny(Path.GetInvalidFileNameChars())<0,"Bad resource name");
   var info=(D)pair.Value;
   if(info.ContainsKey("files"))Walk(info,prefix+n+"/",entries);
   else entries.Add(prefix+n,info);
  }
 }
 static string Stamp(string path){var f=new FileInfo(path);return f.Length+":"+f.LastWriteTimeUtc.Ticks;}
 static string Prepare(string source,string home){
  string dir=Path.GetDirectoryName(source),archive=Path.Combine(dir,"resources","app.asar");
  var local=Path.GetFullPath(home).TrimEnd('\\')+"\\";
  Require(!local.StartsWith(dir+"\\",StringComparison.OrdinalIgnoreCase),"Keep the cache outside the game.");
  using(var stream=File.OpenRead(archive))
  using(var br=new BinaryReader(stream)){
   Require(br.ReadUInt32()==4,"Unknown archive");
   long offset=8L+br.ReadUInt32();
   br.ReadUInt32();
   int length=br.ReadInt32();
   Require(length>0&&length<30000000&&offset>=16+length,"Unsupported archive");
   var header=br.ReadBytes(length);
   string[] mods={"optimizer-ui.mjs","optimizer.mjs","optimizer.css","achievements.mjs","live-ui.mjs","live-dps.mjs","goals.mjs","goal-ui.mjs","goals.css","encounter.mjs","encounter.css","pin-builder.mjs","pin-plan.mjs","pin-builder.css","seal-farm.mjs","seal-farm.css","numbers.mjs","update-note.mjs","auto-solo.mjs","share-code.mjs","upgrades.mjs","tools-ui.mjs","battle-pool.mjs","battle-worker.mjs","signature-reach.mjs","group-search.mjs"};
   string version=Digest(header),sourceId=Stamp(source)+Stamp(archive)+dir;
   // Launcher UI changes alone do not require a new copy. Bump schema if Patch changes.
   string rendererId="renderer-3:"+Digest(Resource("sideload.js"))+Digest(Resource("telemetry.json"))+Digest(Resource("integration.json"))+string.Concat(mods.Select(n=>Digest(Resource(n))));
   string tag=Digest(Utf.GetBytes(version+rendererId+sourceId)).Substring(0,20);
   string target=Path.Combine(local,tag);
   string launch=Path.Combine(target,Game);
   string complete=Path.Combine(target,"ready.txt");
   if(File.Exists(complete)&&File.ReadAllText(complete)==tag&&File.Exists(launch)){
    Report(1,"Checking cached game files","Reusing your existing installation copy…");
    Require(Owned(target)&&File.ReadAllText(Path.Combine(target,"inventory.txt"))==Inventory(target),"Modified cache. Clear game copies in the launcher.");
    return launch;
   }
   if(Directory.Exists(target))throw new IOException("Incomplete cache. Close the game and remove this folder before retrying: "+target);
   Report(1,"Checking compatibility","Looking for Formation Board and combat support…");
   var entries=new Dictionary<string,D>(StringComparer.OrdinalIgnoreCase);
   Walk(Json.Deserialize<D>(Utf.GetString(header)),"",entries);
   Require(entries.ContainsKey(Runtime)&&entries.ContainsKey(Board)&&entries.ContainsKey("main.js"),"Unsupported game version");
   // Check all required integration points before creating any cache directory.
   var checkedFiles=new Dictionary<string,byte[]>();
   foreach(string key in new[]{Board,Runtime,"src/renderer/ui/pinboard.js","preload.js","src/renderer/systems/offline.js","src/renderer/systems/equipment-combat.js","package.json"}){
    var v=entries[key];
    stream.Position=offset+Convert.ToInt64(v["offset"]);
    byte[] bytes=br.ReadBytes(Convert.ToInt32(v["size"]));
    Require(Digest(bytes)==(string)((D)v["integrity"])["hash"],"Incomplete Steam file: "+key);
    if(key==Board||key==Runtime)bytes=Utf.GetBytes(Patch(key,Utf.GetString(bytes)));
    if(key=="preload.js")Require(Utf.GetString(bytes).Contains("steamReadAchievements"),"Steam API changed");
    if(key=="src/renderer/systems/offline.js")Require(Utf.GetString(bytes).Contains("export async function estimateDpsByUnit"),"Simulator changed");
    if(key=="package.json")Require((string)Json.Deserialize<D>(Utf.GetString(bytes))["main"]=="main.js","Startup changed");
    var telemetry=Json.Deserialize<D>(Utf.GetString(Resource("telemetry.json")));
    if(telemetry.ContainsKey(key)){
     string text=Utf.GetString(bytes);
     foreach(System.Collections.IList change in (System.Collections.IEnumerable)telemetry[key])
      text=Replace(text,(string)change[0],(string)change[1]);
     bytes=Utf.GetBytes(text);
    }
    checkedFiles[key]=bytes;
   }
   // Only the current game's runtime files belong in the local copy.
   string[] runtimeFiles={Game,"chrome_100_percent.pak","chrome_200_percent.pak","d3dcompiler_47.dll",
    "dxcompiler.dll","dxil.dll","ffmpeg.dll","icudtl.dat","libEGL.dll","libGLESv2.dll",
    "LICENSE.electron.txt","LICENSES.chromium.html","resources.pak","snapshot_blob.bin","steam_api64.dll",
    "v8_context_snapshot.bin","vk_swiftshader_icd.json","vk_swiftshader.dll","vulkan-1.dll"};
   string[] binaries=runtimeFiles.Select(n=>Path.Combine(dir,n)).Where(File.Exists).ToArray();
   string[] locales=Directory.GetFiles(Path.Combine(dir,"locales"),"*.pak");
   long totalBytes=binaries.Concat(locales).Sum(f=>new FileInfo(f).Length);
   long required=totalBytes+64L*1024*1024;
   long free=new DriveInfo(Path.GetPathRoot(local)).AvailableFreeSpace;
   Require(free>=required,string.Format("Need {0:N0} MB free on the cache drive. Available: {1:N0} MB. Close the game and use Clear game copies if needed.",required/1048576d,free/1048576d));
   string stage=target;
   string app=Path.Combine(stage,"resources","app");
   Report(1,"Preparing a local game copy","Art and music stay in your Steam folder.");
   Directory.CreateDirectory(app);
   Directory.CreateDirectory(Path.Combine(stage,"locales"));
   var copies=binaries.ToDictionary(f=>f,f=>Path.Combine(stage,Path.GetFileName(f)));
   foreach(string file in locales)copies.Add(file,Path.Combine(stage,"locales",Path.GetFileName(file)));
   long copied=0;
   int count=0;
   foreach(var pair in copies){
    File.Copy(pair.Key,pair.Value);
    count++;copied+=new FileInfo(pair.Key).Length;
    Report(1,"Preparing game files",Num(count)+" / "+Num(copies.Count)+" files    ·    "+Num(copied/1048576)+" / "+Num(totalBytes/1048576)+" MB",copied,totalBytes);
   }
   Report(1,"Loading Starlit QoL Toolkit","Verifying the new game copy…");
   foreach(string mod in mods){
    string output=Path.Combine(app,"src/renderer/ui",mod);
    Require(!entries.ContainsKey("src/renderer/ui/"+mod),"Game has its own "+mod);
    Directory.CreateDirectory(Path.GetDirectoryName(output));
    File.WriteAllBytes(output,Resource(mod));
   }
   // sideload.js starts the game from Steam's archive and serves these files in place of the originals.
   var patched=checkedFiles.Keys.Where(k=>k.StartsWith("src/renderer/")).ToArray();
   foreach(string key in patched){
    string output=Path.Combine(app,key);
    Directory.CreateDirectory(Path.GetDirectoryName(output));
    File.WriteAllBytes(output,checkedFiles[key]);
   }
   var package=Json.Deserialize<D>(Utf.GetString(checkedFiles["package.json"]));
   package["main"]="sideload.js";
   File.WriteAllText(Path.Combine(app,"package.json"),Json.Serialize(package));
   File.WriteAllText(Path.Combine(app,"sideload.json"),Json.Serialize(new D{
    {"archive",archive},{"files",patched.Concat(mods.Select(n=>"src/renderer/ui/"+n)).ToArray()}}));
   File.WriteAllBytes(Path.Combine(app,"sideload.js"),Resource("sideload.js"));
   File.WriteAllText(Path.Combine(stage,"inventory.txt"),Inventory(stage));
   File.WriteAllText(Path.Combine(stage,"ready.txt"),tag);

   return launch;
  }
 }
 static string Quote(string arg){
  var b=new StringBuilder("\"");int slashes=0;
  foreach(char c in arg){
   if(c=='\\'){slashes++;continue;}
   b.Append('\\',c=='"'?2*slashes+1:slashes).Append(c);slashes=0;
  }
  return b.Append('\\',slashes*2).Append('"').ToString();
 }
 [STAThread] static int Main(string[] args){
  Application.EnableVisualStyles();
  bool test=args.Length==3&&args[0]=="--prepare-only";
  try{
   if(args.Length==0){Setup();return 0;}
   string original=Path.GetFullPath(args[test?1:0]);
   Require(Path.GetFileName(original)==Game&&File.Exists(original),"Expected Steam to supply the original game path. Check %command%.");
   if(test){Prepare(original,args[2]);return 0;}
   return Play(original,args);
  }catch(Exception e){
   if(test)File.WriteAllText(Path.Combine(args[2],"error.log"),e.ToString());
   else MessageBox.Show(e.Message,Title);
   return 1;
  }
 }
}


