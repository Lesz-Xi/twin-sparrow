# Twin-Sparrow Recovery Prevention Delegation Note

Goal: prevent another partial file loss from iCloud/account migration and make Twin-Sparrow recoverable from clean backups.

## Tasks

1. Move the active repo out of iCloud-managed `Documents`.
   - Preferred path: `~/Developer/Twin-Sparrow`
   - Confirm `tws` still points to the moved repo/runtime after migration.

2. Verify Git remote backup is complete.
   - Run:
     ```bash
     git status
     git remote -v
     git push --all
     git push --tags
     ```
   - Confirm source files, package manifests, `tsconfig*.json`, docs, and skill files are tracked or intentionally ignored.

3. Back up global Twin-Sparrow/Codex state.
   - Important paths:
     ```bash
     ~/.twin-sparrow/
     ~/.codex/skills/
     ~/Developer/Twin-Sparrow/.agents/skills/
     ```
   - Create a dated archive:
     ```bash
     tar -czf ~/Twin-Sparrow-backup-$(date +%Y-%m-%d).tgz \
       ~/Developer/Twin-Sparrow \
       ~/.twin-sparrow \
       ~/.codex/skills
     ```

4. Add a recovery health check.
   - Run after migration and before any future account/device changes:
     ```bash
     cd ~/Developer/Twin-Sparrow
     npm run build
     tws --version
     find packages -maxdepth 2 -name package.json -print
     find packages -name 'tsconfig*.json' -print
     ```

5. Enable full-machine backup.
   - Use Time Machine or equivalent.
   - Git protects committed source; Time Machine protects uncommitted files, dotfolders, global runtime state, and local settings.

## Rule

Use GitHub for code, Time Machine for the machine, and a dated tar archive for Twin-Sparrow's global runtime state.
