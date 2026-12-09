# Lesson schema 1

Lessons are JSON objects. The [machine-readable JSON Schema](../schemas/lesson.v1.schema.json) describes the structure. Runtime validation also checks non-blank values, unique item IDs, and quiz answer rules. IDs are case-sensitive non-empty strings that should remain stable through revisions. UUIDs are recommended. Item IDs are unique within a lesson and activity keys combine lesson and item IDs.

| Field | Type and meaning |
| --- | --- |
| `id`, `title`, `category`, `contentMarkdown` | Required non-empty strings. Use the full original Markdown. |
| `schemaVersion` | Required integer `1`. |
| `type` | Required `quick` or `deep`. |
| `subtitle`, `subcategory`, `summary` | Optional strings. Summary defaults to an empty string. |
| `tags`, `keyTakeaways`, `relatedTopics`, `relatedLessonIds` | Optional arrays of non-empty strings. IDs for lessons that have yet to be imported may remain unresolved. |
| `estimatedReadingMinutes` | Optional positive number. The reader estimates from word count when omitted. |
| `difficulty` | Optional `beginner`, `intermediate`, or `advanced`. |
| `flashcards`, `quizQuestions`, `sources` | Optional arrays, described below. |
| `originalPublicationDate` | Optional ISO calendar date, `YYYY-MM-DD`. |
| `createdAt`, `updatedAt` | Optional ISO timestamps with timezone. |
| `contentVersion` | Positive integer, default `1`. Increases on updates. |

A flashcard requires `id`, `question`, and `answer`. It may include `explanation`. A quiz question requires `id`, `question`, distinct `options` (at least two strings), and `correctAnswer` (the exact string of a listed option). Include an evidence-based `explanation` when available. `type` defaults to `multiple-choice`. A `true-or-false` question uses True and False.

A source requires `title`. Optional fields are `author` (including organization), `url` (HTTP or HTTPS), and `publicationDate` (ISO date). Cite only real sources. The reader renders safe Markdown with tables and skips raw HTML. It shows text alternatives for embedded images so opening a lesson doesn’t contact a third-party host.

Containers include a bare lesson, a bare array, and a versioned object with `format: "curiosity-academy-batch"`, `schemaVersion: 1`, and `lessons`. The same runtime validator handles all import paths.

See [Quick Curiosity](../examples/quick-curiosity.json), [Deep Curiosity](../examples/deep-curiosity.json), [batch](../examples/batch.json), and [full backup](../examples/full-backup.json). The examples are stored alongside the project and are never inserted into a library automatically.
