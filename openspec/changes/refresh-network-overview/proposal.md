## Context

The dashboard shares cluster selection and RPC providers with the rest of Explorer. A request to change clusters can arrive while a block is loading.

## Why

Readers need to compare throughput, slot duration and epoch progress before opening a block. The previous layout placed supply first and split these measures across two tables. Embedding the standalone prototype would duplicate cluster state and polling.

## What Changes

- Reuse the cluster providers and keep the global search and existing routes.
- Render TPS history as SVG with keyboard and pointer controls. A custom chart reduces client dependencies but requires explicit handling of missing samples and focus.
- Load signatures for five recent slots at first, then sample one block every 15 seconds. This adds RPC traffic, so pause requests in hidden tabs and limit retained signatures.
- Use the same graphite palette for the shared navigation, tables and cards.

- Route public cluster reads through the application because public nodes can refuse browser requests. Keep configured endpoints and custom clusters direct.

## Impact

The dashboard uses public RPC methods. Activity can fail independently of cluster statistics. The existing detail links preserve the selected cluster.
