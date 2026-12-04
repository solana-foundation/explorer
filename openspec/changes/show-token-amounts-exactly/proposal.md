# Show every token amount exactly, from one bigint `TokenAmount`

## Context

Each page turned a raw token amount into text with its own `Number` or `BigNumber` arithmetic, so the pages disagreed. An amount showed as `5e-8`, lost digits above 2^53, had padded zeros on some pages, and had up to 23 decimal places for an 8-decimal mint with a scaled UI amount multiplier.

## Why

A raw token amount is a u64, and a `Number` holds a u64 exactly only up to 2^53. The explorer parses every raw amount into a bigint `TokenAmount` where it reads the RPC response, and one function, `formatTokenAmount`, turns a `TokenAmount` into text.

`toUiAmount` scales a raw amount the way the token program does: an `f64` product, truncated toward zero. The RPC builds `uiAmountString` the same way, so the explorer shows the same amount as the RPC for a token account.

Alternatives considered:

- **Format the `uiAmountString` that the RPC sends.** Rejected. An instruction amount, a mint supply and a `transfer` amount have no `uiAmountString`, so the pages would keep a second path for raw amounts.
- **Multiply by the multiplier as an exact decimal.** Rejected. The product differs from the RPC `uiAmountString` in 18 of 200,000 random amounts below `1e13` base units, and in 11,000 of 200,000 below `4.4e15`.
- **Keep `uiTokenAmount` in the token balances of `TransactionWithMeta`, and parse the amount in each card.** Rejected. Each card would parse the same string, and a card that skips the parse would print a `Number`.

The trade-off: `TransactionWithMeta` no longer matches web3.js `ParsedTransactionWithMeta` in its token balances, and `JSON.stringify` throws on a token balance because it holds a bigint.

## What Changes

- `@entities/token-amount` holds `TokenAmount`, `parseTokenAmount`, `toUiAmount`, `formatTokenAmount` and `formatUiAmount`.
- `adaptParsedTransaction` parses each token balance into a `TransactionTokenBalance`, whose `tokenAmount` holds a bigint amount.
- The token account, mint and token instruction structs parse their amounts with `BigIntFromUnsignedInteger`.

## Impact

- The `transaction-details` spec names the token balances as the second difference from web3.js `ParsedTransactionWithMeta`, after the version.
- A token balance row shows thousands separators and no trailing zeros, so it does not render exactly as before.
