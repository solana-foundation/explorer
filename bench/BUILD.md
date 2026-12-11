> Gzipped first-load sizes from `.next/diagnostics/route-bundle-stats.json`, rounded to reduce noise; a cell keeps its previous value while fresh bytes round within one step of it. `Size` is First Load JS minus the chunks shared by all routes; routes with no client JS show `—`.

| Type | Route | Size | First Load JS |
|------|-------|------|---------------|
| Static | `/` | 120 kB | 440 kB |
| Static | `/_not-found` | 0 B | 320 kB |
| Dynamic | `/address/[address]` | 490 kB | 800 kB |
| Dynamic | `/address/[address]/account-data` | 500 kB | 810 kB |
| Dynamic | `/address/[address]/anchor-account` | 460 kB | 770 kB |
| Dynamic | `/address/[address]/attestation` | 450 kB | 770 kB |
| Dynamic | `/address/[address]/attributes` | 450 kB | 770 kB |
| Dynamic | `/address/[address]/blockhashes` | 450 kB | 770 kB |
| Dynamic | `/address/[address]/compression` | 460 kB | 770 kB |
| Dynamic | `/address/[address]/concurrent-merkle-tree` | 450 kB | 770 kB |
| Dynamic | `/address/[address]/domains` | 450 kB | 770 kB |
| Dynamic | `/address/[address]/entries` | 450 kB | 770 kB |
| Dynamic | `/address/[address]/feature-gate` | 450 kB | 770 kB |
| Dynamic | `/address/[address]/idl` | 590 kB | 900 kB |
| Dynamic | `/address/[address]/metadata` | 450 kB | 770 kB |
| Dynamic | `/address/[address]/nftoken-collection-nfts` | 450 kB | 770 kB |
| Dynamic | `/address/[address]/program-multisig` | 450 kB | 770 kB |
| Dynamic | `/address/[address]/rewards` | 450 kB | 770 kB |
| Dynamic | `/address/[address]/security` | 460 kB | 770 kB |
| Dynamic | `/address/[address]/slot-hashes` | 450 kB | 770 kB |
| Dynamic | `/address/[address]/stake-history` | 450 kB | 770 kB |
| Dynamic | `/address/[address]/subscriptions` | 450 kB | 770 kB |
| Dynamic | `/address/[address]/token-extensions` | 460 kB | 780 kB |
| Dynamic | `/address/[address]/tokens` | 470 kB | 780 kB |
| Dynamic | `/address/[address]/transfers` | 460 kB | 780 kB |
| Dynamic | `/address/[address]/verified-build` | 460 kB | 770 kB |
| Dynamic | `/address/[address]/vote-history` | 450 kB | 770 kB |
| Dynamic | `/api/ans-domains/[address]` | — | — |
| Dynamic | `/api/domain-info/[domain]` | — | — |
| Dynamic | `/api/feature-activation-slot` | — | — |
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
| Dynamic | `/api/transaction-explanation/[version]/[cluster]/[signature]` | — | — |
| Dynamic | `/api/verification/coingecko/[address]` | — | — |
| Dynamic | `/api/verification/rugcheck/[mintAddress]` | — | — |
| Dynamic | `/block/[slot]` | 270 kB | 580 kB |
| Dynamic | `/block/[slot]/accounts` | 250 kB | 560 kB |
| Dynamic | `/block/[slot]/programs` | 250 kB | 570 kB |
| Dynamic | `/block/[slot]/rewards` | 260 kB | 570 kB |
| Dynamic | `/epoch/[epoch]` | 20 kB | 340 kB |
| Static | `/feature-gates` | 50 kB | 370 kB |
| Dynamic | `/mcp` | — | — |
| Static | `/mcp/start` | 30 kB | 350 kB |
| Dynamic | `/og/account/[address]` | — | — |
| Dynamic | `/og/feature-gate/[address]` | — | — |
| Dynamic | `/og/receipt/[signature]` | — | — |
| Dynamic | `/og/tx/[signature]` | — | — |
| Static | `/opengraph-image.png` | — | — |
| Dynamic | `/robots.txt` | — | — |
| Static | `/tos` | 10 kB | 330 kB |
| Dynamic | `/tx/[signature]` | 570 kB | 890 kB |
| Dynamic | `/tx/[signature]/inspect` | 530 kB | 850 kB |
| Static | `/tx/inspector` | 530 kB | 850 kB |