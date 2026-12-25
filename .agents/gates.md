# Gates

A gate is a checkable rule. Weight is the cost of keeping a violation: 0.2–0.4 worth fixing, 0.6–0.8 important,
1.0 blocks the merge. A gate names no path or symbol of this repository; `AGENTS.md` maps its terms.

## architecture/program-address-has-one-owner

weight: 0.6 · test: a count of a program address literal outside its owner

A program's address comes from its published client, or else from its decoder, whose test matches it against the
address string.

Fails: a feature constants file and a fixture each define the vote program address.
Passes: both import it from the vote decoder, whose test compares it with the address string.

## tests/fixture-values-have-one-source

weight: 0.6 · test: judgement

A test takes an address from its owner, or from the shared fixture module when nothing owns it, and every other value
from the shared generator or a literal only this case uses.

Fails: two stories each define the clock sysvar address.
Passes: the story imports the clock sysvar from the shared fixture module and generates its own accounts.
