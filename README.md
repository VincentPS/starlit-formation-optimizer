# Formation Optimizer for Starlit Archive

Unofficial, free sideloader and mod for [Starlit Archive: Idle Collector](https://store.steampowered.com/app/4433840/) on Windows.

It does two things:

- **It sideloads the mod.** The launcher makes its own copy of the game from your Steam install, adds the mod to that copy and starts it. Your Steam files are left alone, and you still press Play in Steam as usual.
- **It adds tools to the game.** A formation optimizer, a Pinboard Builder, live DPS checks and an opponent search.

**[Download for Windows x64](https://github.com/VincentPS/starlit-formation-optimizer/releases/download/v1.0.0-rc.26/FormationOptimizer-Windows-x64.zip)** | [Release notes](https://github.com/VincentPS/starlit-formation-optimizer/releases/tag/v1.0.0-rc.26) | [Full guide](docs/INSTALL.txt)

> [!IMPORTANT]
> **Back up your save first.** The mod plays on your real Steam profile. The game's developer doesn't support mods, and a game update can break this one. Report mod problems [here](https://github.com/VincentPS/starlit-formation-optimizer/issues), not to the developer.

## What it looks like

The portraits are replaced by a star in these images, because this repository contains no game artwork. On your PC, the launcher shows Kanade and the optimizer shows the character you picked.

### Starting the game

Press Play in Steam and the launcher backs up your save, prepares the modded copy and starts it. The first start after an update takes longer, because the game has to be copied again.

<img src="docs/images/launch.png" width="590" alt="Launcher window checking the cached game files before starting Starlit Archive">

### Formation optimizer

Pick a character and a goal, then click Deep Optimize on the Formation Board. You get your current formation next to the suggested one. Nothing is saved until you click **Use this formation**.

<img src="docs/images/compare.png" width="560" alt="Results window comparing the estimated DPS of the current and suggested formation">

There are 23 goals, including:

| Goal | What it does |
| --- | --- |
| Focus DPS | Boosts one character |
| Dual Carry | Boosts two characters, with a slider between them |
| Zero Waste | Fixes wasted arrows in as few moves as possible |
| Mutual Links | Looks for characters that buff each other |
| Custom | Uses your own weights and DPS limits |

DPS numbers are estimates from the game's own simulator, and it won't always find the best possible formation. **Validate live** measures real battles before and after the change.

### Pinboard Builder

Open **Pinboard > Builder** to have your pins and stickers placed for you. Choose one board or all of them, fill only the empty slots or rebuild everything, and aim for team DPS, one character or a balance. It tests up to three layouts and shows what changes before you apply one. You can undo the last build in the same session.

<img src="docs/images/pinboard.png" width="560" alt="Pinboard Builder with options for boards, placement, goal and character, filled with sample numbers">

### Opponent search

Pick up to three opponents next to Skip and click Search. It keeps skipping until one of them shows up. **Repeat** continues searching after each battle. You miss the rewards of the battles you skip.

### Closing the game

When you quit, the launcher backs up your save again if it changed and removes old game copies.

<img src="docs/images/exit.png" width="590" alt="Launcher window after closing the game, with the save backup verified">

## Before you start

- You need Windows x64, .NET Framework 4.8 and the game installed through Steam. RC26 was checked against game version **1.1.3**.
- Keep about **8 GB** free on the drive with `%LOCALAPPDATA%`, and twice that during a game update. [Here's why it needs a copy](docs/ARCHITECTURE.md).
- Back up your save. Close the game, press **Win + R** and open `%APPDATA%`. Copy the folder called `idle-encyclopedia-game`, `starlit-archive-idle-collector` or `Starlit Archive - Idle Collector` to a safe place. If you have more than one, copy them all.
- The launcher isn't signed, so Windows may warn you. You can [check the download or build it yourself](docs/BUILD.md).

## Install

1. Download **FormationOptimizer-Windows-x64.zip** with the link at the top. The green Code button only gives you the source.
2. Extract it to a folder where it can stay, outside Steam. For example `C:\Games\FormationOptimizer`.
3. Open **FormationOptimizer.exe** and click **Copy launch option**.
4. In Steam, right-click **Starlit Archive > Properties > General > Launch Options** and paste the line. If there was already something there, save it somewhere first. It should look like this:

   ```text
   "C:\Games\FormationOptimizer\FormationOptimizer.exe" %command%
   ```

5. Close the launcher window and press **Play** in Steam.
6. Open **Formation** on the regular board. Deep Optimize is in the bar there. It doesn't work on raid formations.

For a first try, use **From current**, **Balanced** and **1 run** with **Turbo** on.

**Updating:** close the game and replace the old launcher with the new one in the same folder. Steam keeps updating the game itself.

## Problems

| Problem | Try this |
| --- | --- |
| Steam can't find the launcher | Clear Launch Options, open the launcher and copy the line again. |
| The game starts without the mod | Check that **Safe Mode** is off. If a game update broke the mod, check Releases for a new version. |
| Starting seems stuck | Look at the progress window, or open the launcher and click **Open diagnostics**. |
| Not enough space | Close the game and click **Clear game copies**. |
| Incomplete cache error | Follow [Cache recovery](docs/ARCHITECTURE.md#cache-recovery). |
| You want your old save back | Close the game and Steam, open the launcher and click **Restore backup**. Check the account and date before you confirm. |

The launcher keeps the last 10 changed saves per profile in `%LOCALAPPDATA%\StarlitFormationOptimizer\Backups`. Keep your own backup too.

## Turn off or uninstall

To turn the mod off, remove the line from Launch Options in Steam. The original game starts again.

To uninstall, do that first, then close the game and click **Uninstall** in the launcher. After that you can delete its folder. Your backups stay in `%LOCALAPPDATA%\StarlitFormationOptimizer`, and changes you already saved in the game stay too.

## Sharing

The game's developer allows sharing this mod as long as it is labeled unofficial, stays free, has no adult content and doesn't include any of the game's own files. Those terms can change. Please stick to them if you share it. See [NOTICE.md](NOTICE.md).

[Build and test](docs/BUILD.md) | [How the game copy works](docs/ARCHITECTURE.md) | [Report a problem](https://github.com/VincentPS/starlit-formation-optimizer/issues/new/choose)
