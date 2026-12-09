# Import curiosities

Open **Add Curiosity**. Paste a JSON object, array, or versioned batch. The paste field also accepts a Markdown JSON code fence. Alternatively, pick a JSON file from Files or a desktop folder. **Copy JSON template** copies the shape to your clipboard, with a file download fallback.

**Validate and preview** reports new lessons, possible overlaps, exact duplicates, and invalid entries. Open a possible overlap to compare the incoming and existing content. You can skip it, import a separate entry, or explicitly update an existing lesson. An exact duplicate is skipped. An overlap with another new lesson in the same batch can be skipped or imported separately. A confirmation commits the valid selections in one transaction, with a recovery snapshot. Cancel discards the preview. Invalid entries remain listed in Import history after a confirmed import.

Duplicate detection uses stable IDs, normalized titles, text fingerprints, and overlapping title words, content words, and tags. Its thresholds are heuristic. Preserve stable flashcard and quiz IDs if a lesson is revised. Material changes to the question or answer make the item eligible for fresh practice.

**Create manually** provides a Markdown editor, preview, flashcard and quiz fields, and sources. Save an unfinished draft and find it in **Library → Drafts**. Clear optional URL and date fields if unavailable.
