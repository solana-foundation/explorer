# Design: Explain a transaction in plain English with a language model

[`proposal.md`](proposal.md) holds the reasons and the rejected alternatives. [`specs/transaction-explanation/spec.md`](specs/transaction-explanation/spec.md) holds the requirements.

## Reader flow

The Summary card has an Explain button before the other actions in its header. A press opens a panel, the explanation card, between that header and the rows. The next press folds the panel and keeps the answer. The button and the panel render only when all of these hold:

- `NEXT_PUBLIC_TRANSACTION_EXPLANATION_ENABLED` is on
- `NEXT_PUBLIC_BOTID_ENABLED` is on, because the route refuses a request without a BotID challenge result
- the cluster is mainnet
- the transaction status holds the transaction

```
Before the click
  Summary                       [ Explain ] [ View Receipt ] [ Inspect ] [ … ]

Loading: the count of top-level instructions comes from the page
│ ▤ Reading 7 instructions…                                                    │

Ready: the Solscan example; each #n is its real instruction number
┌──────────────────────────────────────────────────────────────────────────────┐
│ SWAP                                                                         │
│ 7xKX…gAsU swapped 0.000042665 SOL for 270.363287 ANSEM                       │
│                                                                              │
│  · Sold the SOL for 270.363287 ANSEM in pool Ays3…N2JR4 #6                   │
│  · Closed the token account Gr4N…e7wT #7                                     │
│                                                                              │
│ Created a temporary account for wrapped SOL.                                 │
│ AI-generated from on-chain data. Check it against the details below.         │
└──────────────────────────────────────────────────────────────────────────────┘

Failed transaction: a failure line, in the error colour, sits between the headline and the steps
```

- Each address renders through `InlineAddress` with `link` and `fetchTokenLabelInfo`, so program names, token labels, nicknames and copy behave as elsewhere on the page, and the address stays in the line of the sentence. In the failure line it renders through `FailedSentenceAddress`, which takes the colour of the sentence and has no nickname button.
- Each amount is in curly quotes. The model writes the text before an amount, so without quotes `2x` before `5 SOL` reads as a part of the amount. A background behind the amount was rejected, because copied text loses it.
- `InlineTokenAmount` marks an unverified token on the card and in the Outcome row. The creator of a token chooses its name, so the name can copy that of another token. A token that `useTokenInfo` does not return shows its address, so it needs no mark.
- Each `#n` scrolls to its instruction card through the anchor that `InstructionCardFrame` already sets, by `getInstructionCardScrollAnchorId`.
- The card has five states. Each failure the browser can see maps to one `reason`, and the same `reason` goes to GA4.

```
idle          the button is enabled
waiting       the transaction is not finalized; the button is disabled
loading
ready         200 { status: 'ok' }
unavailable   reason         from                                           the card says
              rejected       200 { status: 'rejected' }                     could not explain this transaction
              too-large      200 { status: 'too-large' }                    too large to explain
              paused         200 { status: 'paused' }                       paused, try again later, with a retry button
              rate-limited   429 without the challenge header               try again in a minute, with a retry button
              refused        the status of BOT_RESPONSE, or 429 with        could not verify the browser
                             x-vercel-mitigated: challenge
              outdated       410                                            reload the page
              invalid-body   a 200 body that fails the struct               could not load, with a retry button
              error          any other status, a network error,             could not load, with a retry button
                             or a 200 body that is not JSON
```

The browser reads the status code first. It parses a `200` body with a `superstruct` struct of `ExplanationResponse`, because a firewall response is not JSON. It reports a body that fails the struct to Sentry, with the field that failed, because a cached one fails on each retry. Sentry samples browser reports, so the reason `invalid-body` also counts these bodies in GA4.

## Request flow

```
[Explain] ──GET /api/transaction-explanation/<signature>──▶ Vercel CDN
                                                                  │ hit: cached JSON, no model call
                                                                  ▼ miss
  Route handler (Node runtime)
    0. answer 404 when isExplanationEnabled() returns false
    1. refuse a signature that is not valid                                400, no model call
       refuse a query string that isExplanationQuery() refuses             410, no model call
    2. checkBotId(); refuse a bot, a verified bot, and a missing challenge
       a check that throws                                                 503, no model call
    3. inspectTransaction(signature, cluster)   the decoder behind /mcp, over the server RPC; returns the
                                               payload, the balance changes, and the names in the fetched IDLs
    4. build the accounts and amounts lists     the values an index segment can point at
       build the model input                    the payload, the balance changes and the label list
       remove memo text                         see "Sender text"
       parse logs, arguments, and names         see "Sender text"
       replace addresses and amounts            see "References in the model input"
       apply MAX_INPUT_BYTES                    over it: status 'too-large'
    5. generateExplanation()                    one request to the configured provider, returns the model output
    6. parseExplanation()                       replaces each index with its value, returns Explanation<Segment>
    7. the response, by outcome:

    valid answer                            200 { status: 'ok', explanation }   cached for one year
    any 200 response built after a failed   the same body                       cached for 15 minutes
      IDL or token lookup, or without the
      logs of a failed transaction
    input over MAX_INPUT_BYTES              200 { status: 'too-large' }         cached for 15 minutes
    output fails the struct or a reject     200 { status: 'rejected' }          cached for 15 minutes
      rule, is cut at MAX_OUTPUT_TOKENS,
      or the model refuses
    provider spend limit reached            200 { status: 'paused' }            no-store
    not finalized or not found              404                                 no-store
    the RPC fails, or the inspector         502                                 no-store
      cannot read the transaction, or the
      IDL fetch for the error name fails,
      or the transaction has no metadata or
      no token balance list
    no answer within MODEL_TIMEOUT_MS       504                                 no-store
    provider rate limit, overload, or       503                                 no-store
      dropped connection
    provider rejects the key or the         500, and Logger.panic with Sentry   no-store
      request, or the key is unset
```

- `<signature>` is always base58. `fetchExplanation` converts the hex ID of a version 2 transaction with `toTransactionIndexKey`, so both forms of the ID share one cache entry.
- The version of an answer is `PROMPT_VERSION`. The card sends no version for the first one, and `?v=<version>` for any later one, so the CDN does not serve answers from an earlier prompt or an earlier parse.
- The URL does not hold the model, because the model is a setting of the server. After a model change, the cached answers of the previous model stay until the cache version or `PROMPT_VERSION` changes.
- A unit test pins a hash of the prompt to `PROMPT_VERSION`. A change to the prompt fails the test until the hash or the version changes. Before the first production release the version stays `1`, because only previews hold answers. Another unit test pins sample response bodies to it, so a response struct that refuses a cached body needs a new version. No test covers a change to the model input or the parse, which need a new version too.
- `NEXT_PUBLIC_TRANSACTION_EXPLANATION_CACHE_VERSION` adds `-<value>` to the version. A new value and a redeploy leave every cached answer behind. `getExplanationQuery()` builds the query string of the card. The route also accepts the first version as `v`, which opens a second cache entry. It refuses any other query string, so a caller can open at most two entries for a transaction.
- The request names no cluster, because the feature explains mainnet transactions only.
- A cacheable response sets `max-age` for the browser and `s-maxage` for the CDN to the same value. The browser counts the age that a response already has in the CDN, so a shorter `max-age` would often arrive expired.
- Each cacheable response has a `Vercel-Cache-Tag` header with the signature, so an operator can remove the cached answer of one transaction with `vercel cache dangerously-delete --tag`. That command does not reach a copy in a browser. A new cache version does.

## Sender text

The sender of a transaction writes its memos, its program logs and the on-chain metadata of its tokens.

- The model input holds the byte length of a memo, not its text. The server removes the text from the memo instruction's data and from its decode.
- Token symbols in the model input come from `lookupTokenInfos` only, without its on-chain fallback, and for a `verified` token only. The creator of an unverified token chooses its symbol, so the symbol can copy that of another token. Any other mint has no symbol in the model input. `parseSymbol` accepts one word of a few characters that holds no domain, link, or `@`.
- `@entities/untrusted-text` parses each text whose author is unknown into a closed list of variants. The model input is built from the fields of those variants, never from the raw text.
- `parseLogEvents` gives the events of failed invocations: the cause that the runtime states, the name and number of an Anchor error, and a known message of a token program or of the runtime. Any other line is `unrecognised`, and that variant does not hold the line. In four mainnet blocks, 609 of 706 failed transactions had no free text or an Anchor error. The rest can lose a message that only free text holds.
- `parseArgument` gives an address, a number, a boolean, or the variant of an enum. It also gives a value from a closed list: `Some` or `None` of an option, and the name of an instruction in a token batch. It marks any other text, and a list of bytes, as text and does not hold it. A field name or a variant with a space is not a name.
- `parseName` accepts a program, instruction, or error name of at most six words, with no punctuation. A space, `_`, and `-` divide words. A change of case does not, because real error names have up to eight such words. A crafted name can still hold a few words.
- The model input holds at most `MAX_AUTHOR_NAMES` different names that authors chose, and one Anchor error of each failed invocation. Several crafted names together can still form a sentence.
- `@entities/untrusted-text/server`, `model/answer-contract.ts` and `model/parse-explanation.ts` import `server-only`, so a build fails when client code reaches them. `tldts` adds about 49 kB with gzip to a bundle that holds it.
- For a failed instruction, the model input holds the number of that instruction. For a custom error code it also holds the error name from the IDL of the program that the logs report as failed. The IDL fetch has one retry and a three-second limit. When the IDL gives no name, or cannot be read, the model input has none. When the fetch fails, the route answers 502 and makes no model call, so no answer without the name is cached.
- The prompt takes the cause of a failure from the error name, from the name of a built-in error in `err`, or from a failure event. With none of them, the failure line says that the reason is not known, and states no cause. The logs can be truncated before the failed program, so the server does not always look up the name. The line then says what did not happen and that the sender paid only the fee.

## Roles of a loader buffer

The decoder of the BPF Upgradeable Loader calls the buffer `account`, as the RPC does. The model then wrote that a buffer write changes the program account. The model input names the buffer and its authority for `initializeBuffer` and `write`. The other instructions name their buffer already, or take an account that can be a buffer or the data of a program.

## Compute units

A compute unit count has no reference, so `parseExplanation` rejects an answer that states a count of four or more digits.

- No failure event holds a compute unit count.
- The prompt forbids a compute unit count, limit or price and a size in bytes in a `text` segment. The arguments of a Compute Budget instruction stay in the model input.

## References in the model input

```diff
- "program_id": "pAMMBay6oceH9fJKBRHGP5D4bD4sWpmSwMn52FMfXEA", "accounts": ["Gr4N…e7wT", "Ays3…N2JR4"]
+ "program_id": "@a7", "accounts": ["@a12", "@a31"]
```

- The server replaces every account address in the model input with `@a<index>`, the index into `Accounts`. The model input holds no account address.
- The SOL change of the fee payer excludes the fee, as in the Outcome row, so the card and the row state one amount. The model input holds no fee.
- The server marks each balance change, each token amount that the inspector formats as a UI amount, and the SOL amount of each decoded System Program transfer, with `@m<index>`, the index into `Amounts`. The inspector formats a UI amount only for a token-program instruction whose arguments hold both `amount` and `decimals`. Every other decoded amount stays in the model input as a raw integer, has no reference, and cannot appear on the card.
- An amount in the response has no scaled UI amount multiplier. The card applies the current multiplier of the mint when it renders the amount, with `toUiAmount`, as the Outcome row does. A multiplier applied on the server would stay in the cached answer after it changes. The Outcome row scales the two balances and not their difference, so the last digit can differ by one.
- The model input has one label list: the explorer's program name on mainnet or the symbol of a verified token for each account that has one. A program that the explorer does not name on mainnet gets the name that its decoder or its on-chain IDL gives. The model receives the text of a label only. The server keeps the source of each label for `parseExplanation`: the explorer, the token list, or the program. An author chooses the names of a program and of its errors, so those names have the source `program`. The model cannot read a name from an address it does not see.
- An instruction that did not decode gets the names that `resolveNamesFromData` and `applyNameSources` of `@entities/transaction-data` give. They read the IDLs that the inspector already fetched, so naming makes no RPC request. Without a known instruction name, the model input holds only the program.

## Model and keys

```
NEXT_PUBLIC_TRANSACTION_EXPLANATION_ENABLED the flag; the feature is off unless it is "true"
NEXT_PUBLIC_TRANSACTION_EXPLANATION_CACHE_VERSION
                                            a second part of "v" in the request; optional, unset by default
TRANSACTION_EXPLANATION_MODEL               the model id; optional
TRANSACTION_EXPLANATION_API_URL             the base URL of an OpenAI-compatible chat completions API; optional
TRANSACTION_EXPLANATION_API_KEY             the key of that provider
TRANSACTION_EXPLANATION_DEBUG               adds the model input to the report of a rejected answer; optional, DEFAULT_DEBUG when unset

default       DEFAULT_MODEL        DEFAULT_API_URL
other         claude-haiku-5-5     https://api.anthropic.com/v1
```

- `generateExplanation()` sends one `POST <url>/chat/completions` with `fetch`. Anthropic and DeepSeek both serve this wire format, so an environment changes provider with three variables and no code change.
- The request sets `reasoning_effort` to `low`, because the default model always reasons and its reasoning counts towards `MAX_OUTPUT_TOKENS`. Anthropic ignores the field: https://platform.claude.com/docs/en/api/openai-sdk.
- The request sets no `response_format`. Anthropic accepts only `json_schema` there and DeepSeek accepts only `json_object`. The prompt states the output shape, and the struct decides what the route accepts.
- A local run needs `TRANSACTION_EXPLANATION_API_KEY`. The stories of `BaseTransactionExplanation` show each state of the card without a key.
- Anthropic documents its OpenAI-compatible endpoint as a way to test and compare models, not as its production API. A native call per provider is the alternative, at the cost of one code path per provider.

## Response type

```ts
// The lists the server puts in the prompt, next to the inspector payload.
type Accounts = string[]; // every account key of the transaction, lookup-table accounts included, then each other address that a decoded instruction, a balance change or the error holds
type Amount = { asset: "sol"; amount: string } | { asset: "token"; amount: string; mint: string }; // a UI amount
type Amounts = Amount[]; // each balance change, each token amount the inspector formats as a UI amount, and each SOL transfer

// The model writes each sentence as { segments: ModelSegment[] }.
type ModelSegment =
    | { type: "text"; text: string }
    | { type: "account"; index: number } // into Accounts
    | { type: "amount"; index: number }; // into Amounts

// The browser receives Explanation<Segment>. Only parseExplanation builds it.
type Segment =
    | { type: "text"; text: string } // rendered as plain text, never as markdown or HTML
    | { type: "address"; address: string }
    | { type: "amount"; amount: Amount };

type Explanation<S> = {
    kind: "swap" | "transfer" | "stake" | "vote" | "mint" | "deploy" | "other"; // selects the title of the card; "other" has none
    headline: S[];
    steps: { segments: S[]; instructions: number[] }[]; // each instruction except routine setup; one step can hold several instructions
    note: S[] | null; // one sentence about setup, such as a nonce advance
    failure: S[] | null;
};
```

The model writes the headline, each step, the note, and the failure in one shape: an object with `segments`. An earlier prompt asked for a bare list everywhere but in a step. The model of `DEFAULT_MODEL` then wrote the shape of a step for the headline too, and the struct rejected the answer. A parser that accepts both shapes was rejected, because the contract would then allow answers that the prompt does not describe.

Each segment has a `type` tag, so the struct, the parser, and the card tell the variants apart by one field. The parser reads a missing `note` as `null`, so an answer without the field is not rejected.

Native SOL is its own `asset`, because it has no mint. With the wrapped SOL mint, the card would label native SOL as WSOL.

`parseExplanation` rejects the whole answer in these cases:

- the output does not match the struct, or its `headline`, its `failure`, or a step holds only blank text
- an `index` is outside its list
- an `instructions` number is not an instruction of the transaction
- a `text` segment contains a base58 run as long as an address, so the model cannot write an address as plain text. A name from the label list with no valid address in it is exempt, because an error name can be as long
- a `text` segment contains `@`, so the card cannot show a reference in place of its value, also a misspelled one
- the text of a sentence holds a URL, a handle, or a domain that is not in the label list. `tldts` decides what is a domain, from the public suffix list and a short list of name service suffixes such as `sol`. "failed.It" with no space reads as a domain, so the prompt asks for the space. Between two adjacent `text` segments, `parseExplanation` adds the space when a capital follows a full stop.
- the text of a sentence holds a character outside ASCII, a short list of punctuation, and the names in the label list, because such a character can look like an ASCII one
- a digit, a sign, a separator, or `$` touches an amount, because a reader takes it for a part of the amount. An opening bracket is punctuation, so it can touch one.
- the answer has more than `MAX_STEPS` steps, or a sentence has more than `MAX_TEXT_LENGTH` characters
- a `text` segment contains a run of four or more digits, or two digits joined by one separator (`.`, `,`, `'`, `_` or whitespace) such as `270.363287`, `1 000` or `3,4`, after the names in the label list, each word of a name that holds a letter, and the error name are removed from it, longest first, so the model cannot write a raw amount as plain text. A name is split into words at each space, so `Token-2022` is exempt when the label is `Token-2022 Program`. With `Token` removed before `Token 2022 Program`, the digits `2022` remain. A label with no letter is never exempt, so a label `9999.5` does not exempt the amount `9999.5`. A name with the source `program` is exempt only when it holds no such number, so `Raydium CPMM v4` is exempt and `Refund_9999_SOL` is not. The `Custom` error code of the transaction's `err` is exempt, in decimal and in hex, because a failure sentence cites it. It is not exempt inside a longer number, such as the code `1` in `1 000`.
- `failure` is `null` for a failed transaction, or not `null` for any other transaction

The route logs each rejected answer with the case that rejected it, the field, the text or the value that the rule rejected, the start of the raw answer, and the reason that the model gave for its stop. No retry runs.

```ts
type ExplanationResponse =
    | { status: "ok"; explanation: Explanation<Segment> }
    | { status: "rejected" }
    | { status: "too-large" }
    | { status: "paused" };
```

The CDN holds a rejected answer for 15 minutes, so repeated clicks on one transaction in that time make one model call. The time is short because a second model call can return a valid answer.

The CDN holds a response built after a failed IDL or token lookup, from an IDL that cannot be read, or without the logs of a failed transaction for the same 15 minutes. Some lookups fail on every call, such as the token lookup of an environment without `JUPITER_API_KEY`, so `no-store` would let repeated requests for one transaction pay for a model call each time. After an outage, a reader can get the weaker answer until the 15 minutes end.

## Schema

`model/answer-contract.ts` holds one `superstruct` struct of the model output, next to the prompt. `parseExplanation` applies it before it reads an index. The prompt states the same shape as a TypeScript type for the model to read. No JSON Schema goes to the provider.

## Limits

`config.ts` holds the values. The limits of an answer, `MAX_STEPS` and `MAX_TEXT_LENGTH`, are in `answer-contract.ts`, because the prompt states them.

```
MAX_INPUT_BYTES      24,000. The model input as compact JSON. Over it the route makes no model call and returns status 'too-large'.
MAX_OUTPUT_TOKENS    4,096. Passed to the model call. A truncated output fails the struct and is a rejected answer.
MODEL_TIMEOUT_MS     30,000. Aborts the model call. The route returns 504 with no-store.
no retry             the route makes one `fetch` call and never repeats it
```

`too-large` is cached for 15 minutes. It makes no model call, so a repeat costs only the reads. A new `MAX_INPUT_BYTES` then applies without a new `PROMPT_VERSION`.

## Failure reports

- The server sends one Sentry event for each failure, with the signature. A transaction that is not found and a transaction without metadata count as failures. Each kind of failure has its own message, because Sentry groups events by message.
- A failure that needs an operator, such as a rejected key or an unset one, goes through `Logger.panic`. Any other failure is a warning that holds its `kind`. A rejected answer is a warning that holds its `rejectCase`.
- The route flushes Sentry after the response. The Sentry SDK flushes a route handler in webpack builds only, and Vercel can freeze the function before a queued event leaves it.
- The model input is behind `TRANSACTION_EXPLANATION_DEBUG`, because it is needed only while the cause of a rejected answer is not known.
- An answer that is cached for 15 minutes after a failed IDL fetch or without logs has its own kind, `program-idl` or `logs-unavailable`. Without the event, an operator would see only more model calls. An IDL that cannot be read sends no event, because it fails on each request until its author repairs it.
- A refused request sends no event: a `400`, a `401`, a `410`, and the `404` of a feature that is off.
- `lookupTokenInfos` reports its own failed requests, without the signature, so the feature reports only a lookup that throws.
- `toSafeError` reduces an upstream error to its name, its message without hosts, and the first code along its `cause` chain. The `cause` of a transport error names the private RPC host, and the console prints the `cause`.
- A provider reports a spent limit in more than one form. The route reads status `402`, and the two forms that Anthropic documents at https://platform.claude.com/docs/en/api/rate-limits#spend-limits: a `400` whose message starts with a fixed text, and a `429` with the code `enforced_spend_limit_reached`.
- Each provider failure is reported with the status and the first `MAX_ERROR_BODY_LENGTH` characters of the body when the provider answered, with the API key removed.
- Only a failed RPC request has the kind `transaction-fetch`. Any other error of the inspector has the kind `transaction-read`, and its report also holds the call sites of the stack.

## Analytics

`app/shared/lib/analytics/transaction-explanation.ts` follows `receipt.ts`. The browser sends every event, so GA4 counts cached answers too.

```
txexp_requested   { signature }            the reader pressed Explain
txexp_shown       { signature, kind }      the card reached ready
txexp_failed      { signature, reason }    the card reached unavailable; reason is the card's reason
```

- `kind` and `reason` are registered as custom dimensions in the GA4 property. Without the registration the reports do not show them.

## Abuse controls

```
Before the CDN cache, in the firewall
1. Bot Filter at challenge                     no Bypass rule for the route; a client that is not a browser gets 429
2. Deny rule on Sec-Fetch-Site                 a request to the route without `Sec-Fetch-Site: same-origin` is denied,
                                               so another site and a pasted URL cannot call the route or read the cache
3. Rate limit per IP                           for example 10 per 60 s

4. CDN cache per (signature, query)            a repeat view makes no model call; the route accepts two query strings,
                                               so one transaction has at most two cache entries

On a cache miss, in the route
5. checkBotId(), fail closed                   a bot, a verified bot and a missing challenge are refused; a check that throws answers 503
6. Spend limit at each provider, on a key      a hard ceiling; past it the route returns status 'paused'
   that only this route uses
```

- The route's check is separate from `botIdMiddleware`, which passes a request when the check throws and blocks a bot only in challenge mode. A refusal uses `BOT_RESPONSE`.

## Eval and CI

The eval is not built. It needs provider keys as secrets of `solana-foundation/explorer`.

```
ci.yaml                    unit tests replace `fetch`, read no key, and run in every repository
explanation-eval.yml       calls the real model on the eval transactions
    on: workflow_dispatch (input: model), and push to master on server.ts, api/model-provider.ts, model/, and eval/
    if: github.repository == 'solana-foundation/explorer'
```

Each eval transaction has an expected answer, written by a person: its `kind`, and the amounts its headline must hold. The eval calls the model five times per transaction, so 20 transactions give 100 answers. The eval reports, per model:

```
reject rate            answers that parseExplanation rejects, by reject case
kind match             answers whose kind equals the expected kind
headline match         answers whose headline holds exactly the expected amounts
tokens and latency     the input and output tokens from the provider's usage, and the time of each call
```

- The provider keys are secrets of `solana-foundation/explorer` only. The `if` makes the eval job skip in a fork instead of failing on a missing key.
- The eval is not a pull request check. A pull request from a fork gets no secrets, so the eval runs on `master` after the merge, or by dispatch with a candidate model before a model change merges.

## Code layout

The list holds only the files that draw a boundary.

```
packages/utils/src/token-balance-pairs.ts                       the pre and post balances of each token account; moved
                                                                out of generateTokenBalanceRows, which now calls it;
                                                                splitAmountsByOwner for an account that changes its owner
packages/utils/src/safe-error.ts                              toSafeError: an error without its cause, hosts and URLs
packages/entity-inspector/src/transactions/balance-changes.ts   SOL deltas, and token deltas of the @explorer/utils pairs
packages/entity-inspector/src/index.ts                          exports createTransactionInspector(), whose reader returns
                                                                the payload next to the balance changes and the IDL names;
                                                                /mcp serializes payload only
app/features/transaction-explanation/
    config.ts                               EXPLANATION_CLUSTER, PROMPT_VERSION, the default model and API URL, and the
                                            limits that an operator can tune; no secret and no server-only import, because
                                            the card imports it
    env.ts                                  the only reader of the flag and the model id, for the browser and the route
    model/explanation.ts                    Explanation, Segment, ExplanationResponse, the structs of the response
    model/answer-contract.ts                the prompt, the struct of the model output and its limits; server-only
    model/parse-explanation.ts              parseExplanation; server-only
    model/model-input.ts                    buildModelInput: the model input with its references
    server.ts                               explainTransaction(), the entry for the route
    api/model-provider.ts                   generateExplanation(), the provider URL and errors; server-only
    api/lookup-names.ts                     the token symbols and the error name; server-only
    api/fetch-explanation.ts                the browser request; maps each response to a card state
app/entities/untrusted-text/                                    the parsers of text whose author is unknown; server-only
app/api/transaction-explanation/[signature]/route.ts
                                           the HTTP boundary: the request checks, the status codes and the cache times
config/bot-response.mjs                    BOT_RESPONSE, read by the middleware, the route and the browser
app/entity-inspector/server.ts             getTransactionInspector(), and the inspector set-up that /mcp shares
docs/firewall.md                           the rules that live in the dashboard: the deny rule and the rate limit
```
