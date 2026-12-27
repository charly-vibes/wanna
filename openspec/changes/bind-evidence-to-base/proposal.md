# Bind evidence to its base revision

## Why

A change can be committed with evidence gathered against a revision that
is no longer active.

- `optimisticConflictChecked`
  (`src/change-transaction/invariants.ts`) accepts an explicit rebase to
  **any known revision**. It never compares the target with the active
  revision, so an outdated base passes.
- `commitCandidate` (`src/change-transaction/machine.ts`) then records the
  candidate's original evidence. Evidence does not say which base it was
  gathered on, so nothing can notice that it is stale.
- `tests/change-transaction/properties.test.ts` pins this: a transaction
  based on `rev-1` commits with `rebaseTo: "rev-9"` and no new checks.

The deployed constraint says commit succeeds if "an explicit rebase
succeeds", without saying what success requires. This change says it.

## What Changes

- Evidence names the base revision it was gathered on.
- A rebase is its own transition, `rebase_change`, from
  `awaiting_approval` back to `previewed`. It accepts only the active
  revision as target, pins it as the new base and takes the candidate to
  re-check.
- `validate_change` and `commit_change` refuse evidence whose base is not
  the transaction's current base.
- **BREAKING:** `commit_change` no longer accepts `rebaseTo`.

## Non-goals

- Deciding which checks must run again. All required evidence kinds are
  gathered again; reuse of unaffected evidence is a separate question.
- Merging candidate content. The caller supplies the rebased candidate.

## Impact

- Affected specs: `change-transaction` (ADDED requirement).
- Affected code: `src/change-transaction/{types,invariants,machine}.ts`
  and callers that pass `rebaseTo` or build evidence.
- Affected tests: `tests/change-transaction/properties.test.ts` and
  `transitions.test.ts` assert the old rebase and must change.
