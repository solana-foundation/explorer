# Gates

A gate is a checkable rule. Its weight is the cost of keeping a violation: 0.2 and 0.4 are worth fixing, in this pull
request or a follow-up; 0.6 and 0.8 are important; 1.0 blocks the merge. A violation with a concrete production
failure is critical at any weight. A gate names no path, symbol, or tool of this repository; `AGENTS.md` maps its
terms to them.

## tests/fixture-values-have-one-source

weight: 0.6 · test: judgement

A test or story takes a well-known address from the client package that exports it, or from the shared fixture module
when no installed client exports it. Any other value comes from the shared generator, a vanity address whose prefix
names its role, or a local literal that only this case uses; the generator is preferred, because a copied literal
drifts from its source and hides which values the case depends on.

Fails: `` const CLOCK = 'SysvarC1ock11111111111111111111111111111111' `` in a story fixture, while a test in another
module types the same string.
Passes: the story imports the clock sysvar address from the shared fixture module, and makes its own account a vanity
address with the prefix `VoteAccount`.
Fix: Import the address from the client package or the shared fixture module, or generate the value with the shared
generator.
