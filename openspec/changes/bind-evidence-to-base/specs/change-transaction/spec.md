## ADDED Requirements

### Requirement: Evidence is bound to its base revision

Evidence SHALL name the base revision it was gathered on. The transaction
SHALL validate or commit a candidate only when that revision equals the
transaction's current base. A rebase SHALL target the active revision,
SHALL pin it as the new base and SHALL return the transaction to
`previewed`, so that validation and approval are repeated.

#### Scenario: stale evidence cannot be committed

- **WHEN** the active revision moves from r1 to r2 and a transaction is
  rebased to r2 with evidence gathered on r1
- **THEN** validation fails, names r1 and r2, and the active revision
  stays r2

#### Scenario: an outdated rebase target is refused

- **WHEN** the active revision is r2 and a rebase to r1 is requested
- **THEN** the rebase fails and the transaction keeps its state and base

#### Scenario: a re-checked candidate commits

- **WHEN** a transaction is rebased to the active revision, gathers its
  evidence on that revision and is approved again
- **THEN** the commit succeeds and records the new evidence
