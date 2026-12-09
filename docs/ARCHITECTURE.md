# Architecture

React and TypeScript render the UI. Vite builds relative asset URLs. The service worker installed by vite-plugin-pwa precaches the production shell and lazy chunks, with scope under the application path. A waiting worker applies after the user chooses Update now. Updates are offered away from study sessions, the lesson editor, and restore previews.

IndexedDB database `curiosity-academy` stores lessons separately from reading state, activities, schedules, reviews, quiz attempts, drafts, categories, preferences, and operation history. Notes stay in reading records. A lightweight catalog contains browsing metadata and compact content fingerprints. Search scans normalized text projections in batches of 128 records, never loading lesson Markdown into library cards. The UI renders results 24 at a time. Activity and schedule stores have date indexes. BroadcastChannel refreshes subscribed screens when another tab writes.

Database schema version 2 adds the catalog, search projection, and date indexes. Upgrading an existing v1 database builds those indexes and saves a pre-migration snapshot in the same upgrade transaction. An aborted migration rolls back. Changes to persisted data require a new version and migration test.

Critical writes share an IndexedDB transaction with a snapshot and the derived catalog changes. Browser storage quotas still apply. If a snapshot or any mutation fails, the transaction aborts.

## Scheduling

The offline scheduler is deterministic and SM-2-inspired. It stores the interval in days and ease (initially 2.5, bounded to 1.3–3.5). Again schedules a ten-minute retry and reduces ease by .20. Hard schedules the prior interval × 1.2 rounded to days, with a one-day minimum, and reduces ease by .15. Good uses the previous interval × ease, with a one-day initial minimum and three-day minimum once the previous interval reaches a day. Easy uses interval × ease × 1.3 with a four-day minimum and raises ease by .15.

A changed answer or question creates a new scheduling signature. The older history remains and the changed card becomes due. The latest rating can be undone within a session if another tab has not changed its schedule. Quizzes retain individual answer events and their signatures.

## Measurements

Streaks and day boundaries use the learning timezone. Completions, ratings, and quiz answers count toward streaks. Reading time is sampled while a lesson is visible and the reader has interacted within the last two minutes. It is measured browser activity; interruptions or operating system suspension can undercount it. Lesson reading estimates are independent of measured time.
