# Curiosity Academy

**Never stop wondering.**

Discover. Understand. Remember.

Curiosity Academy is an offline-first personal knowledge library. Import, write, organize, and study Quick and Deep Curiosities. Lessons, bookmarks, notes, reading history, flashcard schedules, and quiz results are stored in IndexedDB on the current browser or installed app. The app starts with an empty library.

## Development

Use Node.js 24 and npm.

```sh
npm ci
npm run dev
npm run typecheck
npm run lint
npm test
npm run build
```

Run the browser suite with `npx playwright install chromium` followed by `npm run test:e2e`. See [Testing](docs/TESTING.md) for the system Chromium option and coverage.

## Use the app

- **Add Curiosity** → **Paste JSON**, **Import file**, or **Create manually**. Confirm the import after reviewing duplicates and invalid entries. The [example files](examples/) are optional sample imports.
- **Library** → search lesson text or filter by category, tag, format, reading status, and difficulty. Open a lesson to bookmark it, save private notes, or study its cards and questions.
- **Review** → choose flashcards or a quiz. Select a category or lesson to practice a particular topic.
- **Backup Centre** → **Create Full Backup**. Verify the downloaded file in Files, iCloud Drive, or your chosen storage. To restore, select the file in **Restore from backup**, review the preview, then choose **Merge** or **Replace**.

## Install on iPhone

Open the deployed site in Safari, tap **Share**, select **Add to Home Screen**, and tap **Add**. Open the installed app while online once so it can cache the application. The browser may keep a separate library for the installed app. Use a full backup to transfer data if needed.

## Documentation

[Architecture](docs/ARCHITECTURE.md) · [Lesson schema](docs/LESSON-SCHEMA.md) · [Import guide](docs/IMPORT-GUIDE.md) · [Backups](docs/BACKUP-AND-RESTORE.md) · [ChatGPT prompts](docs/CHATGPT-IMPORT-PROMPTS.md) · [Deployment](docs/DEPLOYMENT.md) · [Testing](docs/TESTING.md) · [Roadmap](docs/ROADMAP.md) · [Changelog](CHANGELOG.md)
