> Gzipped first-load sizes from `.next/diagnostics/route-bundle-stats.json`, rounded to reduce noise; a cell keeps its previous value while fresh bytes round within one step of it. `Size` is First Load JS minus the chunks shared by all routes; routes with no client JS show `—`.

| Type | Route | Size | First Load JS |
|------|-------|------|---------------|
| Static | `/` | 130 kB | 430 kB |
| Static | `/_not-found` | 0 B | 310 kB |
| Dynamic | `/address/[address]` | 510 kB | 830 kB |
| Dynamic | `/address/[address]/account-data` | 520 kB | 840 kB |
| Dynamic | `/address/[address]/anchor-account` | 490 kB | 800 kB |
| Dynamic | `/address/[address]/attestation` | 480 kB | 800 kB |
| Dynamic | `/address/[address]/attributes` | 480 kB | 790 kB |
| Dynamic | `/address/[address]/blockhashes` | 480 kB | 790 kB |
| Dynamic | `/address/[address]/compression` | 480 kB | 800 kB |
| Dynamic | `/address/[address]/concurrent-merkle-tree` | 480 kB | 790 kB |
| Dynamic | `/address/[address]/domains` | 480 kB | 790 kB |
| Dynamic | `/address/[address]/entries` | 480 kB | 790 kB |
| Dynamic | `/address/[address]/feature-gate` | 480 kB | 800 kB |
| Dynamic | `/address/[address]/idl` | 600 kB | 920 kB |
| Dynamic | `/address/[address]/metadata` | 480 kB | 800 kB |
| Dynamic | `/address/[address]/nftoken-collection-nfts` | 480 kB | 800 kB |
| Dynamic | `/address/[address]/program-multisig` | 480 kB | 790 kB |
| Dynamic | `/address/[address]/rewards` | 480 kB | 790 kB |
| Dynamic | `/address/[address]/security` | 480 kB | 800 kB |
| Dynamic | `/address/[address]/slot-hashes` | 480 kB | 790 kB |
| Dynamic | `/address/[address]/stake-history` | 480 kB | 800 kB |
| Dynamic | `/address/[address]/subscriptions` | 480 kB | 800 kB |
| Dynamic | `/address/[address]/token-extensions` | 500 kB | 800 kB |
| Dynamic | `/address/[address]/tokens` | 490 kB | 810 kB |
| Dynamic | `/address/[address]/transfers` | 490 kB | 810 kB |
| Dynamic | `/address/[address]/verified-build` | 480 kB | 800 kB |
| Dynamic | `/address/[address]/vote-history` | 480 kB | 800 kB |
| Dynamic | `/api/ans-domains/[address]` | — | — |
| Dynamic | `/api/domain-info/[domain]` | — | — |
| Dynamic | `/api/geo-location` | — | — |
| Dynamic | `/api/idl-latest` | — | — |
| Dynamic | `/api/log-drain` | — | — |
| Dynamic | `/api/metadata/proxy` | — | — |
| Dynamic | `/api/ping/[network]` | — | — |
| Dynamic | `/api/search` | — | — |
| Dynamic | `/api/security-txt` | — | — |
| Dynamic | `/api/slot-time` | — | — |
| Dynamic | `/api/sns-domains/[address]` | — | — |
| Dynamic | `/api/squads-vault-check/[address]` | — | — |
| Dynamic | `/api/stake-rewards/[address]` | — | — |
| Dynamic | `/api/supply` | — | — |
| Dynamic | `/api/token-image/[mintAddress]` | — | — |
| Dynamic | `/api/token-info` | — | — |
| Dynamic | `/api/token-info/[mintAddress]` | — | — |
| Dynamic | `/api/token-info/verified` | — | — |
| Dynamic | `/api/token-market-data/[address]` | — | — |
| Dynamic | `/api/token-price/[mintAddress]` | — | — |
| Dynamic | `/api/verification/coingecko/[address]` | — | — |
| Dynamic | `/api/verification/rugcheck/[mintAddress]` | — | — |
| Dynamic | `/block/[slot]` | 260 kB | 580 kB |
| Dynamic | `/block/[slot]/accounts` | 240 kB | 570 kB |
| Dynamic | `/block/[slot]/programs` | 240 kB | 570 kB |
| Dynamic | `/block/[slot]/rewards` | 250 kB | 570 kB |
| Dynamic | `/epoch/[epoch]` | 20 kB | 330 kB |
| Static | `/feature-gates` | 50 kB | 370 kB |
| Dynamic | `/mcp` | — | — |
| Static | `/mcp/start` | 20 kB | 340 kB |
| Dynamic | `/og/account/[address]` | — | — |
| Dynamic | `/og/feature-gate/[address]` | — | — |
| Dynamic | `/og/receipt/[signature]` | — | — |
| Dynamic | `/og/tx/[signature]` | — | — |
| Static | `/opengraph-image.png` | — | — |
| Dynamic | `/robots.txt` | — | — |
| Static | `/tos` | 10 kB | 320 kB |
| Dynamic | `/tx/[signature]` | 560 kB | 890 kB |
| Dynamic | `/tx/[signature]/inspect` | 520 kB | 850 kB |
| Static | `/tx/inspector` | 520 kB | 850 kB |