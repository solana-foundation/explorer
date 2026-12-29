# Show every token amount exactly, from one bigint `TokenAmount`

## Context

Each page turned a raw token amount into text with its own `Number` or `BigNumber` arithmetic. An amount showed as `5e-8`, lost digits above 2^53, or had 23 decimal places for an 8-decimal mint with a scaled UI amount multiplier.

## Why

A raw token amount is a u64, and a `Number` holds a u64 exactly only up to 2^53. The explorer parses a raw amount into a bigint `TokenAmount` where it reads the RPC response, and `formatTokenAmount` turns a `TokenAmount` into text. `toUiAmount` scales a raw amount as the token program does: an `f64` product, truncated toward zero.

A token account row and a holdings row format the `uiAmountString` that the RPC sends, with `formatUiAmount`.

Alternatives considered:

- **Format the RPC `uiAmountString` on every page.** Rejected. An instruction amount, a mint supply and a `transfer` amount have no `uiAmountString`, so those pages need the raw amount.
- **Multiply by the multiplier as an exact decimal.** Rejected. The product differs from the RPC `uiAmountString` in 18 of 200,000 random amounts below `1e13` base units, for the multiplier `1.007474126658766`.
- **Keep `uiTokenAmount` and parse the amount in each card.** Rejected. A card that skips the parse prints a `Number`.

The trade-off: the token balances of `TransactionWithMeta` no longer match web3.js `ParsedTransactionWithMeta`, and `JSON.stringify` throws on a token balance, and on a parsed instruction with a `maximumFee`, because each holds a bigint.

## What Changes

- `adaptParsedTransaction` parses each token balance into a `TransactionTokenBalance`, whose `tokenAmount` holds a bigint amount.
- The token account, mint and token instruction structs parse `amount`, `supply` and `maximumFee` with `BigIntFromUnsignedInteger`.
- `adaptParsedTransaction` keeps a `maximumFee` of a parsed instruction as a bigint. The RPC sends this u64 as a JSON number.

## Impact

- The `transaction-details` spec names the token balances as the second difference from web3.js `ParsedTransactionWithMeta`.
- A token balance row, a token instruction card and the amount rows of a token account show thousands separators and no trailing zeros.
