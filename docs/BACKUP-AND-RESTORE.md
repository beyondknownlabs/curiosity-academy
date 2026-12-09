# Backup and restore

In **Backup Centre**, choose **Create Full Backup**. The JSON file includes lessons and their categories, tags, cards and quizzes, private notes, bookmarks, reading positions, activity, review schedules, quiz answers, drafts, preferences, and available export/import history. The app records that a backup file was generated. Check Files or Downloads to verify it reached the expected destination. **Share file** is available when the browser supports sharing files.

**Export Educational Content** downloads a lesson batch for sharing. It excludes personal activity, notes, and preferences. Full backups are ordinary, unencrypted JSON files and can contain private notes.

Select a full backup file under **Restore from backup**. The app verifies version, field types, duplicate record IDs, and references for active reading state, schedules, and category parents. Historical learning events may refer to previously deleted lessons. A preview shows record counts and conflicts.

- **Merge** combines records by stable identifier. An identical record is deduplicated. For a conflicting record, select the local or backup version. A lesson with a different identifier is a distinct record in a full backup. Lesson import has a separate overlap review for fuzzy title and content matches.
- **Replace** makes the selected backup the active dataset. Export a current backup first if needed, then confirm replacement.

Each restore is transactional and saves the previous dataset as a local snapshot. Up to three snapshots from imports, deletions, resets, migrations, and restores are retained in browser storage. Local snapshots are available from Backup Centre, where they can be previewed or downloaded. Keep a separate external file because clearing browser data, deleting the installed app, or exceeding a storage quota can affect local availability.

Format version 1 has a [machine-readable JSON Schema](../schemas/backup.v1.schema.json), is illustrated in [the example backup](../examples/full-backup.json) and validated by `parseBackup`. Unknown format versions are rejected with a validation error. Persistent storage requests and reminders are available in Settings. Reminders are shown while the application is open.
