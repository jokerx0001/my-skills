# Issue tracker

Issues and specs are Markdown files under `.scratch/`.

- Put each feature spec at `.scratch/<feature>/spec.md`.
- Put each implementation ticket in its own file at
  `.scratch/<feature>/issues/<NN>-<slug>.md`, numbering from `01`.
- Record triage state on a `Status:` line using `triage-labels.md`.
- Append ticket discussion under `## Comments`.
- When a skill asks to publish, write the spec or ticket to its local path.
  When it asks to fetch a ticket, read the referenced file.

## Wayfinding

Store the map at `.scratch/<effort>/map.md` and child tickets under
`.scratch/<effort>/issues/`. A child records its question, `Type:`,
`Status:`, and any `Blocked by:` ticket numbers.

Scan the lowest-numbered open, unblocked, unclaimed ticket first. Set
`Status: claimed` before work. To resolve a ticket, add `## Answer`, set
`Status: resolved`, and link the decision from the map.
