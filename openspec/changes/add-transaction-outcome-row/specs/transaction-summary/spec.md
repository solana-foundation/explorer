## ADDED Requirements

### Requirement: The summary card SHALL put every transaction into exactly one outcome kind

One pure function SHALL return the outcome, and SHALL test the kinds in this order: `failed`, `balance-change`, `calls`, `unknown`. The kind SHALL depend on the status and the details only, at every transaction version. The summary card SHALL render an `Outcome` row for every outcome that is not `unknown`.

#### Scenario: Failed transaction that moved a balance in an earlier instruction

- **WHEN** `err` of the status is `InstructionError` at instruction 2, and instruction 1 lowered the fee payer's token balance by 5
- **THEN** the kind SHALL be `failed`, and the row SHALL state no balance change

#### Scenario: Successful transaction with a balance change and named instructions

- **WHEN** a successful transaction lowers the fee payer's SOL balance beyond the fee and its one instruction besides Compute Budget resolves to `Pump.fun AMM: Buy`
- **THEN** the kind SHALL be `balance-change`, and the row SHALL also state `Pump.fun AMM: Buy`

#### Scenario: Version 1 transaction

- **WHEN** a successful version 1 transaction lowers the fee payer's SOL balance by 1 SOL beyond the fee and changes no token balance of a signer
- **THEN** the kind SHALL be `balance-change`, and the row SHALL show 1 SOL as paid

#### Scenario: Successful transaction with no details

- **WHEN** the status holds no `err`, and the details fetch is open or returns no transaction
- **THEN** the kind SHALL be `unknown`, and the summary card SHALL render no `Outcome` row

#### Scenario: Failed transaction with no details

- **WHEN** the status holds `InstructionError` at instruction 3 with `Custom: 6040`, and the details fetch returns no transaction
- **THEN** the kind SHALL be `failed`, and the row SHALL state instruction 3 and code 6040 with no instruction name

#### Scenario: IDL names fetch is open

- **WHEN** a successful transaction changes no balance of a signer beyond the fee, and the IDL names fetch for its one program has not settled
- **THEN** the kind SHALL be `calls`, and the row SHALL link the address of the program until the fetch settles

### Requirement: A failed outcome SHALL state the cause from the most specific source the transaction holds

The cause SHALL be one of `transaction-error`, `builtin-instruction-error`, `program-error-named` and `program-error-code`. The row SHALL state the number and the name of the failed instruction for an instruction error. The `Status` row SHALL hold the status badge only.

The failed program SHALL be the program of the first `Program <address> failed` log line. An IDL SHALL name a custom code only when the IDL is the IDL of the failed program.

#### Scenario: Error that is not an instruction error

- **WHEN** `meta.err` is `InsufficientFundsForRent` with an account index
- **THEN** the cause SHALL be `transaction-error`, and the row SHALL name the error and link the account

#### Scenario: Built-in instruction error

- **WHEN** `meta.err` is `InstructionError` with `ComputationalBudgetExceeded`
- **THEN** the cause SHALL be `builtin-instruction-error`, and the row SHALL state the message that `instructionErrorMessage` holds for it

#### Scenario: Built-in instruction error with no message

- **WHEN** `meta.err` is `InstructionError` with `BuiltinProgramsMustConsumeComputeUnits`, and `instructionErrorMessage` holds no message for that name
- **THEN** the cause SHALL be `builtin-instruction-error`, and the row SHALL state `BuiltinProgramsMustConsumeComputeUnits`

#### Scenario: Custom code with an AnchorError log line

- **WHEN** `meta.err` holds `Custom: 6040` and a log line of the failed program holds `Error Code: BuySlippageBelowMinBaseAmountOut. Error Number: 6040. Error Message: buy: slippage - would buy less tokens than expected min_base_amount_out.`
- **THEN** the cause SHALL be `program-error-named`, and the row SHALL state that name and that message

#### Scenario: Custom code that only the IDL names

- **WHEN** `meta.err` holds `Custom: 6001`, no log line is an AnchorError line, and the IDL of the failed program names code 6001 `SlippageExceeded`
- **THEN** the cause SHALL be `program-error-named`, and the row SHALL state `SlippageExceeded`

#### Scenario: Called program returns a code that the top-level program also holds

- **WHEN** `meta.err` holds `Custom: 6001` at instruction 3, the first `Program <address> failed` log line names a program that instruction 3 called, the IDL of that program names code 6001 `InvalidTick`, and the IDL of the top-level program names code 6001 `SlippageExceeded`
- **THEN** the row SHALL state `InvalidTick` and SHALL NOT state `SlippageExceeded`

#### Scenario: Custom code with no failed log line

- **WHEN** `meta.err` holds `Custom: 6001`, no log line is an AnchorError line or a `Program <address> failed` line, and the IDL of the top-level program names code 6001
- **THEN** the cause SHALL be `program-error-code`

#### Scenario: Custom code that nothing names

- **WHEN** `meta.err` holds `Custom: 7`, no log line is an AnchorError line, and the IDL of the failed program does not name code 7
- **THEN** the cause SHALL be `program-error-code`, and the row SHALL state the code and the failed instruction

#### Scenario: AnchorError line of another code

- **WHEN** `meta.err` holds `Custom: 7` and the only AnchorError log line holds `Error Number: 6040`
- **THEN** the row SHALL NOT state the name of error 6040

#### Scenario: AnchorError line of a program that did not fail

- **WHEN** `meta.err` holds `Custom: 6040`, and the only AnchorError log line with `Error Number: 6040` comes from a program that succeeded, or no `Program <address> failed` line shows which program failed
- **THEN** the row SHALL NOT state the name in that line

### Requirement: A balance-change outcome SHALL state the net change of the first signer whose balance changed

The subject SHALL be the first signer, in signer order, with a net change that is not zero. The SOL change of the fee payer SHALL exclude the fee. The token change SHALL be the sum per mint of the `generateTokenBalanceRows` rows that the subject owns, so the row and the Tokens card state the same deltas. A token account that the transaction closes SHALL count for the owner of its pre balance entry. A token account whose owner changes SHALL count its pre amount for the owner of its pre balance entry and its post amount for the owner of its post balance entry, so the row and the Tokens card can state different deltas for that account. The outcome SHALL hold a paid list and a received list, and the row SHALL name no receiver.

#### Scenario: Subject pays one asset and receives another

- **WHEN** a successful transaction lowers the fee payer's SOL balance by 0.000042665 SOL beyond the fee and raises a token balance of the fee payer by 270.363287
- **THEN** the row SHALL show 0.000042665 SOL as paid and 270.363287 of that mint as received

#### Scenario: Token account changes owner

- **WHEN** the fee payer sends 4 of the 10 tokens in its token account and makes the second signer the owner of that account
- **THEN** the row SHALL show the fee payer as the subject with 10 tokens as paid

#### Scenario: Transfer of SOL

- **WHEN** the fee payer's SOL balance falls by 1.000005 SOL, the fee is 0.000005 SOL, and the balance of exactly one other account rises, by 1 SOL
- **THEN** the row SHALL show 1 SOL as paid, an empty received list, and no receiver

#### Scenario: Transaction without a token balance list

- **WHEN** the RPC returns a `meta` without the pre or the post token balance list, and the fee payer's SOL balance falls
- **THEN** the kind SHALL be `calls`

#### Scenario: Two token accounts of one mint

- **WHEN** the subject owns two token accounts of one mint, and their deltas are -5 and -2
- **THEN** the row SHALL show 7 of that mint as paid, once

#### Scenario: Token account that the transaction closes

- **WHEN** the subject owns a token account that holds 4 tokens, and the transaction closes it, so the account has a pre balance entry and no post balance entry
- **THEN** the row SHALL show 4 of that mint as paid

#### Scenario: Move between two accounts of the subject

- **WHEN** the fee payer moves 3 tokens between two token accounts it owns and no other balance of a signer changes beyond the fee
- **THEN** the kind SHALL be `calls`

#### Scenario: Fee payer pays the fee only and another signer pays

- **WHEN** the fee payer's balance changes by the fee only, and the second signer's token balance falls by 10
- **THEN** the subject SHALL be the second signer, and the row SHALL name that signer

#### Scenario: Mint outside the token list

- **WHEN** the token list does not hold the mint of a paid amount, and the Metaplex metadata of the mint holds the symbol `USDC`
- **THEN** the row SHALL show the address of the mint and SHALL NOT show `USDC`

### Requirement: The row SHALL state the top-level instructions by the names the page already resolves

The names SHALL come from `useTransactionInstructionNames`. An instruction with no name SHALL show as a link to the address of its program. The row SHALL omit Compute Budget instructions when the transaction holds another instruction, SHALL list at most three instructions in transaction order, and SHALL state the count of the others.

#### Scenario: Named instruction

- **WHEN** a successful transaction changes no balance of a signer beyond the fee and its one instruction besides Compute Budget resolves to `Pyth: Update Price`
- **THEN** the kind SHALL be `calls`, and the row SHALL state `Pyth: Update Price`

#### Scenario: No name source

- **WHEN** no name source resolves a program name or an instruction name for any instruction besides Compute Budget
- **THEN** the row SHALL link the address of each program

#### Scenario: One named and two unnamed instructions

- **WHEN** the transaction holds three instructions besides Compute Budget, the first resolves to `Pyth: Update Price`, and no name source resolves a name for the two others
- **THEN** the row SHALL state `Pyth: Update Price` and SHALL link the address of the program of each of the two others

#### Scenario: Five instructions

- **WHEN** the transaction holds five named instructions besides Compute Budget
- **THEN** the row SHALL list the names of the first three in transaction order and SHALL state that two more exist

### Requirement: Text from a program SHALL render as plain text

The row SHALL render each instruction name, error name and error message as plain text, never as markdown or HTML.

#### Scenario: Error message with markup

- **WHEN** an AnchorError message holds `<a href="https://example.com">claim</a>`
- **THEN** the row SHALL show those characters and SHALL render no link

### Requirement: The summary card SHALL send the class of each viewed transaction to GA4

The summary card SHALL send one event per viewed transaction with the class and the transaction version, after the details fetch and the IDL names fetch settle. A failed IDL names fetch counts as settled, so a retry that names the code later sends no second event. The class SHALL be derived from the outcome: the cause of a `failed` outcome; `paid-and-received`, `paid` or `received` for a `balance-change` outcome, by which of its two lists hold an amount; `calls-named` for a `calls` outcome with at least one named instruction, and `calls-unnamed` with none; `unknown`.

#### Scenario: Reader opens a failed transaction

- **WHEN** the row renders the cause `program-error-code` for a version 0 transaction and both fetches have settled
- **THEN** the browser SHALL send one event with that class and that version, and a refresh of the same card SHALL NOT send a second event

#### Scenario: IDL names settle after the first render

- **WHEN** the row first renders the cause `program-error-code`, and the IDL names fetch then settles with a name for the code
- **THEN** the browser SHALL send one event, with the class `program-error-named`, and SHALL send no event with `program-error-code`

#### Scenario: IDL names fetch fails, then a retry names the code

- **WHEN** the row renders the cause `program-error-code`, the IDL names fetch fails, and a retry then returns a name for the code
- **THEN** the browser SHALL send one event, with the class `program-error-code`, and the row SHALL show the name

#### Scenario: Successful transaction with no details

- **WHEN** the status holds no `err` and the details fetch returns no transaction
- **THEN** the browser SHALL send one event with the class `unknown`, and the summary card SHALL render no `Outcome` row

#### Scenario: One named and two unnamed instructions

- **WHEN** a `calls` outcome holds one named instruction and two unnamed instructions
- **THEN** the class SHALL be `calls-named`
