# Commits

How to write a commit message.

## Subject

A short description in the imperative mood, sentence case, no trailing period.

## Body

```
Before: <The behaviour before the change.>

After: <The behaviour after the change.>

Special things to note: <Optional. What needs further explanation.>
```

Example:

```
Add product form for unknown barcodes

Before: Scanning a barcode that was not in the database showed an error.

After: Scanning an unknown barcode opens a form to add the product.
```

## Rules

- A commit message is reference text, not prose.
- A commit message is not rendered as markdown: use plain text.
- Describe behaviour, not code: the diff shows the code.
- For a change with no visible behaviour (a refactor, a dependency bump), describe the structure:
  `Before: the parser lived in the component. After: it is its own module.`
- Put each effect on its own line under `After:` when the change has several.
- Leave out `Special things to note:` when there is nothing to note.
- Leave out test changes.
