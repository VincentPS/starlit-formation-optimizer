using System;
using System.IO;
using System.Text;
using System.Diagnostics;
using System.Linq;
using System.Collections.Generic;
using System.Text.RegularExpressions;
using System.Windows.Forms;
using D=System.Collections.Generic.Dictionary<string,object>;

partial class Launcher {
 static string Version{get{return Current.ToString(3);}}
 static string Store=Home, Roaming=Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData);
 static string Backups{get{return Path.Combine(Store,"Backups");}}
 static string Safe{get{return Path.Combine(Store,"safe-mode.txt");}}
 // After a crash the mod is off for one start only. Turned on by the player, Safe Mode stays on.
 static bool SafeForOnce(){
  if(!File.Exists(Safe))return false;
  string reason=File.ReadAllText(Safe).Trim();
  return reason=="Abnormal exit"||reason=="Launch error";
 }
 static string LogPath{get{return Path.Combine(Store,"launcher.log");}}
 static bool WaitUntilClosed(Func<bool> running,Action<int> pause){
  for(int n=0;n<60;n++){
   if(!running())return true;
   pause(250);
  }
  return !running();
 }
 static bool Running(){return Process.GetProcessesByName(Path.GetFileNameWithoutExtension(Game)).Length!=0;}
 static void Log(string text){
  try{
   Directory.CreateDirectory(Store);
   if(File.Exists(LogPath)&&new FileInfo(LogPath).Length>524288)File.Copy(LogPath,LogPath+".previous",true);
   if(File.Exists(LogPath)&&new FileInfo(LogPath).Length>524288)File.WriteAllText(LogPath,"");
   File.AppendAllText(LogPath,DateTime.Now.ToString("s")+"  "+text.Replace(Environment.UserName,"[user]")+Environment.NewLine);
  }catch{}
 }
 static bool Plain(string path){return (File.GetAttributes(path)&FileAttributes.ReparsePoint)==0;}
 static readonly string[] Roots={"idle-encyclopedia-game","starlit-archive-idle-collector","Starlit Archive - Idle Collector"};
 static string SavePath(string profile){
  string[] parts=profile.Split('_');
  Require(parts.Length==2&&Roots.Contains(parts[0])&&Regex.IsMatch(parts[1],@"^(local|\d{15,20})$"),"Unknown profile.");
  var dir=Path.Combine(Roaming,parts[0]);
  Require(Directory.Exists(dir)&&Plain(dir),"Missing profile root.");
  if(parts[1]!="local"){
   dir=Path.Combine(dir,"steam");Require(Plain(dir),"Linked profile.");
   dir=Path.Combine(dir,parts[1]);Require(Plain(dir),"Linked account.");
  }
  return Path.Combine(dir,"save.json");
 }
 static IEnumerable<string> Profiles(){
  foreach(var name in Roots){
   var dir=Path.Combine(Roaming,name);
   if(!Directory.Exists(dir)||!Plain(dir))continue;
   if(File.Exists(Path.Combine(dir,"save.json")))yield return name+"_local";
   var steam=Path.Combine(dir,"steam");
   if(!Directory.Exists(steam)||!Plain(steam))continue;
   foreach(string account in Directory.GetDirectories(steam)){
    string id=Path.GetFileName(account);
    if(Regex.IsMatch(id,@"^\d{15,20}$")&&Plain(account)&&File.Exists(Path.Combine(account,"save.json")))yield return name+"_"+id;
   }
  }
 }
 static bool Numeric(object value){return (value is int||value is long||value is decimal||value is double)&&Convert.ToDouble(value)>=0&&!double.IsInfinity(Convert.ToDouble(value));}
 static int Validate(byte[] raw,string profile){
  D s=Json.Deserialize<D>(Utf.GetString(raw).TrimStart('\uFEFF'));
  Require(s!=null&&s.ContainsKey("saveVersion")&&Numeric(s["saveVersion"])&&s.ContainsKey("units")&&s["units"] is D,"Invalid save structure.");
  var units=(D)s["units"];Require(units.Count>0,"Empty unit data.");
  string owner=s.ContainsKey("steamOwnerId")?Convert.ToString(s["steamOwnerId"]):"";
  if(!profile.EndsWith("_local"))Require(owner==profile.Split('_')[1],"Save belongs to a different Steam account.");
  foreach(object value in units.Values){
   var u=value as D;
   Require(u!=null&&u.ContainsKey("constellation"),"Invalid unit.");
   foreach(var key in new[]{"constellation","mana","favoriteSeconds","favoriteSecondsRemainder"})
    if(u.ContainsKey(key))Require(Numeric(u[key]),"Invalid unit value.");
   if(u.ContainsKey("permanentItemUses"))Require(u["permanentItemUses"] is D&&((D)u["permanentItemUses"]).Values.All(Numeric),"Invalid upgrade.");
  }
  if(s.ContainsKey("itemInventory"))Require(s["itemInventory"] is D&&((D)s["itemInventory"]).Values.All(Numeric),"Invalid inventory.");
  return Convert.ToInt32(s["saveVersion"]);
 }
 static IEnumerable<string> Snapshots(string dir){
  if(!Directory.Exists(dir))return Enumerable.Empty<string>();
  Require(Plain(dir),"Linked backup folder.");
  return Directory.GetFiles(dir,"*.json").Where(f=>Plain(f)&&Regex.IsMatch(Path.GetFileName(f),@"^\d{21}-[a-f0-9]{64}\.json$")).OrderByDescending(f=>Path.GetFileName(f));
 }
 static byte[] Verified(string path,string profile){
  var raw=File.ReadAllBytes(path);
  Require(Path.GetFileName(path).EndsWith("-"+Digest(raw)+".json"),"Backup checksum mismatch.");
  Validate(raw,profile);return raw;
 }
 static bool Snapshot(string id){
  string path=SavePath(id);
  Require(Plain(path),"Linked save.");
  byte[] bytes=File.ReadAllBytes(path);
  Validate(bytes,id);
  string dir=Path.Combine(Backups,id);
  Directory.CreateDirectory(Backups);Require(Plain(Backups),"Linked backup folder.");
  Directory.CreateDirectory(dir);
  var hash=Digest(bytes);
  var existing=Snapshots(dir).FirstOrDefault();
  if(existing!=null&&existing.EndsWith("-"+hash+".json")&&Digest(File.ReadAllBytes(existing))==hash)return false;
  var file=Path.Combine(dir,DateTime.UtcNow.ToString("yyyyMMddHHmmssfffffff")+"-"+hash+".json");
  File.WriteAllBytes(file+".part",bytes);File.Move(file+".part",file);
  Verified(file,id);
  foreach(string old in Snapshots(dir).Skip(10).ToArray())File.Delete(old);
  Log("Saved verified profile snapshot.");
  return true;
 }
 static int BackupAll(){
  int count=0,created=0;
  foreach(string profile in Profiles()){count++;if(Snapshot(profile))created++;}
  return count==0?-1:created;
 }
 static void Restore(string file){
  var dir=Path.GetDirectoryName(Path.GetFullPath(file));
  var id=Path.GetFileName(dir);
  Require(dir==Path.Combine(Backups,id)&&Snapshots(dir).Contains(file),"Select a launcher backup.");
  var data=Verified(file,id);string path=SavePath(id);
  Require(!Running(),"Close the game first.");
  bool exists=File.Exists(path);
  byte[] previous=null;
  if(exists){
   Require(Plain(path),"Linked save.");
   previous=File.ReadAllBytes(path);
   int schema;
   try{schema=Validate(previous,id);}
   catch{schema=-1;}
   Require(schema<0||schema==Validate(data,id),"Save versions differ. Restore cancelled.");
   if(schema>=0)Snapshot(id);
   else File.WriteAllBytes(Path.Combine(dir,"recovery-"+Guid.NewGuid().ToString("N")+".bak"),previous);
  }
  var tmp=path+"."+Guid.NewGuid().ToString("N")+".tmp";
  File.WriteAllBytes(tmp,data);
  Require(!Running()&&Digest(File.ReadAllBytes(tmp))==Digest(data),"Restore interrupted.");
  if(exists){
   Require(Digest(previous)==Digest(File.ReadAllBytes(path)),"Save changed. Try again.");
   File.Replace(tmp,path,null);
  }else File.Move(tmp,path);
  Require(Digest(File.ReadAllBytes(path))==Digest(data),"Restore verification failed.");
  Log("Restore verified.");
 }
 static bool Owned(string folder){
  var id=Path.GetFileName(folder);
  if(!Regex.IsMatch(id,"^[0-9a-f]{20}$")||!Plain(folder))return false;
  string marker=Path.Combine(folder,"ready.txt");
  return File.Exists(marker)&&Plain(marker)&&File.ReadAllText(marker)==id&&File.Exists(Path.Combine(folder,Game))&&File.Exists(Path.Combine(folder,"resources/app/src/renderer/ui/optimizer.mjs"));
 }
 static void Inspect(string path,List<string> names){
  foreach(string file in Directory.EnumerateFileSystemEntries(path)){
   Require(Plain(file),"Linked cache entry.");
   if(Directory.Exists(file))Inspect(file,names);
   else{
    Require(!Path.GetFileName(file).StartsWith("save.json",StringComparison.OrdinalIgnoreCase),"Save file inside cache.");
    names.Add(file.Substring(pathBase.Length+1));
   }
  }
 }
 static string pathBase;
 static string Inventory(string folder){return Inventory(folder,new List<string>());}
 static string Inventory(string folder,List<string> names){
  pathBase=folder;
  Inspect(folder,names);
  return Digest(Utf.GetBytes(string.Join("\n",names.Where(x=>x!="ready.txt"&&x!="inventory.txt").OrderBy(x=>x,StringComparer.Ordinal))));
 }
 static int Cleanup(string keep,bool manual){
  if(Running()||!Directory.Exists(Store)||!Plain(Store))return 0;
  int removed=0;
  foreach(string folder in Directory.GetDirectories(Store)){
   if(string.Equals(folder,keep,StringComparison.OrdinalIgnoreCase)||!Owned(folder))continue;
   var index=Path.Combine(folder,"inventory.txt");
   try{
    if(!File.Exists(index))continue;
    var files=new List<string>();
    Report(2,"Checking an old game copy","Verifying its file list before removal…");
    var current=Inventory(folder,files);
    if(File.Exists(index)&&File.ReadAllText(index)!=current){Log("Skipped modified cache.");continue;}
    if(Running())break;
    // Only delete the files we inspected. Preserve anything added during cleanup.
    FilesProgress(2,"Removing old game files",0,files.Count);
    var dirs=Directory.GetDirectories(folder,"*",SearchOption.AllDirectories);
    if(dirs.Any(path=>!Plain(path)))continue;
    int count=0;
    foreach(string file in files.OrderBy(k=>k=="ready.txt"?2:k=="inventory.txt"?1:0)){
     string full=Path.Combine(folder,file);
     Require(Plain(full),"Linked file detected during cleanup.");
     File.Delete(full);
     FilesProgress(2,"Removing old game files",++count,files.Count);
    }
    Report(2,"Finishing cleanup","Removing empty folders…");
    foreach(string dir in dirs.OrderByDescending(x=>x.Length))Directory.Delete(dir,false);
    Directory.Delete(folder,false);removed++;
   }catch(Exception e){Log("Cleanup skipped: "+e.Message);}
  }
  Log("Caches removed: "+removed);return removed;
 }
}
