# How the launcher loads the mod

Steam starts the launcher with the game's command. The launcher checks the local profile, prepares the mod and starts the game from a small separate folder. Steam's files are never changed, and Steam keeps updating them normally. Removing the launch option restores the normal startup path.

## What gets copied

Starlit Archive is an Electron application. Its code, art and music are in one archive, `resources/app.asar`. The game has no official way to load mods, so the mod has to change a few of its scripts.

The local copy holds only:

- The Electron program files and locales, about 330 MB
- Five patched scripts: the Formation Board, runtime, pinboard, simulator and equipment combat
- The mod's own files, and `sideload.js`

`sideload.js` starts the game's own `main.js` straight from Steam's archive. When the game asks for one of the patched or added files, it gets the local version. Everything else, including all art and music, is read from Steam's archive.

Before anything is copied, the launcher checks the hashes of the scripts it patches and looks for every place it needs to change. If one is missing, it starts the original game instead. The public download contains no game files.

## Reuse and removal

- The cache lives at `%LOCALAPPDATA%\StarlitFormationOptimizer`. Its identifier depends on the archive header, mod resources, game location and file timestamps. A launcher-only update can reuse the existing cache.
- A new copy needs about 350 MB plus 64 MB of headroom. The previous copy stays until the new one is ready.
- The copy depends on the Steam install. If the game is moved or updated, the launcher makes a new one.
- The launcher compares a stored list of file names with the local inventory. This detects missing or added files. It does not authenticate every cached file's contents. Keep your cache private and never install someone else's cache.
- Cleanup runs after successful preparation and after a clean modded exit. It skips the current copy, unrecognized folders, changed file lists and linked entries. It can leave incomplete folders in place.
- The game reads and writes the usual profile. Saves, Steam Cloud and in-game changes persist independently of cache cleanup. Automatic backups run before launch and after exit for known profile locations. Keep your own copy.

## Cache recovery

1. Close the game and launcher. Clear the Steam launch option if you need to play immediately.
2. Open the launcher and choose **Clear game copies**. This removes recognized copies and preserves backups.
3. If an incomplete-cache error persists, open **Open data folder**. Check the exact folder path in the error. A game copy is a 20-character hexadecimal directory under the launcher data folder.
4. Only if you recognize that exact incomplete copy, move it outside the cache for inspection. Leave **Backups** and your roaming profile alone. Never upload the copy to an issue.
5. Start again with the launch option restored. If a new game build is incompatible, leave the mod disabled until it is updated.

## Failure behavior

The launcher stops if the pre-launch backup fails. If preparation fails, it reports the error and offers the original game after acknowledgement. An abnormal modded exit enables Safe Mode for the next launch. Successful preparation cannot detect every possible runtime incompatibility.

The mod performs its optimization locally. Steam and the game retain their own network behavior. The launcher contacts GitHub to look for a new version, unless **Automatic updates** is off. It only accepts a newer version from this project's releases that matches the SHA-256 checksum GitHub lists, renames the old launcher to `FormationOptimizer.previous.exe` and puts it back if the new file disappears. The launcher keeps local diagnostics. Review and redact personal paths, account IDs and save information before sharing individual error messages.
