"""Run isolated tests only. Never open Steam or a player profile."""
from pathlib import Path
import subprocess
import sys

tests = Path(__file__).resolve().parent
for path in sorted(tests.glob("test-*.mjs")):
    if path.name != "test-pins.mjs":
        subprocess.run(["node", path], check=True)
for name in ("test-rc.py", "test-update.py"):
    subprocess.run([sys.executable, tests / name], check=True)
