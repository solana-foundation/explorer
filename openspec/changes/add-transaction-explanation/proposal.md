# Proposal: Explain a transaction in plain English with a language model

## Context

Code facts were read at `fc1390db9`, except where a line names another commit.

- The transaction page shows decoded instructions, balances and logs. A reader who does not know the programs must read every instruction card to learn what the transaction did.
- Solscan shows an "AI Explanation" on its transaction page, behind a login. The Explorer has no login, so something other than an account must bound the cost of a model call.
- `@explorer/entity-inspector` fetches and decodes a transaction on the server for `/mcp`. Its payload has no balance changes and no token symbols.
- `/mcp` returns the whole inspector payload to its clients, so a field added to the payload is a change for every MCP client.
- The inspector reads a finalized transaction of the legacy version, version 0, version 1 and version 2. The transaction page reads the same versions. Version 2 was read at `baee7bb59`, which added it to both.
- The sender of a transaction writes its memos, its program logs and the Metaplex metadata of its tokens. `lookupTokenInfos` reads token symbols from Jupiter, which also lists unverified tokens.
- `generateTokenBalanceRows` pairs the pre and post token balances for the Token Balances card inside `app/`. A package cannot import from `app/`.
- `AGENTS.md` requires `superstruct` for runtime validation. `superstruct` produces no JSON Schema.
- `botIdMiddleware` passes a request that has no `x-is-human` header, so a script that calls an `/api/*` route directly is not checked. Bot Filter is active at `challenge`. No route in `app/api` checks which site a request comes from.
- A browser sends `Sec-Fetch-Site: same-origin` on a `fetch` to its own origin, and no `Origin` header on a same-origin `GET`.
- The CDN caches a response by its full URL, query string included.
- Base58 addresses take 11,585 of the 20,866 bytes in the inspector payload of the Solscan example, [`5DUyKAoi…oPXKdooPrWnhoB`](https://solscan.io/tx/5DUyKAoiJK1teBs1d3UGX2W1q3TdoUndiV2s5SEoTmdDbKdQ3C3QDT2g4UKEubUpG7foypAmZoXPXKdooPrWnhoB).

### Measured

Two scripts outside the repository produced these numbers. The first ran the model input, the model call and `parseExplanation` of [`design.md`](design.md). The second classified random transactions and called no model.

The spike figures are not values of the shipped feature:

- The repository holds them since `3cf60b77c`. No record names the prompt that the spike ran, so it can differ from the prompt of that commit.
- The model input of the spike held program log lines. The model input of the feature holds none.
- No later prompt was measured, and neither was the default model.

```
Spike: 20 mainnet transactions, 5 calls each, claude-haiku-5-5 through Claude Code print mode

  accepted answers             97 of 100
  rejected answers              3 of 100   each has a reference such as @a0 in a text segment
  with compute unit log        84 of 100   13 answers stated a compute unit count as a number
    lines in the input
  index outside its list,       0 of 200   over both runs
    address in text,
    wrong failure field
  swap headline sides          14 of 14    three swaps, compared by hand with the balance changes

  model input                  median 2,967 bytes, max 10,167 bytes
  output                       mean 1,640 tokens, max 3,573 tokens, thinking included
  time to answer               median 7.0 s, 90th percentile 12.1 s, max 16.5 s
  cost                         $0.00138 per call, with about 1,100 input tokens of Claude Code overhead

Random sample: 200 transactions from four mainnet blocks, slots 478,673,331 to 478,676,331

  version 1                                      107   54%   none in the spike
  failed                                          94   47%
  success, the signer's balance changed           40   20%   17 pay one asset and receive another
  success, no balance change, no decoder      34 to 64       nothing names an action;
                                                             30 are version 1
```

- The calls went through Claude Code, not through the chat completions API that the route calls. The token counts, the time and the cost of a direct API call were not measured.
- The 200 transactions are a sample of the chain. The transactions that readers open were not sampled, because the analytics of the Explorer were not read.
- The UTL list returned no symbol for the token of each of the three swaps.

## Why

The server generates the explanation from a transaction it fetched itself. A language model returns structured output. The model does not write an address or an amount. It writes an index into a list that the server built from the transaction, and the server fills in the value.

- Readers use an explorer to check what other tools claim, so a wrong address or amount is the most harmful failure. With index segments, every address and amount on the card is a value the server read from the chain. The model writes only the words.
- A server fetch keeps visitor text out of the prompt, and lets the CDN cache the answer by URL.
- A click starts the request, so the cost follows the readers who want an explanation.
- The model input holds a reference such as `@a12` in place of every address, and the reference is the index. The model has no address to copy and no list to search.
- One `fetch` to an OpenAI-compatible chat completions API calls the model. Three environment variables hold the URL, the key and the model id, so each environment chooses its provider with no code change.

Alternatives considered:

- **Free-form markdown output.** Rejected: the model can write an address or an amount that is not in the transaction, and the reader cannot tell it from chain data.
- **The model writes each address and amount, and the server compares it with the input.** Rejected: one wrong character in a base58 address rejects the whole answer.
- **The model input keeps the addresses, and the model finds each index.** Rejected: an index that is off by one passes `parseExplanation` and shows a real but wrong account.
- **The browser posts the parsed transaction.** Rejected: any client can then put any text into the prompt, and the CDN does not cache a `POST`.
- **Generate on page load.** Rejected: every page view becomes a model call.
- **Call one provider's SDK directly.** Rejected: a change of provider rewrites `generateExplanation()` and the schema wiring.
- **The AI SDK.** Not taken: it adds `ai` and one package per provider, and the OpenAI wire format already covers the providers in use. The cost is no provider-side structured output, so the struct alone decides what the route accepts.
- **Vercel AI Gateway with one key.** Rejected: all model spend then goes through the Vercel team account.
- **An error status for a rejected answer.** Rejected: an uncached error makes every click on that transaction a model call.
- **A same-site check inside the route, or a check of the `Origin` header.** Rejected: a CDN cache hit does not run the route, and a browser sends no `Origin` on a same-origin `GET`. A firewall rule on `Sec-Fetch-Site` runs before the cache.
- **Add balance changes to the inspector payload.** Rejected: every MCP client would receive a payload change that this feature does not need.
- **A second token balance pairing in the inspector.** Rejected: the Token Balances card and the explanation card could disagree on one page. The inspector computes each change from the raw `amount` and `decimals`, which hold no multiplier of a scaled UI amount. The explanation card applies the current multiplier, as the Token Balances card does.
- **One `zod` schema for the provider and for the parse.** Rejected: `AGENTS.md` requires `superstruct`. The cost is two definitions of one shape.
- **Explain a confirmed transaction.** Rejected: a dropped fork would leave a wrong explanation in the cache, or the route would need a cache duration of its own for a window of about 32 slots.
- **Devnet and testnet at launch.** Rejected: a transaction on those clusters costs nothing to send, so sender-written logs and uncached requests are free to produce.
- **Memo text in the model input.** Rejected: spam transactions carry memos with a domain to visit, and the model can repeat the domain on the card.
- **Accept any number in a `text` segment.** Rejected: most program arguments are raw integers in the model input, so the model can write `270363287` for an amount of 270.363287. The rule allows up to three digits, so "2 of 3 signers" passes.
- **Filter the log lines and send the rest.** Rejected: the raw text of each accepted line still reaches the model. A parser with a closed list of events leaves an unknown line out by default.
- **`linkify-it` or `linkifyjs` for the links in an answer.** Rejected: of 67 test cases, they missed 10 and 11. `tldts` with the name service suffixes missed one, a reserved suffix that nobody can register.
- **A second model call that judges the logs or the answer.** Rejected: the injected text can address the judge too, and each explanation then costs two calls.
- **Keep the compute unit log lines in the model input.** Rejected: a compute unit count has no reference, and 13 of 100 answers stated one and were rejected.
- **Replace a reference in a `text` segment with an index segment.** Rejected: some of these sentences describe the input, for example "a nonce account, @a5 in the input", and stay wrong with an address in place of the reference. The reject case costs 3 of 100 answers.

## What Changes

[`design.md`](design.md) holds the request flow, the types, the limits, the abuse controls and the code layout. [`specs/transaction-explanation/spec.md`](specs/transaction-explanation/spec.md) holds the requirements.

- The header of the Summary card shows an Explain button. A click opens the explanation card under that header and requests `GET /api/transaction-explanation/<version>/<cluster>/<signature>`.
- The route fetches and decodes the finalized transaction with `@explorer/entity-inspector`, builds the model input, calls the configured model, and parses the answer with `parseExplanation`.
- The model input holds references in place of addresses and amounts. It holds no memo text, no on-chain token symbol, and no raw log line.
- The CDN caches each answer by version, cluster and signature.
- The firewall denies a request that is not same-origin, limits requests per IP, and keeps Bot Filter on the route. The route refuses a request that BotID does not verify.
- Each provider key has a spend limit. Past it the card shows that explanations are paused.
- The card sends three GA4 events: requested, shown and failed.
- `NEXT_PUBLIC_TRANSACTION_EXPLANATION_ENABLED` turns the feature on. The feature also needs `NEXT_PUBLIC_BOTID_ENABLED` and a provider key in `TRANSACTION_EXPLANATION_API_KEY`. The model id and the provider URL have defaults: GLM 5.3 Flash at Nous. `NEXT_PUBLIC_TRANSACTION_EXPLANATION_CACHE_VERSION` is optional, and a new value stops the use of every cached answer. The card renders on mainnet only.

## Impact

Each figure of the spike comes from an earlier prompt and another model input, as "Measured" states. The shipped prompt is unmeasured.

Reach:

- The spike held no version 1 transaction, and version 1 is 54% of the random sample. The answer rates above are not measured for version 1.
- No real version 2 transaction has been explained yet.
- The explanation names no action for a transaction whose instructions have no known name. The headline then states that the signer called a program.
- A token that Jupiter does not list as verified has no name in the model input, so the model writes "a token" for it.
- A reader waits for the model after the click: 7.0 s at the median in the spike.
- `parseExplanation` rejected 3 of 100 answers in the spike. The card then says that it could not explain the transaction, and the CDN holds that answer for 15 minutes.

Cost:

- An answer built after a failed IDL or token lookup is cached for 15 minutes, so a reader can get the weaker answer for that time after an outage ends. Without `JUPITER_API_KEY` every token lookup fails.
- One uncached explanation with `claude-haiku-5-5` cost $0.00138 in the spike, or about $14 per 10,000. No other model was measured.
- At an example rate limit of 10 requests per 60 s, one IP address can start 14,400 model calls per day, about $20 with `claude-haiku-5-5`.
- A visitor who passes BotID can reach the spend limit alone. Past the limit the card is paused for every reader until the limit resets.
- Monthly cost is unknown, because transaction page traffic was not read.

Wrong output that remains possible:

- A program or error name reaches the model, so a crafted name can put a few words into the prompt. The parser of the answer rejects a link, a domain, and a handle.
- A valid index in the wrong place shows a real amount next to the wrong step. The hand check found none in the headlines of three swaps, and covered no other transaction.
- A raw integer of up to three digits passes the rule for numbers in text. Accepted answers in the spike hold "45 lots" and "a commission of 3".
- A program with no explorer name gets its IDL name as a label, so the parse allows the digits in that name. The upgrade authority of the program writes the IDL, so the upgrade authority chooses text that the model can repeat on the card.
- The "AI-generated" label is the only control for a misleading sentence.

Code and platform:

- The pairing of `generateTokenBalanceRows` moves to `@explorer/utils`. The rows of the Token Balances card must stay the same.
- The `/mcp` payload does not change.
- The `Sec-Fetch-Site` rule holds for browsers only. Bot Filter and `checkBotId()` are the controls for any other client. Safari sends the header from version 16.4.
- GA4 receives the signature of each transaction a reader asks to explain. `receipt.ts` already sends the signature for receipt events.
- A step links to top-level instructions only.
- The free text of a program log does not reach the model. The card says that the reason is not known when only that text states it.

Open questions:

- **Model or template:** whether a model is needed for the headline. A template can build the headline of a swap or a transfer from the signer's balance changes, with no model call. The share of each kind among the transactions that readers open settles it.
- **Model:** whether the default model `z-ai/glm-5.3-flash` reaches the reject rate that the eval must set. No answer of it was measured. It always reasons, and its reasoning counts towards `MAX_OUTPUT_TOKENS` and `MODEL_TIMEOUT_MS`. The spike gives one value: `claude-haiku-5-5` at 3 rejected answers of 100.
- **Eval:** an eval workflow that calls the real model on a fixed set of transactions, in `solana-foundation/explorer` only, is not built in this change. It needs provider keys as secrets of that repository.
- **Limits:** the values of `MAX_INPUT_BYTES`, `MAX_OUTPUT_TOKENS` and `MODEL_TIMEOUT_MS`. The spike's largest values are 10,167 bytes, 3,573 tokens and 16.5 s. A sample of large transactions was not measured.
- **Rate limit and spend ceiling:** the firewall rule's count and window, and the monthly limit at each provider.
- **Cache across deployments:** unverified whether the CDN keeps a cached function response after a new deployment. Two requests to one URL with a deployment between them settle it. If the CDN drops the cached response, the route can store each answer in Runtime Cache on a miss. This change does not build that.
- **BotID:** unverified whether `/api/*` in `botIdProtectedRoutes` matches the route's path, whether a second `checkBotId()` call in one request returns the same result, and which level to use, Basic or Deep Analysis. One request on a preview deployment settles the first two.
- **Provider errors:** Nous Research publishes no error reference that was found, so it is unverified which error it returns past its spend limit. It is also unverified whether the OpenAI-compatible endpoint of Anthropic keeps the spend-limit message and code that Anthropic documents for its Messages API. The body in the Sentry event of the first such failure settles both.
