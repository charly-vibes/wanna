# Tasks: bind-evidence-to-base

- [x] 1.1 Sign off D1 to D4 and the open question in `design.md`.
- [x] 1.2 Red: committing after the active revision moved, with evidence
      from the old base, fails and names both revisions.
- [x] 1.3 Red: `rebase_change` to a known but inactive revision fails.
- [x] 1.4 Green: evidence `base`, the `rebase_change` transition and both
      guards; remove `rebaseTo` from `commit_change`.
- [x] 1.5 Rewrite the two tests that pin the old rebase.
- [ ] 1.6 Sync the `change-transaction` constraint, transition and
      property tables; run `ah check` and `spk lint openspec`.
