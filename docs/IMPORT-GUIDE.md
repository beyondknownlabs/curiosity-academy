# Import curiosities

Open **Add Curiosity**. Paste a JSON object, array, or versioned batch. The paste field also accepts a Markdown JSON code fence. Alternatively, pick a JSON file from Files or a desktop folder. **Copy JSON template** copies the shape to your clipboard, with a file download fallback.

## Update an existing batch

Keep the original lesson IDs in the incoming file. Use stable flashcard and quiz IDs within each lesson. Carry the full original Markdown when preparing a study-material-only update. Paste the JSON or choose the file, then select **Validate and preview**.

- A new entry is selected for import. An exact duplicate or an update whose additions are already present is skipped.
- A matching ID with additive changes and no conflicts is preselected. Existing study items, body text, and omitted metadata are kept. Arrays such as tags and sources can gain entries. Use the lesson editor to remove an existing tag, source, or study item.
- A changed lesson body, existing metadata value, or same-ID question or answer requires individual review before replacement. Open the comparison and choose **Use reviewed update** to approve the displayed replacements. **Apply safe additions only** keeps the old body and existing conflicting values.
- A title or text match across different IDs requires an individual decision. Skip it, import it separately, or approve an update through the comparison. Conflicting versions of the same ID inside a batch are reported as invalid. Supply one version per ID.

The controls affect the full batch, including entries beyond the current page. **Update all matching lessons** selects safe additions by stable ID, including independent additions on entries with conflicts. **Auto-resolve safe updates** selects only entries with no conflicting changes and keeps other selections. **Skip all matching lessons** skips matches while leaving new lessons selected. **Reset selections** restores the starting choices. You can override any selection before confirming.

The live counts include only selected study additions. **Confirm import** creates a local recovery snapshot and applies all selected changes in one transaction. Reimporting the same additions is a no-op. New flashcards enter the review queue and unchanged cards keep their schedules. Edited answers or questions become eligible for fresh review while retaining earlier history. Invalid entries are included in Import history when the batch is committed.

**Create manually** provides a Markdown editor, preview, flashcard and quiz fields, and sources. Save an unfinished draft and find it in **Library → Drafts**. Clear optional URL and date fields if unavailable.
