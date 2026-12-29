"""Test the updater with made-up releases. Never contacts GitHub."""
from pathlib import Path
import subprocess
import tempfile

ROOT = Path(__file__).resolve().parents[1]
CSC = r"C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe"
STUB = '''[assembly: System.Reflection.AssemblyVersion("9.9.9.0")]
static class P { static int Main(string[] a) {
 System.IO.File.WriteAllText(System.IO.Path.Combine(System.AppDomain.CurrentDomain.BaseDirectory, "started.txt"), string.Join("|", a));
 return 7; } }'''

with tempfile.TemporaryDirectory() as d:
    folder = Path(d)
    (folder / "stub").mkdir()
    (folder / "Stub.cs").write_text(STUB)
    new = folder / "stub/FormationOptimizer.exe"
    subprocess.run([CSC, "/nologo", "/out:" + str(new), folder / "Stub.cs"], check=True)
    exe = folder / "TestUpdate.exe"
    libraries = ["System.Web.Extensions", "System.Windows.Forms", "System.Drawing", "System.IO.Compression"]
    subprocess.run([
        CSC, "/nologo", "/main:UpdateProgram", "/platform:x64", *[f"/r:{x}.dll" for x in libraries], "/out:" + str(exe),
        *[ROOT / "launcher" / (x + ".cs") for x in ("Launcher", "Loading", "Manager", "Protection", "Update")],
        ROOT / "tests/TestUpdate.cs",
    ], check=True)
    subprocess.run([exe, new], check=True)
