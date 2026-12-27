# Formation Optimizer for Starlit Archive

**Free, unofficial Windows mod for Starlit Archive: Idle Collector.** Pick a carry, compare formations and preview the estimated DPS difference before moving anyone. Calculations run locally.

**[Download the Windows x64 ZIP](https://github.com/VincentPS/starlit-formation-optimizer/releases/download/v1.0.0-rc.26/FormationOptimizer-Windows-x64.zip)** · [Release notes and checksums](https://github.com/VincentPS/starlit-formation-optimizer/releases/tag/v1.0.0-rc.26) · [Player guide](docs/INSTALL.txt)

> [!IMPORTANT]
> **Back up your save before installing.** The mod uses your real Steam profile. Game updates can break mods. The game developer does not maintain or support this project. Report problems in [this repository](https://github.com/VincentPS/starlit-formation-optimizer/issues).

## Before you start

- Windows x64, .NET Framework 4.8 and your own Steam installation of [Starlit Archive](https://store.steampowered.com/app/4433840/). RC26 was checked against game **1.1.3**.
- Allow about **8 GB** on the drive containing `%LOCALAPPDATA%`. Updates can temporarily need space for two copies. [Why the local copy exists](docs/ARCHITECTURE.md).
- Close the game. Press **Win + R** and open `%APPDATA%`. Look for `idle-encyclopedia-game`, `starlit-archive-idle-collector` or `Starlit Archive - Idle Collector`. Your `save.json` may be inside a Steam account subfolder. Copy the full profile folder somewhere safe outside the launcher cache. When in doubt, back up all matching folders.
- The release is **unsigned**. You can [verify the ZIP or build from source](docs/BUILD.md).

## Install in Steam

1. Download **FormationOptimizer-Windows-x64.zip** above. GitHub's green Code button downloads the developer source.
2. Extract the ZIP to a permanent folder outside Steam, for example `C:\Games\FormationOptimizer`.
3. Open **FormationOptimizer.exe** and click **Copy launch option**.
4. In your Steam Library, right-click **Starlit Archive → Properties → General → Launch Options**. Save any existing options elsewhere. Paste the copied line into the empty field. Keep the quotes and `%command%`. For the example folder it looks like this:

   ```text
   "C:\Games\FormationOptimizer\FormationOptimizer.exe" %command%
   ```

5. Close the setup window. Start with **Play** in Steam. The first launch prepares a local copy.
6. Open **Formation** on the regular board and look for **✦ Deep Optimize**. Raid formations are excluded.

## Try your first build

Choose **From current → Balanced → 1 run → Deep Optimize**. Leave **Turbo** on. Compare the final estimates, then choose **Preview formation**. **Undo** reverts the draft. **Use this formation** applies the changes to your real save.

| What you want | Where to go |
| --- | --- |
| Boost one character or two | Select a portrait and choose Focus DPS or Dual Carry. |
| Fix wasted arrows with minimal changes | Choose Zero Waste. It keeps occupied cells fixed. |
| Build two-way buff connections | Choose Mutual Links. The score weighs both directions. |
| Tune priorities yourself | Choose Custom and adjust the weights and DPS safeguards. |
| Compare actual battle damage | Start from your active formation and choose Validate live in the results. |
| Rearrange pins and stickers | Open Pinboard → Builder → Preview build. Apply build saves changes. |
| Find an opponent | Select up to three targets next to Skip. Search repeats normal skips. Repeat resumes after battles. Stop ends the loop. Skipped battles forfeit rewards. |

Estimates can differ from live damage. **Use anyway** lets you preview a rejected candidate with a DPS warning. The search cannot guarantee the best possible layout. See the [full guide](docs/INSTALL.txt) for the 23 goals and live validation.

## Updating

Close the game and launcher. Replace the old launcher with the newer release at the same path. Steam updates the original game. The launcher checks compatibility on the next launch.

## Troubleshooting

| Symptom | What to do |
| --- | --- |
| Steam cannot find the launcher | Clear Launch Options. Reopen the extracted EXE and copy the correct line. |
| Game opens without the mod | Check **Safe Mode**. If a patch is incompatible, play the original game and check Releases for an update. |
| Launch looks stuck | Check the progress window. Open the launcher directly and use **Open diagnostics**. |
| Insufficient storage | Close the game and use **Clear game copies**. Leave room for the next launch. |
| Incomplete copy after interruption | See [Cache recovery](docs/ARCHITECTURE.md#cache-recovery). |
| Need to undo a saved change | Close the game and exit Steam. Open the launcher → **Browse backups** → identify the right account and timestamp → **Restore backup**. Check any Steam Cloud conflict carefully. |

The launcher keeps up to **10 changed snapshots per profile** in `%LOCALAPPDATA%\StarlitFormationOptimizer\Backups`. Keep your independent backup as well.

## Disable or uninstall

**Disable immediately:** remove the launcher line from Steam Launch Options. Restore any options you saved earlier. Steam will run the original game directly.

**Uninstall:** disable first, close the game, then run **FormationOptimizer.exe → Uninstall**. Close the launcher and remove its extracted folder. Backups and logs remain under `%LOCALAPPDATA%\StarlitFormationOptimizer`. Changes you already applied to your save persist.

## Sharing and support

Keep this mod free and clearly labeled unofficial. No adult content. Never distribute game files. The developer's conditions may change. The repository contains mod code and integration rules. Players supply the game locally.

[Build and test](docs/BUILD.md) · [How the local copy works](docs/ARCHITECTURE.md) · [Report a problem](https://github.com/VincentPS/starlit-formation-optimizer/issues/new/choose)
