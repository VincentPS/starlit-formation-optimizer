# Starlit QoL Toolkit

[![Mod version](https://img.shields.io/github/v/release/VincentPS/starlit-formation-optimizer?label=mod%20version&color=d9a441)](https://github.com/VincentPS/starlit-formation-optimizer/releases/latest) [![Downloads](https://img.shields.io/github/downloads/VincentPS/starlit-formation-optimizer/total?label=downloads&color=8b7fd6)](https://github.com/VincentPS/starlit-formation-optimizer/releases/latest) [![Steam guide](https://img.shields.io/badge/Steam-guide-4c9fd8?logo=steam)](https://steamcommunity.com/sharedfiles/filedetails/?id=3864383992)

[![Game version](https://img.shields.io/badge/dynamic/regex?url=https%3A%2F%2Fapi.steampowered.com%2FISteamNews%2FGetNewsForApp%2Fv2%2F%3Fappid%3D4433840%26count%3D30%26maxlength%3D1&search=%22title%22%3A%5Cs%2A%22Version+%28%5B0-9.%5D%2B%29+Update%22&replace=%241&label=game+version&color=4aa37c)](https://store.steampowered.com/news/app/4433840) [![Mod tested on](https://img.shields.io/badge/mod_tested_on-1.3.1-4aa37c)](#game-updates)

Unofficial, free sideloader and mod for [Starlit Archive: Idle Collector](https://store.steampowered.com/app/4433840/) on Windows.

The download, the launcher and its folder are called **FormationOptimizer**. That is the right file.

It does two things:

- **It sideloads the mod.** The launcher starts the game with the mod added, from a small copy of its program files. Art and music are read from your Steam install. Your Steam files are not changed, and you still press Play in Steam as usual.
- **It adds tools to the game.** A formation optimizer, upgrade advice, share codes for formations, a Pinboard Builder, an auto climb for Challenge seals, Auto Angels for solo fights against the Satellite Angels, live DPS checks and an opponent search.

**[Download for Windows x64](https://github.com/VincentPS/starlit-formation-optimizer/releases/latest/download/FormationOptimizer-Windows-x64.zip)** | [How to install](#install) | [How to use](#how-to-use) | [Steam guide](https://steamcommunity.com/sharedfiles/filedetails/?id=3864383992) | [Release notes](https://github.com/VincentPS/starlit-formation-optimizer/releases/latest) | [Full guide](docs/INSTALL.txt)

> [!IMPORTANT]
> **Back up your save first.** The mod plays on your real Steam profile. The game's developer doesn't support mods, and a game update can break this one. Report mod problems [here](https://github.com/VincentPS/starlit-formation-optimizer/issues), not to the developer.

## Before you start

- You need 64-bit Windows 10 or 11 and the game installed through Steam. The launcher uses .NET Framework 4.8, which recent versions of Windows already have. Version 1.4.7 was checked against game version **1.3.1**.
- Keep about **1 GB** free on the drive with `%LOCALAPPDATA%`. The mod uses about 350 MB. [Here's how it works](docs/ARCHITECTURE.md).
- Back up your save. Close the game, press **Win + R** and open `%APPDATA%`. Copy the folder called `idle-encyclopedia-game`, `starlit-archive-idle-collector` or `Starlit Archive - Idle Collector` to a safe place. If you have more than one, copy them all.
- The launcher isn't signed, so Windows may show "Windows protected your PC" the first time. If you downloaded it from this page, click **More info > Run anyway**. You can also [check the download or build it yourself](docs/BUILD.md).

### Game updates

The badges at the top show the latest game version and the version this mod was tested on. If they differ, the mod may still work. The launcher checks the game before it starts, and starts the original game if the mod no longer fits. New versions of the mod are installed before that.

## Install

1. Download **FormationOptimizer-Windows-x64.zip** with the link at the top. The green Code button only gives you the source.
2. Extract it to a place where it can stay, outside the Steam folder. For example `C:\Games`. The ZIP already contains a `FormationOptimizer` folder.
3. Open **FormationOptimizer.exe** and click **Copy launch option**.
4. In Steam, right-click **Starlit Archive > Properties > General > Launch Options** and paste the line. If there was already something there, save it somewhere first. The line has the path to your own folder, so it looks something like this:

   ```text
   "C:\Games\FormationOptimizer\FormationOptimizer.exe" %command%
   ```

5. Close the launcher window and press **Play** in Steam.
6. Open **Formation** in the game. If you see **Deep Optimize** there, it works. It isn't available for raid formations.

### Updates

From version 1.2.2, the launcher updates itself. It looks for a new version on GitHub when you press Play, installs it and starts the game with it. That takes about two seconds. The game then shows a short note. On a slow connection it installs the update after you close the game.

- The download has to match the checksum on GitHub. Your old version stays in the same folder as `FormationOptimizer.previous.exe`.
- While the game runs, it looks again every 15 minutes. A note at the bottom tells you when there is a newer version, and stays until you click it. It installs when you restart the game.
- To turn installing off, open the launcher and clear **Automatic updates**. The note still tells you when there is a newer version.
- GitHub sees your IP address, like any website you visit. The launcher doesn't send your save or anything about you.

To update from 1.2.1 or older, or by hand: close the game, download the new version and replace the old launcher in the same folder. You don't have to change the launch option.

## How to use

The images with numbers are screenshots from the game. In the launcher and results windows a star replaces the portrait. On your PC, the launcher shows Kanade and the optimizer shows the character you picked.

### Starting the game

Press Play in Steam and the launcher backs up your save, prepares the mod and starts the game. After a game update it prepares the mod again.

<img src="docs/images/launch.png" width="590" alt="Launcher window checking the cached game files before starting Starlit Archive">

### Formation optimizer

Open **Formation** in the game. The mod adds the bar with the character, goal and Deep Optimize.

<img src="docs/images/board.webp" alt="Formation screen with seven numbered highlights: From current, character, goal, Deep Optimize, Use this formation, Share code and Upgrade advice">

1. Click **From current** to start with the formation you use now.
2. Pick the character you want to boost.
3. Pick a goal.
4. Click **Deep Optimize**. When it's done, compare the results and click **Preview formation**.
5. Click **Use this formation** to save it. Until then, your formation stays as it was.

[Share code](#share-code) (6) and [Upgrade advice](#upgrade-advice) (7) are explained below.

For a first try, use **Balanced** with **Turbo** on. It builds small groups around your strongest character, plays them in the game's own battle simulation and keeps the strongest. It tries everyone you own, whatever is on the board, and it never ends below the formation you use now. With **Turbo** on, it searches for 2 minutes at most. With **Turbo** off, it goes on from the best result until two rounds in a row find less than 2% more, for 10 minutes at most. Both can be done earlier, and the last checks take a few seconds more. **Finish with the best so far** ends it earlier.

**Run it a few times.** Luck plays a part, and the second or third search often finds a lot more. Click **Preview formation** after each one, so the next search goes on from there. When nothing is better, it says so.

You can also start from an empty board: click **Start blank** and then **Deep Optimize**.

This is how **Balanced**, **Focus DPS**, **Team DPS**, **Pure Hypercarry**, **Sustained DPS** and **Dual Carry** work. The other goals look for other things than the most DPS and still try swaps on the formation on the board.

If the board holds another draft than the formation you use, the results also tell you when the one in use is stronger.

Ability strength does nothing for a character whose own ability also gives ability strength. The game doesn't show that as wasted, but the optimizer does, and it moves those characters to a better place when that costs no DPS.

After step 4 you see your current formation next to the suggested one:

<img src="docs/images/compare.png" width="560" alt="Results window comparing the estimated DPS of the current and suggested formation">

There are 23 goals, including:

| Goal | What it does |
| --- | --- |
| Focus DPS | Boosts one character |
| Dual Carry | Boosts two characters, with a slider between them. On Auto it takes your highest and second highest DPS |
| Zero Waste | Fixes wasted arrows in as few moves as possible |
| Mutual Links | Looks for characters that buff each other |
| Custom | Uses your own weights and DPS limits |

DPS numbers are estimates from the game's own simulator, and it won't always find the best possible formation. **Validate live** measures real battles before and after the change.

### Upgrade advice

Not sure who to invest in next? Open **Formation** and click **Upgrade advice**.

<img src="docs/images/advice.webp" width="560" alt="Upgrade advice window with the best upgrade at the top and a list of others below">

- **Next upgrade** tries upgrades on your most important characters and shows how much DPS each one adds to your team: levels, a signature item, Q7 and Zenith Dew. Levels all cost the same mana, so you can compare them. It doesn't count how long something takes to farm. For Zenith Dew it looks at your whole formation, also in a place next to your strongest character, because a weak character can become a great buffer.
- **Best carries** compares everyone as if they had the same level and gear, so you see who is worth investing in and not who you leveled most. Everyone is at level 1 in average Q6 gear with signatures (and Zenith, for the rarities that have it now), with 3,000 of each essence and the buffs of a strong team, but without favorite, relics, stars and pins. **Now** only counts Zenith for the rarities that have it open. **Endgame** shows the list with Zenith for everyone, which gives away who becomes strong later. Characters who mainly buff others score low here, but can still be great for your team.

It only calculates and never changes anything. The numbers are estimates from the game's own simulator.

### Share code

Open **Formation** and click **Share code** to copy your formation as a short text. Someone else with the mod can paste it there and click **Preview formation**.

<img src="docs/images/share.webp" width="560" alt="Share code window with your own code and a field to paste one from someone else">

A code holds the characters, their places and elements, not their levels or gear. Characters you don't have yet leave an empty place. It only changes the draft, so **Undo** brings your own formation back.

### Pinboard Builder

The Builder places your pins and stickers for you.

<img src="docs/images/pinboard.webp" alt="Pinboard Builder with four numbered highlights: the Builder button, boards and placement, goal and character, and Preview build">

1. Open **Pinboard** and click **Builder** in the top right.
2. Choose one board or all of them, and whether to fill only the empty slots or rebuild everything.
3. Choose team DPS, focus DPS or a balance, and the character to focus on.
4. Click **Preview build**. It measures what pins do for your strongest characters and everyone who buffs them, tests up to five layouts and shows what changes. If your current board is already the best one, it stays as it is.

Click **Apply build** if you like the result. **Undo build** takes back the last build in the same session.

### Seal climb

Breaks Challenge seals for you, one after another.

<img src="docs/images/seals.webp" alt="Challenge screen with two numbered highlights: the seals and Auto climb">

1. Open **Challenge** after a battle and pick the seal to start with.
2. Click **Auto climb**. After every win it moves on to the next seal, and it stops when a seal holds. The bar above the battle shows your wins and essences. Click **Stop** whenever you like.

Since game version 1.2.0, a seal only gives essences the first time you break it, so start with your first unbroken seal. You don't get normal battles, drops or recruits while it runs. It never starts by itself.

### Auto Angels (Solo)

Sends your characters against the Satellite Angels one by one, until the game's own **Challenge with everyone** button unlocks at 30 raid team members.

<img src="docs/images/angels.webp" alt="Satellite Angels screen with two numbered highlights: the Solo tab and Auto Angels (Solo)">

1. Open the details of any character, click the **Angel** slot and choose **Solo**.
2. Click **Auto Angels (Solo)**. It uses the game's own estimate to start with the strongest. A character who gets a stronger angel goes again if she can beat more.

It stops at 30 members, or when nobody can beat more Angels. Then make your characters stronger and try again. **Who is closest?** shows who almost beats all 10 Angels and how much more damage she needs. Angels and demons themselves don't count for the 30. Click **Stop** whenever you like. Every fight takes about 20 seconds, so with a lot of characters it can take more than an hour. Normal battles wait meanwhile.

### Opponent search

Looking for certain characters to fight, or for a Lucky Reel match? The search skips battles until it finds one. You miss the rewards of the battles it skips.

<img src="docs/images/search.webp" width="700" alt="Combat screen with seven numbered highlights: the opponent picker, rarities, Collection targets, Missing items, Search, Repeat and Reel">

1. Open the picker and choose who to look for. You can combine everything, and also pick up to three characters from the list. Click **Done**.
2. **Rarities** find any character of that rarity, which is handy for Zenith Dew.
3. **Collection targets** finds whoever is your collection target in the game, also after you change them.
4. **Missing items** skips every character who already has everything: star, relic, sacrament, pin, sticker, plate, CD, lamp and both signature items. Once everyone you chose yourself has everything, the search goes on with anyone who still misses something.
5. Click **Search**. It stops at the first one it finds. Click **Stop** to end it earlier.
6. Turn on **Repeat** to search again after each battle.
7. Turn on **Reel** to skip every battle without a Lucky Reel match. It starts right away and keeps going until you turn it off, so you don't need Search or Repeat. It waits for the first two symbols and skips when they aren't a pair. With chosen opponents, it only plays battles that have both the opponent and a match, which can take a while. Clear your choice to look for any match. It also works during FEVER: skipping doesn't use up a round, but FEVER takes longer.

Some special characters, like the angels, only appear in battle while they are your collection target in the game. They are greyed out in the list until you set them as one.

The Demon Gate is never skipped. When it is due, the search lets the battle finish so the gate can open. With **Repeat** or **Reel** on, it continues after the gate.

### Closing the game

When you quit, the launcher backs up your save again if it changed and removes old game copies.

<img src="docs/images/exit.png" width="590" alt="Launcher window after closing the game, with the save backup verified">

## Problems

| Problem | Try this |
| --- | --- |
| Steam can't find the launcher | Clear Launch Options, open the launcher and copy the line again. |
| The game starts without the mod | Open the launcher and check that **Safe Mode** is off. After a crash, one start is without the mod (before version 1.4.2, Safe Mode stayed on until you turned it off). If a game update broke the mod, wait for a new version. The launcher installs it by itself. |
| Your antivirus removes the launcher | Some antivirus programs, such as Avast (`IDP.Generic`), warn about it because it isn't digitally signed and starts a changed copy of the game. Only use the download from this page. If you trust it, restore the file and add an exception for `FormationOptimizer.exe` only. Leave your antivirus on. |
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
