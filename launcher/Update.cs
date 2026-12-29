using System;
using System.IO;
using System.IO.Compression;
using System.Linq;
using System.Net;
using System.Reflection;
using System.Diagnostics;
using System.Security.Cryptography;
using System.Threading;
using System.Threading.Tasks;
using D=System.Collections.Generic.Dictionary<string,object>;

// Keeps the launcher itself up to date. A new version is taken from the project's own
// GitHub releases only, and has to match the checksum GitHub lists for it.
partial class Launcher {
 const string Project="https://github.com/VincentPS/starlit-formation-optimizer/releases/";
 const string Feed="https://api.github.com/repos/VincentPS/starlit-formation-optimizer/releases/latest";
 const string Package="FormationOptimizer-Windows-x64.zip";
 static string UpdatesOff{get{return Path.Combine(Store,"updates-off.txt");}}
 static string LastVersion{get{return Path.Combine(Store,"last-version.txt");}}
 // True on the first start of a newer version, also when it was replaced by hand. Not for new players.
 static bool FirstStart(bool used){
  System.Version last=null;
  if(File.Exists(LastVersion))System.Version.TryParse(File.ReadAllText(LastVersion).Trim(),out last);
  return last==null?used:Comparable(Current)>Comparable(last);
 }
 static string UpdateDir{get{return Path.Combine(Store,"Update");}}
 static string Blocked{get{return Path.Combine(UpdateDir,"blocked.txt");}}
 static System.Version Current=Assembly.GetExecutingAssembly().GetName().Version;
 static Func<string,int,byte[]> fetch=Download;
 static Task<Update> updating;
 static bool tried;
 sealed class Update{public System.Version Number;public string File,Hash,Error;}

 static byte[] Download(string url,int limit){
  // The compiler on Windows targets an older default without TLS 1.2.
  ServicePointManager.SecurityProtocol|=SecurityProtocolType.Tls12;
  var request=(HttpWebRequest)WebRequest.Create(url);
  request.UserAgent="FormationOptimizer/"+Current.ToString(3);
  request.Timeout=request.ReadWriteTimeout=8000;
  using(var response=request.GetResponse())
  using(var source=response.GetResponseStream())
  using(var result=new MemoryStream()){
   var part=new byte[16384];int n;
   while((n=source.Read(part,0,part.Length))>0){
    result.Write(part,0,n);
    Require(result.Length<=limit,"Update is too large.");
   }
   return result.ToArray();
  }
 }
 static System.Version Comparable(System.Version v){return new System.Version(v.Major,v.Minor,Math.Max(0,v.Build));}
 static void StartUpdateCheck(){
  updating=File.Exists(UpdatesOff)?null:Task.Run(()=>{
   try{return FindUpdate();}
   catch(Exception e){Log("Update check: "+e.Message);return new Update{Error=e.Message};}
  });
 }
 // Returns null when this version is the latest one.
 static Update FindUpdate(){
  var release=Json.Deserialize<D>(Utf.GetString(fetch(Feed,1000000)));
  System.Version number;
  Require(System.Version.TryParse(Convert.ToString(release["tag_name"]).TrimStart('v'),out number),"Unknown release version.");
  number=Comparable(number);
  if(number<=Comparable(Current))return null;
  if(File.Exists(Blocked)&&File.ReadAllText(Blocked)==number.ToString())
   return new Update{Number=number,Error="This version could not be installed earlier."};
  var asset=((System.Collections.IEnumerable)release["assets"]).Cast<D>().Single(a=>(string)a["name"]==Package);
  string url=(string)asset["browser_download_url"],digest=Convert.ToString(asset["digest"]);
  Require(url.StartsWith(Project+"download/",StringComparison.Ordinal),"Unexpected download address.");
  Require(digest.StartsWith("sha256:"),"The release has no checksum.");
  var zip=fetch(url,20000000);
  Require(Digest(zip)==digest.Substring(7),"The download does not match its checksum.");
  Directory.CreateDirectory(UpdateDir);
  Require(Plain(UpdateDir),"Linked update folder.");
  string staged=Path.Combine(UpdateDir,"FormationOptimizer.exe");
  byte[] program;
  using(var archive=new ZipArchive(new MemoryStream(zip),ZipArchiveMode.Read))
  using(var source=archive.Entries.Single(x=>x.FullName=="FormationOptimizer/FormationOptimizer.exe").Open())
  using(var copy=new MemoryStream()){source.CopyTo(copy);program=copy.ToArray();}
  File.WriteAllBytes(staged,program);
  var name=AssemblyName.GetAssemblyName(staged);
  Require(name.Name=="FormationOptimizer"&&Comparable(name.Version)==number,"The download is a different version.");
  Log("Update "+number+" downloaded and checked.");
  return new Update{Number=number,File=staged,Hash=Digest(program)};
 }
 static bool Same(string file,string hash){
  try{return File.Exists(file)&&Digest(File.ReadAllBytes(file))==hash;}
  catch(IOException){return false;}
  catch(UnauthorizedAccessException){return false;}
 }
 // Windows allows renaming a program that is running. The old one stays next to the new one.
 static void Install(Update update,string target,Action<int> pause){
  string next=target+".new",previous=Path.ChangeExtension(target,".previous.exe");
  Require(Same(update.File,update.Hash),"The downloaded update is gone or changed.");
  File.Copy(update.File,next,true);
  if(File.Exists(previous))File.Delete(previous);
  File.Move(target,previous);
  try{
   File.Move(next,target);
   // Some antivirus programs remove a new file shortly after it appears.
   pause(1500);
   Require(Same(target,update.Hash),"The new version was removed or changed.");
  }catch{
   PutBack(target,previous,update);
   throw;
  }
  Log("Updated to "+update.Number);
 }
 static void PutBack(string target,string previous,Update update){
  File.WriteAllText(Blocked,update.Number.ToString());
  File.Copy(previous,target,true);
  Log("Update "+update.Number+" undone. The earlier version is back.");
 }
 static Update FinishedUpdate(int wait){
  return updating!=null&&updating.Wait(wait)?updating.Result:null;
 }
 static void UpdateAfterExit(){
  try{
   var update=FinishedUpdate(3000);
   if(tried||update==null||update.File==null)return;
   var before=current;
   Report(3,"Installing version "+update.Number,"Almost done…");
   try{Install(update,Self,Thread.Sleep);}
   catch{current=before;throw;}
   // This window stays for two seconds, unlike the one at startup.
   Report(3,"Updated to version "+update.Number,backupFailed?"Local backup failed. See launcher diagnostics.":"You get the new version the next time you play.",1,1);
  }catch(Exception e){Log("Update skipped: "+e.Message);}
 }
 static bool Outdated(string reason){
  return new[]{"Game interface has changed","Unsupported combat interface","Unsupported game version","Simulator changed","Steam API changed","Startup changed","Game has its own"}.Any(x=>reason.StartsWith(x,StringComparison.Ordinal));
 }
 // Installs a newer version, if there is one, and lets it start the game.
 static Process ContinueInUpdate(string original,string[] args,int wait){
  if(updating==null||tried)return null;
  Report(0,"Looking for updates","This only takes a moment");
  try{
   var update=FinishedUpdate(wait);
   if(update==null||update.File==null)return null;
   tried=true;
   Report(0,"Installing version "+update.Number,"The game starts right after this");
   Install(update,Self,Thread.Sleep);
   try{return StartLauncher(Self,original,args);}
   catch{PutBack(Self,Path.ChangeExtension(Self,".previous.exe"),update);throw;}
  }catch(Exception e){Log("Update skipped: "+e.Message);return null;}
 }
 static Process StartLauncher(string launcher,string original,string[] args){
  return Process.Start(new ProcessStartInfo(launcher,string.Join(" ",new[]{original}.Concat(args).Select(Quote))){
   WorkingDirectory=Path.GetDirectoryName(launcher),UseShellExecute=false});
 }
 static string OutdatedMessage(){
  if(updating==null)return "The game was updated and the mod doesn't fit anymore. Automatic updates are off. Look for a new version at:\n"+Project+"latest";
  var update=updating.IsCompleted?updating.Result:new Update();
  if(update==null)return "The game was updated and the mod doesn't fit anymore. There is no new version of the mod yet. The launcher installs it as soon as it is out.";
  if(update.Number!=null)return "The game was updated. Version "+update.Number+" of the mod is out, but could not be installed. Download it at:\n"+Project+"latest";
  return "The game was updated and the mod doesn't fit anymore. Could not check for a new version. Look for one at:\n"+Project+"latest";
 }
}
