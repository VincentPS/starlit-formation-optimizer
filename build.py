"""Build the Windows release from an explicit list of mod-owned files."""
from pathlib import Path
import hashlib
import os
import subprocess
import zipfile

ROOT = Path(__file__).resolve().parent
DIST = ROOT / "dist"
RESOURCES = """
optimizer-ui.mjs optimizer.mjs live-ui.mjs live-dps.mjs optimizer.css
achievements.mjs goals.mjs goal-ui.mjs goals.css encounter.mjs encounter.css
pin-builder.mjs pin-plan.mjs pin-builder.css sideload.js
seal-farm.mjs seal-farm.css numbers.mjs update-note.mjs auto-solo.mjs
share-code.mjs upgrades.mjs tools-ui.mjs battle-pool.mjs battle-worker.mjs signature-reach.mjs group-search.mjs
""".split()


def main():
    DIST.mkdir(exist_ok=True)
    compiler = Path(os.environ["WINDIR"]) / "Microsoft.NET/Framework64/v4.0.30319/csc.exe"
    if not compiler.exists():
        raise SystemExit("Install Microsoft .NET Framework 4.8 on Windows x64.")
    exe = DIST / "FormationOptimizer.exe"
    inputs = [ROOT / "mod" / name for name in RESOURCES]
    inputs += [ROOT / "patches" / name for name in ("integration.json", "telemetry.json")]
    subprocess.run([
        compiler, "/nologo", "/target:winexe", "/platform:x64", "/optimize+",
        "/r:System.Web.Extensions.dll", "/r:System.Windows.Forms.dll", "/r:System.Drawing.dll",
        "/r:System.IO.Compression.dll",
        "/out:" + str(exe), *[f"/resource:{p},{p.name}" for p in inputs],
        *[ROOT / "launcher" / (name + ".cs") for name in ("Launcher", "Loading", "Manager", "Protection", "Update")],
    ], cwd=ROOT, check=True)
    archive = DIST / "FormationOptimizer-Windows-x64.zip"
    with zipfile.ZipFile(archive, "w", zipfile.ZIP_DEFLATED) as z:
        z.write(exe, "FormationOptimizer/FormationOptimizer.exe")
        z.write(ROOT / "docs/INSTALL.txt", "FormationOptimizer/README.txt")
    digest = hashlib.sha256(archive.read_bytes()).hexdigest()
    (DIST / "SHA256SUMS.txt").write_text(f"{digest}  {archive.name}\n", encoding="ascii")
    print(archive, digest)


if __name__ == "__main__":
    main()
