# Proposal: State the outcome of every transaction in the summary card, with no language model

## Context

Code facts were read at `fc1390db9`.

- The transaction page shows decoded instructions, balances and logs. A reader who does not know the programs must read every instruction card to learn what the transaction did.
- [`add-transaction-explanation`](../add-transaction-explanation/proposal.md) proposes a card that a language model writes. The Outcome row of this change uses no language model.
- The `Status` row of `SummaryCard` states a failed instruction as `Program Error: "Instruction #3 Failed"`. `getTransactionInstructionError` also returns a message for the error, and `SummaryCard` does not show it.
- `getTransactionInstructionError` returns the message `Unknown instruction error` for an error name that `instructionErrorMessage` does not hold.
- The page already holds every input of a statement about the outcome:
    - `SummaryCard` reads `meta.err`, `meta.fee`, `meta.preBalances` and `meta.postBalances`.
    - `generateTokenBalanceRows` returns the `owner`, the `mint`, the `decimals` and the raw `preAmount` and `postAmount` of each token account.
    - `useTransactionInstructionNames` returns the program name and the instruction name of each top-level instruction, from `NAME_SOURCES` and the program's IDL.
    - `meta.logMessages` holds the log lines. Anchor writes the name and the message of an error to one line.
- The inputs arrive from three fetches: the status, the details and the IDL names.
    - `SummaryCard` renders when the status fetch returns. The status holds `err`.
    - The details fetch returns `meta` and the instructions. It can return no transaction.
    - `useProgramIdlNames` returns an empty map while its fetch is open, and the same empty map when no IDL exists.
- `meta.err` holds the index of the failed top-level instruction. The custom code can come from a program that the instruction called. `parseProgramLogs` returns the invocations with the program address of each, and the `failed` entry of each failed invocation.
- `ProgramIdlNames` holds the program name and the instruction names of an IDL. It does not hold the error names. `resolveIdlError` in `app/features/idl/interactive-idl` finds an error of one IDL by its code.
- `getInstructionSummaries` removes the Compute Budget instructions with `isComputeBudgetProgramId`.
- `Address` with `fetchTokenLabelInfo` reads the name of a mint through `useTokenInfo`, which requests the token list with `includeOnChainFallback: false`. `useTokenInfos` of the Tokens card requests `includeOnChainFallback: true`, so the unit after a balance in that card can come from Metaplex metadata, which the update authority of the mint writes.
- The receipt feature, which `SummaryCard` links through `ViewReceiptButton`, states the sender, the receiver and the amount of a transfer from the parsed instructions. `isJitoTransfer` removes a Jito tip from the transfers.
- `app/@analytics/default.tsx` calls `gtag('config', id)`. GA4 then sends a `page_view` with the page URL, and the URL of a transaction page holds the signature.
- `SummaryCard` renders for every transaction version. `@explorer/entity-inspector`, which fetches and decodes the transaction for the model card, reads the legacy version, version 0 and version 1 at that commit. `baee7bb59` added version 2.

### Measured

A script outside the repository read every transaction of four finalized mainnet blocks, removed the vote transactions, and put each of the others into exactly one row.

```
1,726 transactions, slots 478,696,592 to 478,699,592

  failed                                                              792   45.9%
    the error is not an instruction error                               2
    a built-in instruction error                                       20
    a custom code, and the logs hold an AnchorError line               82
    a custom code, and the program's Anchor IDL names the code         26
    a custom code, and nothing names it                               662   38.4%

  succeeded, a balance of the fee payer changed                       398   23.1%
    paid one asset and received one asset                             229
    paid and received, three or four assets                             7
    paid one asset, and one other account received that amount        132
    paid one asset, and no single account received that amount          9
    paid two or more assets                                             3
    received only                                                      18

  succeeded, no balance of the fee payer changed                      536   31.1%
    a balance of another signer changed                                 6
    a name source exists for at least one program                      34
    no name source exists for any program                             496   28.7%
```

- The rows are the rows of the script. This proposal has no class for a single receiver, so the 132, the 9 and the 3 are 144 transactions with a paid list only. The 229 and the 7 are 236 transactions with both lists.
- The 662 unnamed custom codes come from 65 programs. The 496 transactions with no name source call 59 programs.
- The last two rows are a lower bound on names. The script knew 17 program addresses and the Anchor IDL account of each program. It did not run `NAME_SOURCES` and did not read a Program Metadata IDL.
- The script read the IDL of the top-level program for the 26. It did not read which program failed.
- 307 of the 934 successful transactions have three or more top-level instructions besides Compute Budget.
- A second sample of 2,093 transactions, slots 478,691,816 to 478,694,816, held 1,233 at version 1.
- The samples are samples of the chain. The transactions that readers open were not sampled, because the analytics of the Explorer were not read.

Another script read a third sample, three finalized mainnet blocks from a public RPC, and removed the vote transactions.

```
587 transactions, slots 478,925,181 to 478,927,181

  failed with a custom code                                           159
    the first `Program <address> failed` log line names
      a program other than the top-level program                        9

  succeeded                                                           418
    more than three top-level instructions besides Compute Budget     130
      the first three all belong to System, Token
        or Associated Token                                            52

  token balance entries                                             3,153
    with no `owner`                                                     0
```

## Why

One pure function returns the outcome of a transaction as one of four kinds. `SummaryCard` renders one `Outcome` row with the sentence of that kind. The function reads only the status and the details that the page already fetched, the instruction names and the IDL error names.

The kinds, in the order the function tests them:

```
kind              holds                                   sentence
failed            a cause, one of:
                    transaction-error                     Failed: <error name>
                    builtin-instruction-error             Failed at #3, <instruction name>: <message of instructionErrorMessage>
                    program-error-named                   Failed at #3, <instruction name>: <error name>. <error message>
                    program-error-code                    Failed at #3, <instruction name>: custom error <code>
balance-change    the subject, a paid list                Paid <amounts>, received <amounts>
                    and a received list                   Paid <amounts>
                                                          Received <amounts>
calls             the top-level instructions              Called <instruction names and program addresses>
unknown           nothing                                 no row
```

- The kind depends on the status and the details only. The IDL names change the cause of a `failed` outcome and the instructions of a `calls` outcome. They do not change the kind.
- The outcome is `unknown` for a successful transaction while the details fetch is open, and when the fetch returns no transaction. A failed transaction with no details is `failed`, with the cause that `err` of the status holds and no instruction name.
- Each instruction of a `calls` outcome holds the name that `useTransactionInstructionNames` returns, or the address of its program when no name source resolves a name.
- The subject is the first signer whose balance changed. The fee payer is the first signer, so the subject is the fee payer for 398 of the 404 sampled transactions with a balance change. The sentence names the subject when the subject is not the fee payer.
- A `balance-change` outcome also lists the instructions, so the program states the action: `Paid ◎0.000042665, received 270.363287 ANSEM. Pump.fun AMM: Buy`. The sentence shows `ANSEM` when the token list holds the mint, and the address of the mint when it does not.
- `program-error-named` takes the name and the message from the AnchorError log line of the failed program. Without that line the cause takes the name from the IDL of the failed program.
- The failed program is the program of the first `Program <address> failed` log line: the invocation of `parseProgramLogs` that holds the first `failed` entry. Without that line the row states no name from an IDL. The top-level program was not the failed program for 9 of 159 sampled custom codes.
- Every sentence holds only values from the transaction, the IDL, the token list and `instructionErrorMessage`.
- The GA4 event holds one class per outcome, derived from the kind: the four causes, `paid-and-received`, `paid`, `received`, `calls-named` when at least one instruction holds a name, `calls-unnamed`, and `unknown`.

A language model adds little at this state:

- **The row has no cost per view.** It needs no route, no key, no cache, no bot check and no spend limit.
- **The words are the part with the least evidence.** The model spike checked 14 headlines of three swaps by hand, and no step sentence or failure sentence. A sentence with valid amounts and the wrong direction passes `parseExplanation`.
- **Where the transaction holds text, the template states the same text.** The amounts, the instruction names and the error names are the facts of a model answer. The model adds the words between them.
- **On the chain, most transactions hold no text to explain.** 662 of the 1,726 sampled transactions failed with a custom code that nothing names, and 496 succeeded with no balance change and no name source. A model input for those 1,158 holds the same code and the same address. The share among the transactions that readers open is unknown.
- **Reader demand is unknown.** A model can join the instructions of a multi-instruction transaction into one sentence. The class counts of the transactions that readers open decide whether that is worth a model call.

Alternatives considered:

- **The model card of `add-transaction-explanation` in place of the Outcome row.** Rejected for the first four reasons above. The last two are unknowns that the class counts settle. The Outcome row does not depend on the card.
- **A separate card above `SummaryCard`.** Rejected: the outcome is one or two lines, and `SummaryCard` already holds the status, the fee payer and the fee that the lines refer to.
- **Keep the failure cause in the `Status` row and add a row for a successful transaction only.** Rejected: one function would render in two places, and the row would be absent for 46% of the sample.
- **Name the action from the balance change: "Swapped", "Bought".** Rejected: the balance change does not prove the action. The instruction name from the program states it.
- **A class that names the receiver.** Rejected: the receipt feature in the same card states the sender, the receiver and the amount from the parsed instructions, and `isJitoTransfer` removes a tip. A second computation from the balance changes counts a tip as a payment, so the row and the receipt could disagree on one page.
- **One union member per class.** Rejected: `paid`, `received` and `paid-and-received` hold the same two lists, and a name or an address is a fact of each instruction. The class of the GA4 event is derived from the lists.
- **The IDL of the top-level program names the custom code.** Rejected: a called program can return the code, and the top-level program can hold another error at the same code.
- **A table of known error codes per program.** Rejected: the IDL of a program already holds its error names, and the table would go out of date with each program upgrade.
- **A table of names for the programs with no name source.** Rejected: 59 and 65 programs fill the two unnamed rows in four blocks, and most have no public name.
- **A second token delta computation.** Rejected: the row and the Tokens card could then disagree on one page. The function sums the rows of `generateTokenBalanceRows`.
- **The unit of `fetchTokenSymbols` after each amount.** Rejected: that unit can come from Metaplex metadata, so the update authority of a mint could put `USDC` into the sentence.
- **No analytics event.** Rejected: the event counts the classes of every view with no script run. The `page_view` hits hold the signatures, so a script over an export of them is a second measurement, for a reader with access to the GA4 property. See the open question "GA4 page paths".
- **Send the event after the last retry of a failed IDL names fetch.** Rejected: SWR calls its retry handler only in the hook that started the request, and two hooks read one IDL names key. GA4 gets a wrong class only when every IDL fetch fails and a retry then succeeds.

## What Changes

- A pure function in `app/features/transaction/lib` returns the outcome of a transaction as a discriminated union on the kind: `failed`, `balance-change`, `calls` or `unknown`.
- `SummaryCard` gains an `Outcome` row below the `Status` row. The `Status` row keeps the `Success` or `Error` badge and no longer holds the error text. The row is absent for an `unknown` outcome.
- `ProgramIdlNames` gains a resolver of error names, next to its resolver of instruction names. The lookup of an IDL error by its code lives in `app/entities/idl`. `formatTransactionError` calls that lookup, and `resolveIdlError` is deleted.
- `useProgramIdlNames` also returns whether its fetch settled.
- A parser in `app/entities/program-logs` reads the name and the message of an AnchorError log line. The failed program comes from the invocations of `parseProgramLogs`.
- The `builtin-instruction-error` sentence states the error name from `meta.err` when `instructionErrorMessage` holds no message for it.
- Each amount renders through `SolBalance` or `formatUiAmount`, as text with no sign and no badge, because the verb states the direction. Each account and mint renders through `Address`, with `fetchTokenLabelInfo` for a mint, so the name of a mint comes from the token list only. Each name and message renders as plain text.
- The row lists at most three instructions, in transaction order, and states the count of the others. It omits Compute Budget with the `isComputeBudgetProgramId` rule of `getInstructionSummaries`.
- `app/shared/lib/analytics` gains one GA4 event that `SummaryCard` sends once per viewed transaction, with the class and the transaction version. An `unknown` outcome has no row, so the row cannot send the event. `SummaryCard` sends the event after the details fetch and the IDL names fetch settle.
- The `transaction-summary` spec gains the requirements for the row.

## Impact

Reach, in the sample of 1,726:

- Every transaction gets a kind and a sentence.
- 568 transactions, 33%, get a sentence with an amount, a name or an error message: 130 failed, 404 with a balance change and 34 with a named call.
- 1,158 transactions, 67%, get the fallback: the custom code with the instruction, or the program address. The share of names is a lower bound.

Wrong or partial output that remains possible:

- A sponsored transaction has a fee payer that is not the account whose balance changed. The subject is then the sponsor, or another signer.
- The SOL change includes the rent of an account that the transaction creates or closes, and a Jito tip. The paid list then holds SOL that the subject did not pay for the action.
- The first three instructions are often setup instructions. 130 of 418 sampled successful transactions have more than three instructions besides Compute Budget, and the first three of 52 of them all belong to System, Token or Associated Token. The row then counts the instruction that states the action among the others.
- While the IDL names fetch is open the row shows the custom code or the program address. The name replaces it when the fetch settles.
- A failed transaction with no details gets the cause from `err` alone: no instruction name, no error name, and the account number in place of the address for `InsufficientFundsForRent`.
- A mint outside the token list shows as an address.
- A token account that the transaction closes has no post balance entry, so the owner of its pre balance entry counts for it. A token account whose balance entries have no `owner` is not counted. `owner` can be undefined in the `TransactionTokenBalance` type. 0 of 3,153 sampled balance entries had no `owner`.
- The author of a program writes its IDL names and its AnchorError messages, so a program can name itself after another program. The Logs card and the instruction cards already show the same text.
- A truncated log can hold no `failed` line. The row then states the custom code with no name from an IDL.
- The row states the instructions of a multi-instruction transaction as a list of names, not as one action.

Code:

- `generateTokenBalanceRows` moves from `TokenBalancesCard.tsx` to `app/features/transaction/lib`, so the pure function of this change does not import a component file. Its callers in `TokenBalancesCard.tsx`, `page-client.tsx` and `InspectorPage.tsx` keep their behavior.
- A mint with a scaled UI amount needs the multiplier of `useScaledUiAmountMultiplier` on the row's amount, as `TokenBalanceRow` applies it.
- `getTransactionErrorReason` in `SummaryCard.tsx` is deleted. Its `InsufficientFundsForRent` link moves to the `transaction-error` sentence.
- The IDL of the failed program is fetched through `useProgramIdlNames`. `useTransactionInstructionNames` calls it only for a program that no other name source names, so a failed program with another name source costs one more IDL fetch. A failed program that is not a top-level program costs one more.
- `formatTransactionError` in `app/features/idl/interactive-idl` changes its lookup call. It and the Logs card show the error name, or `custom program error: 0`, where they showed `Unknown instruction error`.
- The Outcome row adds no server code, no dependency and no environment variable.
- The model card, its route and its environment variables belong to `add-transaction-explanation`.

Open questions:

- **GA4 page paths:** the author has no access to the GA4 property, so the signatures of the `page_view` hits were not classified before the row is built. The event of this change is the first measurement of the classes that readers open. Unverified whether the GA4 property records a client-side route change.
- **Instruction order:** which instructions the row lists first. Transaction order puts the setup instructions first for 52 of 130 sampled transactions with more than three. A rule that lists System, Token and Associated Token last is one candidate, and no rule was measured.
- **Program Metadata IDL:** unmeasured how many of the 662 unnamed custom codes a Program Metadata IDL names. A run of `useProgramIdlNames` over the 65 programs settles it.
- **IDL of the failed program:** unmeasured how many of the 26 custom codes that an Anchor IDL names keep the name when the IDL is the IDL of the failed program.
- **GA4 dimensions:** the class and the version need a registration as custom dimensions in the GA4 property. Without it the reports do not show them.
