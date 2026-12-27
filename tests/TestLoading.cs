using System;
using System.Drawing;
using System.IO;
using System.Drawing.Imaging;
partial class Launcher {
 static Bitmap sampleArt;
 public static void CheckLoading(string[] args){
  if(args.Length>0){sampleArt=Face(args[0]);Require(sampleArt!=null,"Missing portrait");}
  Report(0,"Checking save backups","Keeping the latest ten snapshots per profile");
  Require(current.Fraction<0,"Missing indeterminate state");
  Sample("save");
  Report(1,"Preparing game files","12,760 / 21,020 files    ·    4,712 / 7,864 MiB",4712,7864);
  Require(current.Fraction>.59&&current.Fraction<.6,"Wrong byte progress");
  Sample("prepare");
  Report(1,"Checking cached game files","Reusing your existing installation copy…");Sample("cached");
  FilesProgress(2,"Removing old game files",16384,21020);
  Require(current.Fraction>.77&&current.Fraction<.79,"Wrong file progress");
  Sample("cleanup");
  FilesProgress(2,"Removing old game files",21020,21020);
  Require(current.Fraction==1,"Missing completion");
  Report(3,"Starting Starlit Archive","Waiting for the game window…");
  Sample("launch");
  exiting=true;
  Report(0,"Waiting for the game to close","Waiting for remaining processes · up to 15 seconds");
  Sample("exit-wait");
  Report(1,"Checking save backups","Saving a new snapshot if your progress changed…");
  Sample("exit-backup");
  FilesProgress(2,"Removing old game files",16384,21020);
  Sample("exit-cleanup");
  Report(3,"Game closed successfully","Local backup created and verified. Returning to Steam…",1,1);
  Sample("exit-done");
  exiting=false;
  Console.WriteLine("PASS loading states and offline renders");
 }
 static void Sample(string name){
  using(var image=new Bitmap(W,H))
  using(var g=Graphics.FromImage(image)){
   PaintLoading(g,current,17.35,sampleArt,true);
   image.Save(name+".png",ImageFormat.Png);
  }
 }
}
class TestLoading {public static void Main(string[] args){Launcher.CheckLoading(args);}}
