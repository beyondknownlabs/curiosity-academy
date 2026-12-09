# Curiosity Academy development

Keep educational content separate from private learning records. Use the canonical versioned validators in `src/model.ts` and transactional data operations in `src/database.ts`. Preserve stable lesson and item IDs during edits and migrations. A successful database migration must retain existing content and learning records.

Use npm with the committed lockfile. Run type checking, linting, unit tests, and the production build before delivery. Run the browser suite for changes to PWA, backup, import, reading, or navigation behavior.

Test against the repository subpath. Keep real learning data and personal backups outside Git. Use synthetic temporary datasets for scalability tests and the checked-in examples for educational fixtures.
