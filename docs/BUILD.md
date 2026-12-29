# Build and test on Windows x64

Players can download the [Windows release](https://github.com/VincentPS/starlit-formation-optimizer/releases/tag/v1.0.0). These steps are for reviewing or changing the mod.

## Verify the download

Download the ZIP and SHA256SUMS.txt from the same GitHub release. In PowerShell, open the download directory and run:

```powershell
Get-FileHash -Algorithm SHA256 .\FormationOptimizer-Windows-x64.zip
Get-Content .\SHA256SUMS.txt
```

Compare the two hash values. A matching hash checks file integrity. The launcher is unsigned.

## Compile from source

Use Python 3.10 or later, Node.js 22.23 or later for tests, and Windows with .NET Framework 4.8 and the 64-bit Framework C# compiler. No npm or pip dependencies are required. Run from the repository root:

```powershell
python tests/run.py
python build.py
```

The build produces `dist/FormationOptimizer-Windows-x64.zip` and `dist/SHA256SUMS.txt`. Compilation does not require the game. Use a fresh checkout for release builds. The compiler can produce different hashes for separate builds.

## Project map

| Path | Purpose |
| --- | --- |
| [launcher](../launcher) | Windows launcher, progress UI, cache management and profile snapshots |
| [mod](../mod) | JavaScript modules and styles for the in-game controls |
| [patches](../patches) | Text anchors and edits applied locally to matching game builds |
| [tests](../tests) | Synthetic board tests, mock UI tests and isolated profile fixtures |
| [build.py](../build.py) | Explicit resource list and two-file Windows distribution |

## Optional game-dependent check

Run this with the path to your own installation:

```powershell
node tests/test-pins.mjs "C:\Program Files (x86)\Steam\steamapps\common\Idle Kawaiipedia\resources\app.asar"
```

This unpacks the game's JavaScript to a temporary folder, removes it afterwards and exercises the actual pinboard rules using test items. Never commit the prepared directory, player data or original assets. The README screenshots are the only images that show the game. The optional TestLoading.cs renderer produces local preview images, which are excluded from distribution.

## Release checks

Players get a published release automatically, so test it first. The release tag has to match `AssemblyVersion` in `launcher/Launcher.cs`, otherwise the launcher refuses the update.

After testing on a new game version, update the "mod tested on" badge and the version under "Before you start" in the README.

Build in a clean checkout, run the tests and verify preparation against an installed copy. Confirm the ZIP contains only the launcher and player guide. Test normal startup, a formation preview and cancellation, pinboard preview, save backups, Safe Mode and uninstall on a disposable profile before calling a release stable. Compatibility can change with each game patch.
