using System;
using System.IO;
using System.IO.Compression;
using System.Linq;
using System.Threading.Tasks;
using D=System.Collections.Generic.Dictionary<string,object>;
// Runs against made-up releases in a temporary folder. args: the "new launcher", which only writes down how it was started.
partial class Launcher {
 static byte[] Zip(byte[] program,string entry="FormationOptimizer/FormationOptimizer.exe"){
  using(var b=new MemoryStream()){
   using(var z=new ZipArchive(b,ZipArchiveMode.Create,true))using(var s=z.CreateEntry(entry).Open())s.Write(program,0,program.Length);
   return b.ToArray();
  }
 }
 static void Publish(string tag,byte[] zip,string digest=null,string url=null){
  string address=url??Project+"download/"+tag+"/"+Package;
  var feed=Utf.GetBytes(Json.Serialize(new D{{"tag_name",tag},{"assets",new object[]{
   new D{{"name","SHA256SUMS.txt"},{"digest","sha256:0"},{"browser_download_url","x"}},
   new D{{"name",Package},{"digest",digest??"sha256:"+Digest(zip)},{"browser_download_url",address}}}}}));
  fetch=(u,limit)=>{if(u==Feed)return feed;Require(u==address,"Unexpected request "+u);return zip;};
 }
 static string Fails(Action act){try{act();}catch(Exception e){return e.Message;}throw new Exception("Expected a failure");}
 public static int UpdateMain(string[] args){
  Store=Directory.CreateDirectory(Path.Combine(Path.GetTempPath(),"UpdateTest-"+Guid.NewGuid().ToString("N"))).FullName;
  try{
   var fresh=File.ReadAllBytes(args[0]);var good=Zip(fresh);
   Current=new System.Version("1.2.2.0");
   Publish("v1.2.2",good);Require(FindUpdate()==null,"Same version");
   Publish("v1.2.1",good);Require(FindUpdate()==null,"Never goes back");
   Publish("v9.9.9",good,"sha256:"+new string('0',64));Require(Fails(()=>FindUpdate()).Contains("checksum"),"Checksum");
   Publish("v9.9.9",good,"");Require(Fails(()=>FindUpdate()).Contains("no checksum"),"Missing checksum");
   Publish("v9.9.9",good,null,"https://example.com/"+Package);Require(Fails(()=>FindUpdate()).Contains("address"),"Other address");
   Publish("v9.9.8",good);Require(Fails(()=>FindUpdate()).Contains("different version"),"Version inside the zip");
   Publish("v9.9.9",Zip(fresh,"../FormationOptimizer.exe"));Fails(()=>FindUpdate());
   Require(!SafeForOnce(),"No Safe Mode");
   File.WriteAllText(Safe,"Abnormal exit");Require(SafeForOnce(),"Once after a crash");
   File.WriteAllText(Safe,"Launch error");Require(SafeForOnce(),"Once after a failed start");
   File.WriteAllText(Safe,Version);Require(!SafeForOnce(),"Chosen by the player");File.Delete(Safe);
   Console.WriteLine("PASS update check: same, older, checksum, address, version and zip contents");

   string folder=Directory.CreateDirectory(Path.Combine(Store,"my launcher")).FullName,target=Path.Combine(folder,"FormationOptimizer.exe"),previous=Path.Combine(folder,"FormationOptimizer.previous.exe");
   File.WriteAllText(target,"old");
   Publish("v9.9.9",good);var update=FindUpdate();Require(update.Number.ToString()=="9.9.9","Found");
   Install(update,target,ms=>{});
   Require(Digest(File.ReadAllBytes(target))==Digest(fresh)&&File.ReadAllText(previous)=="old"&&!File.Exists(target+".new"),"Installed, old one kept");
   using(var child=StartLauncher(target,@"C:\Some Games\Game \ x\game.exe",new[]{"--a b","c\"d",@"e\"})){
    Require(child.WaitForExit(20000)&&child.ExitCode==7,"New launcher started");
   }
   Require(File.ReadAllText(Path.Combine(folder,"started.txt"))=="C:\\Some Games\\Game \\ x\\game.exe|--a b|c\"d|e\\","Arguments arrive unchanged");
   File.WriteAllText(target,"old");Install(update,target,ms=>{});
   Require(File.ReadAllText(previous)=="old","Replaces the earlier copy");
   Console.WriteLine("PASS update: installs, keeps the old version and starts the new one with the same arguments");

   File.WriteAllText(target,"old");
   Fails(()=>Install(update,target,ms=>File.Delete(target)));
   Require(File.ReadAllText(target)=="old","Old version is back after an antivirus removal");
   update=FindUpdate();Require(update.File==null&&update.Error!=null,"Not tried again");
   Publish("v9.9.10",good);Require(Fails(()=>FindUpdate()).Contains("different version"),"A later release is tried again");
   File.Delete(Blocked);Publish("v9.9.9",good);update=FindUpdate();File.WriteAllText(update.File,"changed");
   Fails(()=>Install(update,target,ms=>{}));Require(File.ReadAllText(target)=="old","Changed download is refused");
   update=FindUpdate();
   using(File.Open(target,FileMode.Open,FileAccess.Read,FileShare.Read))Fails(()=>Install(update,target,ms=>{}));
   Require(File.ReadAllText(target)=="old","Locked launcher stays");
   Console.WriteLine("PASS update: removed, changed or locked files leave the old version in place");

   Require(Outdated("Game interface has changed: x")&&!Outdated("Need 400 MB free on the cache drive."),"Reasons");
   updating=null;Require(OutdatedMessage().Contains("updates are off"),"Off");
   updating=Task.FromResult<Update>(null);Require(OutdatedMessage().Contains("no new version"),"None yet");
   updating=Task.FromResult(new Update{Error="offline"});Require(OutdatedMessage().Contains("Could not check"),"Offline");
   updating=Task.FromResult(new Update{Number=new System.Version("9.9.9"),Error="x"});Require(OutdatedMessage().Contains("9.9.9"),"Blocked");
   Require(ContinueInUpdate("game",new string[0],0)==null,"No update, no restart");
   File.WriteAllText(UpdatesOff,"");StartUpdateCheck();Require(updating==null,"Switched off");File.Delete(UpdatesOff);
   var slow=new TaskCompletionSource<Update>();updating=slow.Task;var clock=System.Diagnostics.Stopwatch.StartNew();
   Require(ContinueInUpdate("game",new string[0],300)==null&&clock.ElapsedMilliseconds<2000&&!tried,"A slow check does not hold up the game");
   fetch=(u,limit)=>{throw new System.Net.WebException("offline");};StartUpdateCheck();Require(FinishedUpdate(5000).Error=="offline","Offline check");
   Current=new System.Version("1.2.3.0");
   Require(!FirstStart(false)&&FirstStart(true),"New and existing players");
   File.WriteAllText(LastVersion,"1.2.2");Require(FirstStart(true),"Updated");
   File.WriteAllText(LastVersion,"1.2.3");Require(!FirstStart(true),"Only once");
   File.WriteAllText(LastVersion,"1.3.0");Require(!FirstStart(true),"Not after going back");
   Console.WriteLine("PASS update messages, first start, switched off and offline");
   return 0;
  }finally{Directory.Delete(Store,true);}
 }
}
static class UpdateProgram {static int Main(string[] a){try{return Launcher.UpdateMain(a);}catch(Exception e){Console.WriteLine(e);return 1;}}}
