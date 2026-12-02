# Issues

A to-do list in plain markdown, kept next to the code it's about:

```text
issues/
  todo/<slug>.md    open
  done/<slug>.md    finished (moved here with `git mv`, in the same commit as the work)
```

- **One file per issue, named by a short slug** (`rules-engine-and-presets.md`), not a number.
- **Priority:** `now` (max 3 per repo; owner promotes), `next`, or `later`.
- **Order:** tracked only through `Blocked by: [other](other.md)`.

## Template

```markdown
# <Title in plain words>

Opened 2026-12-02. Needs: you | agent | either
Priority: now | next | later
Blocked by: [other-issue](other-issue.md)

## Why
What's wrong or missing, and what it costs if left alone.

## Done when
- A checkable outcome.

## Notes
Steps, options, findings, links. Append as you go.

Resolved: <date, commit or one line on what was done>
```
