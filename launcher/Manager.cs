using System;
using System.IO;
using System.Linq;
using System.Diagnostics;
using System.Drawing;
using System.Windows.Forms;

partial class Launcher {
 static void Setup(){
  Directory.CreateDirectory(Store);
  var f=new Form{Text=Title+"  "+Version,ClientSize=new Size(650,476),StartPosition=FormStartPosition.CenterScreen,MaximizeBox=false,FormBorderStyle=FormBorderStyle.FixedDialog,Font=new Font("Segoe UI",10),AutoScaleMode=AutoScaleMode.Font};
  Action<string,int> label=(text,y)=>f.Controls.Add(new Label{Text=text,Left=20,Top=y,Width=610,Height=46});
  Action<string,int,int,Action> add=(text,x,y,act)=>{
   var b=new Button{Text=text,Left=x,Top=y,Width=194,Height=36};
   b.Click+=(sender,eventArgs)=>{try{act();}catch(Exception e){Log(e.Message);MessageBox.Show(e.Message,Title);}};
   f.Controls.Add(b);
  };
  var status=new Label{Top=0,Left=0,Width=650,Height=52,BackColor=Color.FromArgb(29,31,71),ForeColor=Color.White,TextAlign=ContentAlignment.MiddleLeft};
  f.Controls.Add(status);
  var safe=new CheckBox{Left=20,Top=196,Width=610,Height=26,Checked=File.Exists(Safe),Text="Safe Mode   ·   Start the original game, without the mod, until you turn this off"};
  Action refresh=()=>status.Text="     "+Version+"     |     "+(File.Exists(Safe)?"Safe Mode":"Mod enabled")+"     |     "+Directory.GetDirectories(Store).Count(Owned)+" game copies     |     "+(Running()?"Game running":"Game closed");
  refresh();
  label("In Steam, open Starlit Archive → Properties → General → Launch Options.\nKeep a copy of existing options. Paste this line and start with Play.",66);
  var line=new TextBox{ReadOnly=true,Left=20,Top=116,Width=610,Text="\""+Self+"\" %command%"};
  f.Controls.Add(line);
  add("Copy launch option",20,154,()=>{Clipboard.SetText(line.Text);line.SelectAll();line.Focus();});
  add("Open diagnostics",228,154,()=>{Log("Diagnostics opened.");Process.Start("notepad.exe",Quote(LogPath));});
  add("Clear game copies",436,154,()=>{
   Require(!Running(),"Close the game first.");
   if(MessageBox.Show("Remove verified, indexed game copies? The next launch will rebuild the cache. Backups stay in place.",Title,MessageBoxButtons.YesNo)!=DialogResult.Yes)return;
   MessageBox.Show("Removed "+Cleanup(null,true)+" game copies.",Title);refresh();
  });
  safe.CheckedChanged+=(sender,eventArgs)=>{
   try{if(safe.Checked)File.WriteAllText(Safe,Version);else if(File.Exists(Safe))File.Delete(Safe);refresh();}
   catch(Exception e){MessageBox.Show(e.Message,Title);}
  };
  f.Controls.Add(safe);
  var updates=new CheckBox{Left=20,Top=222,Width=610,Height=26,Checked=!File.Exists(UpdatesOff),Text="Automatic updates   ·   Install new versions from GitHub when you start the game"};
  updates.CheckedChanged+=(sender,eventArgs)=>{
   try{if(!updates.Checked)File.WriteAllText(UpdatesOff,Version);else if(File.Exists(UpdatesOff))File.Delete(UpdatesOff);}
   catch(Exception e){MessageBox.Show(e.Message,Title);}
  };
  f.Controls.Add(updates);
  label("Save protection   ·   Keeps the last ten changed snapshots per profile.\nRestore only while the game and Steam are closed.",250);
  add("Back up now",20,300,()=>{Require(!Running(),"Close the game first.");Require(Profiles().Any(),"No save found.");BackupAll();MessageBox.Show("Current profiles are backed up.",Title);});
  add("Browse backups",228,300,()=>{Directory.CreateDirectory(Backups);Process.Start("explorer.exe",Quote(Backups));});
  add("Restore backup…",436,300,()=>{
   Require(!Running()&&!Process.GetProcessesByName("steam").Any(),"Close Steam and the game first.");
   using(var picker=new OpenFileDialog{InitialDirectory=Backups,Filter="Save snapshot|*.json",RestoreDirectory=true}){
    if(picker.ShowDialog()!=DialogResult.OK)return;
    if(MessageBox.Show("Replace the save for "+Path.GetFileName(Path.GetDirectoryName(picker.FileName))+" with the snapshot from "+File.GetLastWriteTime(picker.FileName)+"?\nThe current save will be backed up first.",Title,MessageBoxButtons.YesNo,MessageBoxIcon.Warning,MessageBoxDefaultButton.Button2)!=DialogResult.Yes)return;
    Restore(picker.FileName);MessageBox.Show("Restore verified. Check the timestamps if Steam Cloud asks which save to use.",Title);
   }
  });
  label("To uninstall, remove the launch option in Steam first. The button below disables the mod and removes generated copies. Your saves and backups stay in place.",354);
  add("Uninstall…",20,414,()=>{
   Require(!Running(),"Close the game first.");
   if(MessageBox.Show("Have you removed the launch option in Steam? Continue to disable the mod and clear its game copies.",Title,MessageBoxButtons.YesNo,MessageBoxIcon.Question,MessageBoxDefaultButton.Button2)!=DialogResult.Yes)return;
   safe.Checked=true;Cleanup(null,true);refresh();MessageBox.Show("Close this window and delete the extracted launcher folder. Backups are retained.",Title);
  });
  add("Open data folder",228,414,()=>Process.Start("explorer.exe",Quote(Store)));
  add("Close",436,414,()=>f.Close());
  Application.Run(f);
 }
 static string fallbackMessage;
 static string PrepareLaunch(string original){
  fallbackMessage=null;
  Directory.CreateDirectory(Store);
  Require(!Running(),"The game is already running.");
  try{BackupAll();}catch(Exception e){Log("Backup failed: "+e.Message);throw new IOException("Backup failed. Game launch stopped to protect the save.\n"+e.Message);}
  string program=original;
  if(!File.Exists(Safe)){
   Report(1,"Checking the Steam installation","Reading game version and optimizer files…");
   try{program=Prepare(original,Store);}
   catch(Exception e){Log("Original fallback: "+e.Message);fallbackMessage=e.Message;}
  }
  if(program!=original){
   // Retry missed cleanup only after a complete, validated cache is available.
   Report(2,"Checking older copies","Keeping the current game and save backups");
   try{Cleanup(Path.GetDirectoryName(program),false);}
   catch(Exception e){Log("Startup cleanup skipped: "+e.Message);}
  }
  return program;
 }
 static int Play(string original,string[] args){
  string program;
  int result;
  using(var child=LaunchWithProgress(original,args.Skip(1).ToArray(),out program)){
   // A newer launcher has taken over, including the backup afterwards.
   if(replaced){child.WaitForExit();return child.ExitCode;}
   TrackGameUntilExit(child);result=child.ExitCode;
  }
  Log("Exit "+result);
  ShutdownWithProgress(original,program,result);
  if(result!=0&&program!=original){File.WriteAllText(Safe,"Abnormal exit");MessageBox.Show("The game exited unexpectedly. The next start is without the mod. After that it is back.",Title);}
  return result;
 }
}

