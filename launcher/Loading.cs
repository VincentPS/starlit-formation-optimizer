using System.IO;
using System;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Text;
using System.Globalization;
using System.Threading.Tasks;
using System.Windows.Forms;

partial class Launcher {
 sealed class Stage {
  public readonly int Index;
  public readonly string Name, Detail;
  public readonly double Fraction;
  public Stage(int index,string name,string detail,long done,long total){
   Index=index;Name=name;Detail=detail;
   Fraction=total>0?Math.Min(1,Math.Max(0,done/(double)total)):-1;
  }
 }
 static volatile Stage current;
 static void Report(int index,string title,string detail="",long done=0,long total=0){
  current=new Stage(index,title,detail,done,total);
 }
 static string Num(long n){return n.ToString("N0",CultureInfo.InvariantCulture);}
 static void FilesProgress(int step,string title,long done,long total){
  if(done==total||done%64==0)Report(step,title,Num(done)+" / "+Num(total)+" files",done,total);
 }

 const int W=590,H=329;
 static readonly Rectangle MinRect=new Rectangle(408,266,159,42);
 static readonly Color Ink=Color.FromArgb(36,29,73),Gold=Color.FromArgb(255,223,146);
 static GraphicsPath Round(RectangleF r,float radius){
  var p=new GraphicsPath();float d=2*radius;
  p.AddArc(r.Left,r.Top,d,d,180,90);p.AddArc(r.Right-d,r.Top,d,d,270,90);
  p.AddArc(r.Right-d,r.Bottom-d,d,d,0,90);p.AddArc(r.Left,r.Bottom-d,d,d,90,90);
  p.CloseFigure();return p;
 }
 // Only read a local portrait. The installer contains no game images.
 static Bitmap Face(string exe){
  try{
   var archive=Path.Combine(Path.GetDirectoryName(exe),"resources","app.asar");
   using(var stream=File.OpenRead(archive))
   using(var br=new BinaryReader(stream)){
    if(br.ReadUInt32()!=4)return null;
    long start=8L+br.ReadUInt32();br.ReadUInt32();int length=br.ReadInt32();
    if(length<1||length>30000000||start<16+length)return null;
    var header=Utf.GetString(br.ReadBytes(length));
    const string key="\"rare3_47\":{\"files\":{\"keyart.png\":";
    int pos=header.IndexOf(key,StringComparison.Ordinal);
    if(pos<0)return null;
    int a=pos+key.Length,b=a,depth=0;
    do{
     if(header[b]=='{')depth++;else if(header[b]=='}')depth--;
     b++;
    }while(depth>0&&b<header.Length&&b-a<4096);
    var info=new System.Web.Script.Serialization.JavaScriptSerializer().Deserialize<System.Collections.Generic.Dictionary<string,object>>(header.Substring(a,b-a));
    int size=Convert.ToInt32(info["size"]);
    long offset=Convert.ToInt64(info["offset"]);
    if(size<1||size>8000000||offset<0||offset>stream.Length-start-size)return null;
    stream.Position=start+offset;
    byte[] data=br.ReadBytes(size);
    var integrity=(System.Collections.Generic.Dictionary<string,object>)info["integrity"];
    if(Digest(data)!=(string)integrity["hash"])return null;
    using(var ms=new MemoryStream(data))
    using(var art=Image.FromStream(ms)){
     var result=new Bitmap(192,114);
     using(var g=Graphics.FromImage(result)){
      g.InterpolationMode=InterpolationMode.HighQualityBicubic;
      g.PixelOffsetMode=PixelOffsetMode.HighQuality;
      float width=art.Width*.85f;
      g.DrawImage(art,new Rectangle(0,0,192,114),art.Width*.075f,art.Height*.215f,width,width*114/192,GraphicsUnit.Pixel);
     }
     return result;
    }
   }
  }catch(Exception){return null;}
 }
 static void Spark(Graphics g,float x,float y,float r,Color color){
  float d=r*.27f;
  using(var brush=new SolidBrush(color))g.FillPolygon(brush,new[]{
   new PointF(x,y-r),new PointF(x+d,y-d),new PointF(x+r,y),new PointF(x+d,y+d),
   new PointF(x,y+r),new PointF(x-d,y+d),new PointF(x-r,y),new PointF(x-d,y-d)});
 }
 static void Letter(Graphics g,string text,int size,Color color,int x,int y,int width,bool heavy=false,bool right=false){
  using(var font=new Font(heavy?"Segoe UI":"Segoe UI Semibold",size,heavy?FontStyle.Bold:FontStyle.Regular,GraphicsUnit.Pixel))
  using(var ink=new SolidBrush(color))
  using(var format=new StringFormat(StringFormat.GenericTypographic){Alignment=right?StringAlignment.Far:StringAlignment.Near,FormatFlags=StringFormatFlags.NoWrap,Trimming=StringTrimming.EllipsisCharacter})
   g.DrawString(text,font,ink,new RectangleF(x,y,width,size*2+5),format);
 }
 static void MinimizeArt(Graphics g,bool hover,bool pressed,bool focussed){
  g.SmoothingMode=SmoothingMode.AntiAlias;g.TextRenderingHint=TextRenderingHint.AntiAliasGridFit;
  var r=new RectangleF(.5f,.5f,MinRect.Width-1,MinRect.Height-1);
  using(var path=Round(r,5))
  using(var paint=new LinearGradientBrush(r,Color.White,Color.White,22f))
  using(var pen=new Pen(focussed?Gold:Color.FromArgb(255,241,205),focussed?2:1)){
   paint.InterpolationColors=new ColorBlend{Colors=new[]{Color.FromArgb(255,228,170),Color.FromArgb(255,207,199),Color.FromArgb(208,202,255)},Positions=new[]{0f,.44f,1f}};
   g.FillPath(paint,path);
   if(hover||pressed)using(var tint=new SolidBrush(pressed?Color.FromArgb(35,Ink):Color.FromArgb(40,Color.White)))g.FillPath(tint,path);
   g.DrawPath(pen,path);
  }
  Spark(g,28,21,8,Ink);
  Letter(g,"Minimize",17,Ink,45,9,108,true);
 }
 sealed class MiniButton:Button{
  bool pressed,hover;
  public MiniButton(){
   Bounds=MinRect;AccessibleName="Minimize";Cursor=Cursors.Hand;
   SetStyle(ControlStyles.UserPaint|ControlStyles.OptimizedDoubleBuffer|ControlStyles.AllPaintingInWmPaint,true);
  }
  protected override void OnPaint(PaintEventArgs e){e.Graphics.Clear(Color.FromArgb(19,22,51));MinimizeArt(e.Graphics,hover,pressed,Focused&&ShowFocusCues);}
  protected override void OnMouseEnter(EventArgs e){base.OnMouseEnter(e);hover=true;Invalidate();}
  protected override void OnMouseLeave(EventArgs e){base.OnMouseLeave(e);hover=pressed=false;Invalidate();}
  protected override void OnMouseDown(MouseEventArgs e){base.OnMouseDown(e);pressed=true;Invalidate();}
  protected override void OnMouseUp(MouseEventArgs e){base.OnMouseUp(e);pressed=false;Invalidate();}
 }
 static readonly string[] Steps={"Save","Game files","Cleanup","Launch"};
 static readonly string[] ExitSteps={"Game","Backup","Cleanup","Done"};
 static volatile bool exiting,backupFailed,skipCleanup,noProfile;
 static readonly int[] StepX={23,159,316,465};
 static void DrawSteps(Graphics g,Stage s){
  var labels=exiting?ExitSteps:Steps;
  for(int i=0;i<labels.Length;i++){
   int x=StepX[i];
   bool skipped=exiting?(i==1&&(backupFailed||noProfile)||i==2&&skipCleanup):s.Index==3&&s.Name=="Starting the original game"&&(i==1||i==2);
   bool done=exiting&&s.Index==3&&i==3;
   Color c=i==s.Index&&!done?Gold:(done||i<s.Index)&&!skipped?Color.FromArgb(140,237,221):Color.FromArgb(168,175,209);
   if(i==s.Index&&!done)Spark(g,x+7,124,8,c);
   else using(var p=new Pen(c,1.5f)){
    if(skipped)g.DrawLine(p,x+2,124,x+12,124);
    else if(i<s.Index||done)g.DrawLines(p,new[]{new Point(x+1,124),new Point(x+5,128),new Point(x+13,119)});
    else g.DrawEllipse(p,x+3,120,8,8);
   }
   Letter(g,labels[i],14,c,x+21,114,104,i==s.Index);
  }
 }
 static void PaintLoading(Graphics g,Stage s,double elapsed,Bitmap portrait,bool preview=false){
  g.SmoothingMode=SmoothingMode.AntiAlias;
  g.TextRenderingHint=TextRenderingHint.AntiAliasGridFit;
  g.InterpolationMode=InterpolationMode.HighQualityBicubic;
  Color muted=Color.FromArgb(200,206,233),bright=Color.FromArgb(246,246,255);
  using(var frame=Round(new RectangleF(.6f,.6f,W-1.3f,H-1.3f),10))
  using(var background=new LinearGradientBrush(new Rectangle(0,0,W,H),Color.FromArgb(28,32,68),Color.FromArgb(16,18,45),40f))
  using(var header=new LinearGradientBrush(new Rectangle(0,0,W,94),Color.FromArgb(55,52,102),Color.FromArgb(26,30,71),14f))
  using(var border=new Pen(Color.FromArgb(173,171,221)))
  using(var divider=new Pen(Color.FromArgb(100,99,144))){
   var state=g.Save();
   g.SetClip(frame);
   g.FillRectangle(background,0,0,W,H);g.FillRectangle(header,0,0,W,94);
   g.DrawLine(divider,0,94,W,94);
   g.Restore(state);g.DrawPath(border,frame);
  }
  var art=new Rectangle(23,19,96,57);
  using(var path=Round(art,4))
  using(var outline=new Pen(Color.FromArgb(238,232,218))){
   var state=g.Save();g.SetClip(path);
   if(portrait!=null)g.DrawImage(portrait,art);
   else{g.FillRectangle(Brushes.MidnightBlue,art);Spark(g,71,47,20,Gold);Spark(g,90,33,6,bright);}
   g.Restore(state);g.DrawPath(outline,path);
  }
  Letter(g,"Starlit QoL Toolkit",14,muted,135,22,290);
  Letter(g,exiting?"Closing Starlit Archive":"Starlit Archive",25,bright,135,39,360,true);
  Letter(g,Version,13,muted,450,37,116,false,true);
  DrawSteps(g,s);
  var lower=g.Save();
  g.TranslateTransform(0,37);
  Letter(g,s.Name,18,bright,23,117,470,true);
  if(s.Fraction>=0)Letter(g,Math.Floor(100*s.Fraction)+"%",16,Gold,500,119,67,true,true);
  var track=new RectangleF(23,159,544,8);
  using(var path=Round(track,4))
  using(var line=new Pen(Color.FromArgb(135,134,148)))
  using(var paint=new SolidBrush(Gold)){
   var state=g.Save();g.SetClip(path);
   using(var bar=new SolidBrush(Color.FromArgb(59,59,61)))g.FillRectangle(bar,track);
   if(s.Fraction<0)g.FillRectangle(paint,23+(float)(219*(1-Math.Cos(elapsed*3))),159,106,8);
   else g.FillRectangle(paint,23,159,(float)(544*s.Fraction),8);
   g.Restore(state);g.DrawPath(line,path);
  }
  Letter(g,s.Detail,15,muted,23,181,544,true);
  using(var line=new Pen(Color.FromArgb(58,62,99)))g.DrawLine(line,23,215,567,215);
  Letter(g,"Elapsed",14,muted,23,240,64);
  Letter(g,TimeSpan.FromSeconds(elapsed).ToString(@"mm\:ss"),15,bright,86,239,90,true);
  g.Restore(lower);
  if(preview){var state=g.Save();g.TranslateTransform(MinRect.X,MinRect.Y);MinimizeArt(g,false,false,false);g.Restore(state);}
 }
 sealed class LoadingWindow:Form {
  readonly Stopwatch elapsed;
  readonly Timer timer=new Timer{Interval=80};
  public bool Finished;
  readonly Bitmap portrait;
  public LoadingWindow(string original,Stopwatch clock=null){
   elapsed=clock??Stopwatch.StartNew();
   Text=exiting?"Closing Starlit Archive":Title;FormBorderStyle=FormBorderStyle.None;StartPosition=FormStartPosition.CenterScreen;
   ClientSize=new Size(W,H);
   using(var boundary=Round(new RectangleF(0,0,W,H),10))Region=new Region(boundary);
   portrait=Face(original);
   var mini=new MiniButton();
   mini.Click+=(o,e)=>WindowState=FormWindowState.Minimized;
   Controls.Add(mini);
   DoubleBuffered=true;BackColor=Color.FromArgb(25,27,65);
   timer.Tick+=(o,e)=>{if(AccessibleDescription!=current.Name)AccessibleDescription=current.Name;Invalidate();};
   timer.Start();
  }
  protected override void OnPaint(PaintEventArgs e){PaintLoading(e.Graphics,current,elapsed.Elapsed.TotalSeconds,portrait);}
  protected override void OnFormClosing(FormClosingEventArgs e){
   if(!Finished&&e.CloseReason==CloseReason.UserClosing){e.Cancel=true;WindowState=FormWindowState.Minimized;}
   base.OnFormClosing(e);
  }
  protected override void Dispose(bool disposing){if(disposing){timer.Dispose();if(portrait!=null)portrait.Dispose();}base.Dispose(disposing);}
 }
 static void FinishSession(string program,Func<bool> running,Action<int> pause){
  var time=Stopwatch.StartNew();
  int polls=0;
  bool closed=WaitUntilClosed(running,ms=>{
   if(polls++%4==0)Report(0,"Waiting for the game to close","Waiting for remaining processes · up to 15 seconds");
   pause(ms);
  });
  if(!closed){
   Log("Game processes still present after 15s; retrying backup and cleanup next launch.");
   Report(0,"Game processes still running","Backup and cleanup deferred until next launch.");
   return;
  }
  Log("Game processes closed after "+time.ElapsedMilliseconds+" ms");
  Report(1,"Checking save backups","Saving a new snapshot if your progress changed…");
  int saved=0;
  try{saved=BackupAll();noProfile=saved<0;}catch(Exception e){backupFailed=true;Log("Exit backup failed: "+e.Message);}
  Log("Exit backup check finished at "+time.ElapsedMilliseconds+" ms");
  if(!skipCleanup){
   Report(2,"Checking older copies","Keeping the current game and save backups");
   try{Cleanup(Path.GetDirectoryName(program),false);}
   catch(Exception e){skipCleanup=true;Log("Cleanup skipped: "+e.Message);}
  }
  var detail=backupFailed?"Local backup failed. See launcher diagnostics.":
   noProfile?"No save found. No backup created.":
   saved>0?"Local backup created and verified. Returning to Steam…":
   "Local backup verified and up to date. Returning to Steam…";
  Report(3,backupFailed||noProfile?"Session closed":"Game closed successfully",detail,1,1);
  Log(detail);
  Log("Shutdown finished after "+time.ElapsedMilliseconds+" ms");
 }
 static bool ConfirmationComplete(long milliseconds){return milliseconds>=2000;}
 sealed class VisibleInterval {
  long since=-1;
  public long Duration{get;private set;}
  public bool Update(long now,bool shown){
   if(!shown)since=-1;
   else if(since<0)since=now;
   Duration=since<0?0:now-since;
   return ConfirmationComplete(Duration);
  }
 }
 [System.Runtime.InteropServices.DllImport("user32.dll")] static extern bool IsIconic(IntPtr hwnd);
 [System.Runtime.InteropServices.DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr hwnd);
 [System.Runtime.InteropServices.DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
 [System.Runtime.InteropServices.DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr hwnd);
 [System.Runtime.InteropServices.DllImport("user32.dll")] static extern IntPtr WindowFromPoint(Point point);
 [System.Runtime.InteropServices.DllImport("user32.dll")] static extern IntPtr GetAncestor(IntPtr hwnd,uint flags);
 static string gameDisplay;
 static Rectangle gameScreenBounds;
 static void TrackGameUntilExit(Process child){
  // Keep the last non-minimized position even when the game hides its window on exit.
  do{
   try{
    child.Refresh();
    var handle=child.MainWindowHandle;
    if(handle==IntPtr.Zero||IsIconic(handle)||!IsWindowVisible(handle))continue;
    var display=Screen.FromHandle(handle);
    gameDisplay=display.DeviceName;
    gameScreenBounds=display.Bounds;
   }catch(InvalidOperationException){}
    catch(System.ComponentModel.Win32Exception){}
  }while(!child.WaitForExit(250));
  Log("Last game monitor: "+(gameDisplay??"unknown"));
  RememberDisplay(gameDisplay);
 }
 static string MonitorFile{get{return Path.Combine(Store,"last-monitor.txt");}}
 static void RememberDisplay(string name){
  if(string.IsNullOrEmpty(name))return;
  try{
   if(File.Exists(MonitorFile)&&!Plain(MonitorFile))return;
   File.WriteAllText(MonitorFile,name);
  }catch(Exception e){Log("Monitor setting could not be saved: "+e.Message);}
 }
 static string PreferredDisplay(){
  try{
   if(File.Exists(MonitorFile)&&Plain(MonitorFile)&&new FileInfo(MonitorFile).Length<256)
    return File.ReadAllText(MonitorFile).Trim();
  }catch(Exception e){Log("Monitor setting unavailable: "+e.Message);}
  return null;
 }
 static Screen StartupScreen(){
  string preferred=PreferredDisplay();
  foreach(var display in Screen.AllScreens)
   if(string.Equals(display.DeviceName,preferred,StringComparison.OrdinalIgnoreCase))return display;
  return Screen.PrimaryScreen;
 }
 static Screen ExitScreen(){
  foreach(var display in Screen.AllScreens)if(display.DeviceName==gameDisplay)return display;
  return gameScreenBounds.IsEmpty?Screen.PrimaryScreen:Screen.FromRectangle(gameScreenBounds);
 }
 static Point ExitLocation(Rectangle area,Size window){
  return new Point(area.Left+Math.Max(0,(area.Width-window.Width)/2),
                   area.Top+Math.Max(0,(area.Height-window.Height)/2));
 }
 static bool StatusVisible(LoadingWindow w){
  if(!w.Visible||w.WindowState==FormWindowState.Minimized||!IsWindowVisible(w.Handle))return false;
  // Verify the title, progress bar and backup line are in front, even if Steam
  // has keyboard focus. GA_ROOT treats child controls as part of this form.
  foreach(var p in ProbePoints){
   var top=WindowFromPoint(w.PointToScreen(p));
   if(top==IntPtr.Zero||GetAncestor(top,2)!=w.Handle)return false;
  }
  return true;
 }
 static readonly Point[] ProbePoints={new Point(220,52),new Point(70,164),
   new Point(295,200),new Point(55,228),new Point(295,228),new Point(500,228)};
 static void ShowExitInFront(LoadingWindow w,bool requestFocus){
  if(w.WindowState==FormWindowState.Minimized)return;
  var display=ExitScreen();
  w.Location=ExitLocation(display.WorkingArea,w.Size);
  w.TopMost=true;
  w.BringToFront();
  if(requestFocus){
   w.Activate();
   if(GetForegroundWindow()!=w.Handle)SetForegroundWindow(w.Handle);
  }
  w.Refresh();
 }
 static void ShutdownWithProgress(string original,string program,int result){
  exiting=true;
  backupFailed=noProfile=false;
  skipCleanup=program==original||result!=0;
  Report(0,"Waiting for the game to close","Checking remaining game processes…");
  var clock=Stopwatch.StartNew();
  var work=Task.Run(()=>{FinishSession(program,Running,System.Threading.Thread.Sleep);UpdateAfterExit();});
  try{
   using(var window=new LoadingWindow(original,clock))
   using(var check=new Timer{Interval=40}){
    window.StartPosition=FormStartPosition.Manual;
    window.Location=ExitLocation(ExitScreen().WorkingArea,window.Size);
    window.TopMost=true;
    var visible=new VisibleInterval();
    var finalClock=new Stopwatch();
    long nextRetry=400;
    bool focused=false;
    check.Tick+=(o,e)=>{
     focused|=GetForegroundWindow()==window.Handle;
     if(!work.IsCompleted)return;
     if(!finalClock.IsRunning){
      if(work.IsFaulted)Report(3,"Shutdown interrupted","Check launcher diagnostics.");
      ShowExitInFront(window,false);
      finalClock.Start();
     }
     long now=finalClock.ElapsedMilliseconds;
     bool minimized=window.WindowState==FormWindowState.Minimized;
     bool inFront=StatusVisible(window);
     bool complete=visible.Update(now,inFront);
     if(!complete&&!minimized&&now<12000){
      if(!inFront&&now>=nextRetry){
       // Reassert the window's stacking order without repeatedly stealing keyboard focus.
       ShowExitInFront(window,false);
       nextRetry=now+1000;
      }
      return;
     }
     check.Stop();
     string reason=complete?"confirmed":minimized?"minimized":"visibility timeout";
     Log("Shutdown status: "+reason+"; visible="+visible.Duration+" ms; foreground="+focused+
       "; monitor="+Screen.FromHandle(window.Handle).DeviceName+"; total="+now+" ms");
     window.Finished=true;window.Close();
    };
    window.Shown+=(o,e)=>{
     ShowExitInFront(window,true);
     focused=GetForegroundWindow()==window.Handle;
     Log("Shutdown window shown on "+Screen.FromHandle(window.Handle).DeviceName+"; foreground="+focused+"; topmost="+window.TopMost);
     check.Start();
    };
    window.ShowDialog();
   }
  }catch(Exception e){
   Log("Shutdown display unavailable: "+e.Message);
  }finally{
   try{work.GetAwaiter().GetResult();}
   finally{exiting=false;}
  }
  if(backupFailed)MessageBox.Show("Could not back up this session. Check launcher diagnostics.",Title);
 }
 // Only the interactive Steam entry point opens a window. The worker owns all file I/O.
 static bool replaced;
 static Process LaunchWithProgress(string original,string[] args,out string program){
  Report(0,"Checking save backups","Keeping the latest ten snapshots per profile");
  bool used=System.IO.File.Exists(LogPath);
  string selected=original;
  Exception failure=null;
  Process child=null;
  using(var window=new LoadingWindow(original)){
   var target=StartupScreen();
   window.StartPosition=FormStartPosition.Manual;
   window.Location=ExitLocation(target.WorkingArea,window.Size);
   window.Shown+=async (sender,ev)=>{
    Log("Startup window shown on "+Screen.FromHandle(window.Handle).DeviceName+"; target="+target.DeviceName);
    try{
     StartUpdateCheck();
     // A new version goes first, so nobody has to start twice. A slow connection does not hold up the game.
     child=await Task.Run(()=>Running()?null:ContinueInUpdate(original,args,2500));
     if(child!=null){replaced=true;return;}
     selected=await Task.Run(()=>PrepareLaunch(original));
     if(fallbackMessage!=null){
      child=await Task.Run(()=>ContinueInUpdate(original,args,20000));
      if(child!=null){replaced=true;return;}
      if(Outdated(fallbackMessage))fallbackMessage=OutdatedMessage();
      MessageBox.Show(window,"The mod could not be loaded. The original game will start.\n\n"+fallbackMessage,Title,MessageBoxButtons.OK,MessageBoxIcon.Warning);
     }
     var start=new ProcessStartInfo(selected,string.Join(" ",Array.ConvertAll(args,Quote))){
       WorkingDirectory=System.IO.Path.GetDirectoryName(selected),UseShellExecute=false};
     bool vanilla=selected==original;
     Report(3,vanilla?"Starting the original game":"Starting Starlit Archive",vanilla?(SafeForOnce()?"The game closed unexpectedly last time. The mod is back the next time you play.":"The mod is off."):"Waiting for the game window…");
     window.Refresh();
     Log(Version+" starting "+(vanilla?"original":"mod "+System.IO.Path.GetFileName(start.WorkingDirectory)));
     if(!vanilla){
      start.EnvironmentVariables["FORMATION_OPTIMIZER_VERSION"]=Version;
      if(System.IO.File.Exists(UpdatesOff))start.EnvironmentVariables["FORMATION_OPTIMIZER_UPDATES"]="off";
     }
     if(!vanilla&&FirstStart(used))start.EnvironmentVariables["FORMATION_OPTIMIZER_UPDATED"]=Version;
     try{child=Process.Start(start);}
     catch{if(!vanilla)System.IO.File.WriteAllText(Safe,"Launch error");throw;}
     if(!vanilla)System.IO.File.WriteAllText(LastVersion,Version);
     else if(SafeForOnce())System.IO.File.Delete(Safe);
     // Let the game take focus immediately. Never hold a user at a fixed delay.
     var watch=Stopwatch.StartNew();
     try{
      while(!child.HasExited&&watch.ElapsedMilliseconds<12000){
       child.Refresh();if(child.MainWindowHandle!=IntPtr.Zero)break;
       await Task.Delay(100);
      }
     }catch(InvalidOperationException){}catch(System.ComponentModel.Win32Exception){}
    }catch(Exception e){failure=e;}
    finally{window.Finished=true;window.Close();}
   };
   Application.Run(window);
  }
  program=selected;
  if(failure!=null)throw failure;
  Require(child!=null,"The game did not start.");
  return child;
 }
}
