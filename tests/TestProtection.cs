using System;
using System.IO;
using System.Linq;
using System.Text;
partial class Launcher {
 public static int TestMain(){
  Require(!ConfirmationComplete(0)&&!ConfirmationComplete(1999)&&ConfirmationComplete(2000),"Confirmation timing");
  var visibility=new VisibleInterval();
  Require(!visibility.Update(0,false)&&!visibility.Update(4000,false),"Hidden window accrued time");
  Require(!visibility.Update(4100,true)&&!visibility.Update(5900,true),"Early close");
  Require(!visibility.Update(6000,false)&&visibility.Duration==0,"Occlusion reset");
  Require(!visibility.Update(6100,true)&&!visibility.Update(8099,true)&&visibility.Update(8100,true),"Two seconds after reveal");
  var pt=ExitLocation(new System.Drawing.Rectangle(-1920,-80,1920,1040),new System.Drawing.Size(590,329));
  Require(pt.X==-1255&&pt.Y==275,"Left monitor center");
  pt=ExitLocation(new System.Drawing.Rectangle(1920,40,2560,1400),new System.Drawing.Size(590,329));
  Require(pt.X==2905&&pt.Y==575,"Right monitor center");
  Console.WriteLine("PASS 2s visibility, interruption, negative and offset monitor coordinates");
  int waiting=0;
  Require(WaitUntilClosed(()=>waiting<3,ms=>waiting++)&&waiting==3,"Late renderer");
  waiting=0;
  Require(!WaitUntilClosed(()=>true,ms=>waiting+=ms)&&waiting==15000,"Exit timeout");
  Require(WaitUntilClosed(()=>false,ms=>{throw new Exception("Unexpected pause");}),"Clean exit");
  Console.WriteLine("PASS late child processes, normal shutdown and timeout");
  Store=Directory.CreateDirectory(Path.Combine(Path.GetTempPath(),"FormationTest-"+Guid.NewGuid().ToString("N"))).FullName;
  Roaming=Path.Combine(Store,"mock");
  Require(StartupScreen().Primary,"First startup should prefer primary");
  foreach(var screen in System.Windows.Forms.Screen.AllScreens){
   RememberDisplay(screen.DeviceName);
   RememberDisplay(null);
   Require(StartupScreen().DeviceName==screen.DeviceName,"Remember game display");
   var box=screen.WorkingArea;
   var pos=ExitLocation(box,new System.Drawing.Size(W,H));
   Console.WriteLine("PASS startup target "+screen.DeviceName+" at "+pos);
  }
  RememberDisplay("disconnected");Require(StartupScreen().Primary,"Unplugged monitor fallback");
  string owner="76561198000000000";
  string dir=Directory.CreateDirectory(Path.Combine(Roaming,Roots[0],"steam",owner)).FullName;
  var id=Profiles().FirstOrDefault();Require(id==null,"Unknown save");
  string file=Path.Combine(dir,"save.json");
  FinishSession("unused",()=>false,ms=>{});
  Require(noProfile&&current.Detail.Contains("No save"),"Missing profile status");
  for(int n=0;n<12;n++){
    File.WriteAllText(file,"{\"saveVersion\":5,\"steamOwnerId\":\""+owner+"\",\"units\":{\"u\":{\"constellation\":"+n+"}}}");
    BackupAll();
  }
  BackupAll();id=Profiles().Single();
  var backups=Path.Combine(Backups,id);
  Require(Snapshots(backups).Count()==10,"Retention failure");
  var snap=Snapshots(backups).Last();var raw=File.ReadAllText(snap);
  Restore(snap);Require(File.ReadAllText(file)==raw,"Restore failed");
  File.WriteAllText(file,"{oops");
  bool refused=false;try{BackupAll();}catch{refused=true;}
  Require(refused,"Invalid snapshot");
  Restore(snap);Require(File.ReadAllText(file)==raw,"Corrupt source recovery");
  refused=false;try{Validate(Utf.GetBytes(raw),Roots[0]+"_76561198000000001");}catch{refused=true;}
  Require(refused,"Owner mismatch");
  File.AppendAllText(snap," ");
  refused=false;try{Restore(snap);}catch{refused=true;}
  Require(refused,"Tampered backup");
  foreach(char c in "abcd"){
   var tag=new string(c,20);
   var folder=Directory.CreateDirectory(Path.Combine(Store,tag)).FullName;
   var ui=Directory.CreateDirectory(Path.Combine(folder,"resources/app/src/renderer/ui")).FullName;
   File.WriteAllText(Path.Combine(ui,"optimizer.mjs"),"test");
   File.WriteAllText(Path.Combine(folder,Game),"mock");
   File.WriteAllText(Path.Combine(folder,"ready.txt"),tag);
   if(c!='b')File.WriteAllText(Path.Combine(folder,"inventory.txt"),Inventory(folder));
   if(c=='a')File.WriteAllText(Path.Combine(folder,"extra.txt"),"unowned");
  }
  var active=Path.Combine(Store,new string('d',20),Game);
  var stale=Path.Combine(Store,new string('c',20));
  var saveBefore=Snapshots(backups).First();
  File.WriteAllText(file,raw+"  ");
  waiting=0;
  FinishSession(active,()=>true,ms=>waiting+=ms);
  Require(waiting==15000&&current.Index==0&&Snapshots(backups).First()==saveBefore&&Directory.Exists(stale),"Timeout did not defer cleanup");
  skipCleanup=true;
  FinishSession(active,()=>false,ms=>{});
  Require(current.Detail.Contains("created and verified"),"New backup confirmation");
  Require(current.Index==3&&Directory.Exists(stale)&&Snapshots(backups).First()!=saveBefore,"Safe Mode backup");
  skipCleanup=false;
  waiting=0;
  FinishSession(active,()=>waiting<2,ms=>waiting++);
  Require(current.Detail.Contains("up to date"),"Unchanged backup confirmation");
  Require(current.Index==3&&current.Fraction==1&&waiting==2&&!backupFailed,"Shutdown did not complete");
  Require(!Directory.Exists(stale)&&File.Exists(active)&&Directory.Exists(Path.Combine(Store,new string('b',20)))&&Directory.Exists(Path.Combine(Store,new string('a',20))),"Cleanup scope");
  File.WriteAllText(file,"{broken");
  FinishSession(active,()=>false,ms=>{});
  Require(backupFailed&&current.Detail.Contains("failed"),"Backup failure status");
  Console.WriteLine("PASS confirmation timing and backup statuses");
  Console.WriteLine("PASS deferred exit, Safe Mode backup, normal cleanup and completion");
  Require(File.Exists(file)&&Directory.Exists(backups),"Profile protection");
  Console.WriteLine("PASS 10 snapshots, deduplication, restore, recovery, owner and hash checks, scoped cleanup");
  return 0;
 }
}
class TestProgram {public static int Main(){return Launcher.TestMain();}}
