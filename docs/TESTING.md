# Testing

Run `npm run typecheck`, `npm run lint`, `npm test`, and `npm run build`.

Vitest exercises schema validation, fenced and batch JSON, duplicates, transactional import failure, lesson edits, bookmarks and reading records, deterministic scheduling, quiz scoring, backups, conflicts, rollback, and IndexedDB migration. The 10,000-lesson synthetic test creates a temporary database using fake-indexeddb. It verifies the data pipeline and search projection at that size; it doesn't benchmark physical phones.

To run the production browser tests:

```sh
npx playwright install chromium
npm run test:e2e
```

Use `CHROMIUM_PATH=/usr/bin/chromium npm run test:e2e` to use installed Chromium. The browser suite serves the production app at `/curiosity-academy/`. It covers iPhone 14-sized layout, themes, empty states, paste import and validation, search, reading and private notes, flashcards, undo, quizzes, a downloadable backup, restoration, an offline reload, and the waiting service worker update. Browser viewport emulation does not verify Safari or a physical iPhone. Check Safari installation, offline launch, and Files export on an actual device before relying on the installed copy as your only library.
