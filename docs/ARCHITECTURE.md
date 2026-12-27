# Why the launcher uses a local copy

Steam starts the launcher with the game's command. The launcher checks the local profile, prepares the mod and starts the game's executable in a separate directory. Steam keeps control of the original installation and updates it normally. Removing the launch option restores the normal startup path.

## What gets copied

Starlit Archive packages its Electron application in `resources/app.asar`. The builds tested here do not expose a public extension point for the Formation Board. The board and simulator also use local module imports and relative paths to assets.

The launcher reads the installed archive and checks the integration points before building. It copies selected runtime files, locales and unpacked resources. It expands the archive into a private `resources/app` tree, verifies source entries against their archive hashes and applies the integration changes there. Patches affect the renderer, simulation measurements and pinboard controls. The launcher leaves Steam's original files in place.

This design costs disk space and time on the first launch. It avoids write access to Steam's game folder and avoids links that could direct changes back into the installation. A smaller asset-sharing design would require more testing across Steam updates, drive boundaries and cleanup. The public download contains no game files.

## Reuse and removal

- The cache lives at `%LOCALAPPDATA%\StarlitFormationOptimizer`. Its identifier depends on the archive header, mod resources, game location and file timestamps. A launcher-only update can reuse the existing cache.
- New copies require enough available space for expanded entries, the runtime, locales and 512 MiB of headroom. The previous copy can still occupy space while the replacement is being prepared.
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

The mod performs its optimization locally. Steam and the game retain their own network behavior. The launcher keeps local diagnostics. Review and redact personal paths, account IDs and save information before sharing individual error messages.
