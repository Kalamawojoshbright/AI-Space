# AI Space team room backups

Team rooms are stored in the current browser. They are not automatically shared across devices or synchronized to a cloud service.

## Export

Use the **Download team backup** control in the Agent activity & team panel, or call `team_export_backup`. The versioned JSON file includes room goals, messages, task descriptions and results, file names, and evidence notes.

Keep the file private. It may contain sensitive project information or copied AI responses.

## Restore

Choose the backup file in **Restore team JSON** or call `team_import_backup`.

- **Merge** is the default. It preserves existing rooms and ignores duplicate room IDs. If the 12-room local limit is reached, new rooms are skipped and reported rather than deleting existing rooms.
- **Replace** requires explicit confirmation in the interface and is all-or-nothing: if any room is invalid or the backup contains more than 12 rooms, existing rooms remain unchanged.
- Imports are bounded by room, message, task, artifact and file limits. Unknown formats, malformed JSON, invalid IDs, missing dependencies, cyclic dependencies and running/completed tasks whose prerequisites are not completed are rejected or reported.
- Imported messages remain attributed to self-reported roles. Imported artifacts are always marked unverified. A backup does not authenticate a provider, verify a commit or create live cross-device collaboration.

A team backup is a manual portability mechanism, not cloud synchronization.
