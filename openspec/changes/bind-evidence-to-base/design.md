# Design: bind-evidence-to-base

## Proposed decisions (need sign-off before implementation)

- **D1 Evidence carries its base.** `CandidateEvidence` gains
  `base: string`. Rejected: clearing evidence on rebase alone, which
  cannot detect a caller that supplies old evidence again.
- **D2 Rebase is a transition, not a commit option.** The machine returns
  to `previewed`, so validation and approval happen again through the
  existing transitions. Rejected: rebasing inside `commit_change`, which
  leaves no state in which to re-run checks.
- **D3 Only the active revision is a valid target.** Rebasing onto any
  other known revision would commit over work that is already active.
- **D4 The active revision may move again during re-checks.** The commit
  guard stays, so the transaction conflicts again and can be rebased
  again.

## Open question

Should `conflicted` also lead to `rebase_change`? Today it leads only to
`recovered`. Proposed: no, keep this change to the approval path.
