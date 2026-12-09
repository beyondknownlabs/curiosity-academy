# Prompts for Daily Curiosity

Use these prompts separately from your existing schedule. Imports are manual.

## Generate one lesson

> Return one JSON object using Curiosity Academy lesson schema 1. Put the complete Markdown lesson in contentMarkdown. Follow Quick Curiosity structure for a 1–3 minute lesson or Deep Curiosity structure for a roughly 5–10 minute lesson, as requested. Include a title, primary category, tags, summary, takeaways, and verifiable sources. Include 2–3 flashcards for a Quick lesson or 4–6 for a Deep lesson and quiz questions where content supports them. Keep IDs stable if this is a revision. Use source URLs only when you can identify the source. Omit unknown optional dates.
>
> Required keys are id, schemaVersion (1), title, type ("quick" or "deep"), category, and contentMarkdown. Optional keys are subtitle, subcategory, tags, summary, keyTakeaways, estimatedReadingMinutes, difficulty, relatedTopics, relatedLessonIds, flashcards, quizQuestions, sources, originalPublicationDate, createdAt, updatedAt, and contentVersion. Difficulty may be "beginner", "intermediate", or "advanced". Flashcards use id, question, answer, and optional explanation. Quiz questions use id, question, options, correctAnswer, explanation, and type ("multiple-choice" or "true-or-false"). correctAnswer must exactly match an option. Sources use title, author, url, and publicationDate. Follow the copied application template.

## Convert an existing batch

> Convert only the supplied Daily Curiosity lessons into a JSON object with format "curiosity-academy-batch", schemaVersion 1, and a lessons array, using the Curiosity Academy lesson template I supply. Preserve the full original lesson text in contentMarkdown with all original sections and material. Keep known sources, dates, and IDs. Give previously unidentified lessons distinct IDs. Use existing metadata, cards, and quiz questions when present. Leave optional fields absent if the material does not supply them. Do not summarize the lesson body, invent references, or claim any lesson was included beyond those I supplied.
