from pathlib import Path
import tempfile,subprocess,os
os.chdir(Path(__file__).resolve().parents[1]/"launcher")
with tempfile.TemporaryDirectory() as d:
 p=Path(d)
 s=Path("Protection.cs").read_text(encoding="utf-8-sig")
 start=s.index(' static bool Running()')
 s=s[:start]+' static bool Running(){return false;}\n'+s[s.index(' static void Log(',start):]
 (p/'Fixture.cs').write_text(s,encoding="utf-8-sig")
 exe=p/'Test.exe'
 subprocess.run([r'C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe','/nologo','/main:TestProgram','/platform:x64','/r:System.Web.Extensions.dll','/r:System.Windows.Forms.dll','/r:System.Drawing.dll','/r:System.IO.Compression.dll','/out:'+str(exe),'Launcher.cs','Loading.cs','Manager.cs','Update.cs',str(p/'Fixture.cs'),str(Path('..','tests','TestProtection.cs').resolve())],check=True)
 subprocess.run([exe],check=True)
