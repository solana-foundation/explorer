# Firewall

WAF config lives in the [firewall dashboard](https://vercel.com/solana-foundation/explorer/firewall), not the repo;
`vercel.json` was removed in favour of it (`d51617c86`). Never add tokens, project or team IDs, or the Protection
Bypass for Automation secret here.

## Rules to configure

Bot Filter is active at `challenge`, so anything Vercel cannot identify as a browser gets `429` +
`x-vercel-mitigated: challenge`. Some rules below exempt a path that breaks under it, the rest cap how fast one client
can hit a path an exemption opened. All seventeen must exist in the dashboard, and live config matches this set. The two
rules in [Transaction explanation route](#transaction-explanation-route) are separate: check that the dashboard holds
them before you turn that feature on.

Rules named `[EMERGENCY]` are disabled by default. Switch them on during a spike, off afterwards.

| Rule | Covers | Without it | Fields |
| -------------------------------------------------------------------- | ------------------------- | ----------------------------------------------------------------------------------------- | ---------------------------------------------------- |
| `Allow static assets` | root icons, manifest | Tab icons, PWA install, and the site preview all fail | [below](#rules-to-configure) |
| `Bypass crawler files` | robots and sitemaps | Unverified crawlers and SEO tooling cannot read either | [below](#rules-to-configure) |
| `Bypass OG image routes` | all of `/og/` | Link previews render blank — crawlers cannot solve a challenge | [`app/og`](../app/og/README.md) |
| `Bypass /tx/<sig> transaction page` | `/tx/<sig>` | Shared Transaction links do not unfurl — the crawler fetches the page, not just the image | [below](#rules-to-configure) |
| `Bypass feature gate pages` | `/address/…/feature-gate` | Shared feature gate links do not unfurl, for the same reason | [below](#rules-to-configure) |
| `Bypass /address/<addr> account page` | `/address/<addr>` | Shared account links do not unfurl — the crawler fetches the page, not just the image | [below](#rules-to-configure) |
| `Bypass MCP endpoint` | `/mcp` | Unreachable to every MCP client | [`app/mcp`](../app/mcp/README.md) |
| `Bypass log drain endpoint` | `/api/log-drain` | Vercel's log-drain deliveries are not browsers; challenged, no log reaches Grafana | [`app/api/log-drain`](../app/api/log-drain/route.ts) |
| `[EMERGENCY] Rate limit MCP` (disabled) | `/mcp` | No way to throttle a spike without closing the endpoint | [`app/mcp`](../app/mcp/README.md) |
| `Rate limit og/tx image route (IP)` | `/og/tx/` | One client renders OG images unmetered, each uncached one an RPC call | [below](#rate-limits) |
| `Rate limit /tx/<sig> transaction page (IP)` | `/tx/<sig>` | One client scrapes tx pages unmetered, the bypass having already cleared Bot Filter | [below](#rate-limits) |
| `[EMERGENCY] Rate limit og/tx image route (JA4)` (disabled) | `/og/tx/` | No lever when a botnet rotates IPs faster than a per-IP limit can see | [below](#rate-limits) |
| `[EMERGENCY] Rate limit /tx/<sig> transaction page (JA4)` (disabled) | `/tx/<sig>` | Same, for the page itself | [below](#rate-limits) |
| `Rate limit og/account image route (IP)` | `/og/account/` | One client renders account OG images unmetered, each uncached one an RPC call | [below](#account-rate-limits) |
| `Rate limit /address/<addr> page (IP)` | `/address/<addr>` | One client scrapes account pages unmetered, the bypass having already cleared Bot Filter | [below](#account-rate-limits) |
| `[EMERGENCY] og/account image route (JA4)` (disabled) | `/og/account/` | No lever when a botnet rotates IPs faster than a per-IP limit can see | [below](#account-rate-limits) |
| `[EMERGENCY] /address/<addr> page (JA4)` (disabled) | `/address/<addr>` | Same, for the page itself | [below](#account-rate-limits) |

Names lead with what the rule does, so the dashboard list shows which rules are holes — the ones to review or toggle
during an incident — without opening each one. Verify any of them with
`curl -o /dev/null -w '%{http_code} %header{x-vercel-mitigated}\n' <url>`; an empty header means a bypass matched.

These four have no endpoint README to live in. The first two cover files fetched without page credentials, so Bot
Filter challenges them.

```text
Name: Allow static assets
Description: Bot protection blocks static asset fetches, issued without page credentials: `^/favicon\.(ico|svg|png)$`, `^/icon-(maskable-)?[0-9]+\.png$`, `^/apple-touch-icon\.png$`, `^/opengraph-image\.png$`, `^/manifest\.json$`
Rule:
    If `Request Path` `Matches` `^/favicon\.(ico|svg|png)$`
    OR `Request Path` `Matches` `^/icon-(maskable-)?[0-9]+\.png$`
    OR `Request Path` `Equals` `/apple-touch-icon.png`
    OR `Request Path` `Equals` `/opengraph-image.png`
    OR `Request Path` `Equals` `/manifest.json`
    Then `Bypass`
```

`/manifest.json` and the twelve `icon-*.png` files are the PWA install set, referenced from `manifest.json` itself.
`/opengraph-image.png` is a static file, not something `/og/` renders.

Both regexes are anchored and escape the dot on purpose. `Starts with /favicon` would also match `/faviconfoo`, and
an unescaped `.` matches any character — the mistake that produced the `/og/*` hole. Verify a pattern before applying
it: `ls public/ | sed 's|^|/|' | pcre2grep '<pattern>'`.

```text
Name: Bypass crawler files
Description: Crawlers cannot solve a challenge: `^/robots\.txt$`, `^/sitemap\.xml$`, `^/default-sitemap\.xml$`, `^/accounts-sitemap\.xml$`
Rule:
    If `Request Path` `Equals` `/robots.txt`
    OR `Request Path` `Equals` `/sitemap.xml`
    OR `Request Path` `Equals` `/default-sitemap.xml`
    OR `Request Path` `Equals` `/accounts-sitemap.xml`
    Then `Bypass`
```

Bot Filter auto-allows Vercel's verified-bot directory, so Googlebot may already reach these — verification is by IP,
not user-agent, so that cannot be tested from here. Unverified crawlers and SEO tooling are challenged today.

A project that builds with `SEO_DISALLOW_BOTS=true` needs this rule too. Without it, Bot Filter challenges
`/robots.txt`, so an unverified crawler never reads `Disallow: /`.

```text
Name: Bypass /tx/<sig> transaction page
Description: Exempts tx pages from Bot Filter so crawlers can unfurl them. Also opens unchallenged scraping. Keep below the rate limits as a Bypass above disables them: ^/tx/[^/]{80,88}/?$.
Rule:
    If `Request Path` `Matches expression` `^/tx/[^/]{80,88}/?$`
    Then `Bypass`
```

```text
Name: Bypass feature gate pages
Description: Social crawlers unfurl feature gate links but cannot solve a challenge: `^/address/[^/]+/feature-gate/?$`
Rule:
    If `Request Path` `Matches` `^/address/[^/]+/feature-gate/?$`
    Then `Bypass`
```

Both are pages, not images. `Bypass OG image routes` already serves `/og/receipt/`, `/og/feature-gate/` and `/og/tx/`, but
a crawler reaches those only after reading `og:image` off the page — so without these two the preview never starts.
Anchored at both ends because `Starts with /address/` would exempt every account page.

```text
Name: Bypass /address/<addr> account page
Description: Exempts the bare account page from Bot Filter so crawlers read its og:image and unfurl it. Also opens unchallenged scraping. Keep below the rate limits — a Bypass above disables them: ^/address/[^/]{32,44}/?$.
Rule:
    If `Request Path` `Matches expression` `^/address/[^/]{32,44}/?$`
    Then `Bypass`
```

Anchored at both ends so it matches only the bare account page: the `/address/<addr>/tokens` tabs keep their
challenge, and it never overlaps `Bypass feature gate pages`. The account `og:image` (from `generateMetadata` on the
address page) is set on every `/address/<addr>`, so unlike the feature-gate case a path rule covers it exactly. It
also closes the old feature-gate gap — `getFeatureGateOpenGraph` sets `og:image` on the bare `/address/<addr>` too,
and that tag is now reachable, so feature-gate links unfurl on the plain address URL as well as on `/feature-gate`.

```text
Name: Bypass log drain endpoint
Description: Bypass Bot Protection for the Vercel log-drain receiver: `^/api/log-drain$`
Rule:
    If `Request Path` `Equals` `/api/log-drain`
    Then `Bypass`
```

The route authenticates its caller with `x-vercel-drain-secret`, so the bypass exposes nothing an unauthenticated
client can use.

## Rate limits

Each rule must sit **above** the `Bypass` for its path.
The IP rate limits are always on. JA4 rules are disabled by default: a TLS fingerprint is shared by everyone running
the same browser, so it reaches a botnet rotating IPs only at the cost of hitting real users in the same bucket.

| Rule | Limit | Key | Above it |
| ---------------------------------------------- | ----------- | --- | ----------- |
| `Rate limit og/tx image route (IP)` | 150 req/60s | IP | `429` |
| `Rate limit /tx/<sig> transaction page (IP)` | 300 req/60s | IP | `429` |
| `[EMERGENCY] og/tx image route (JA4)` | 200 req/60s | JA4 | `429` |
| `[EMERGENCY] /tx/<sig> transaction page (JA4)` | 600 req/60s | JA4 | `Challenge` |

```text
Name: [EMERGENCY] Rate limit og/tx image route (JA4)
Description: 200/60s per JA4, 429 above. Catches botnets per-IP limits can't see; crawler fleets share one fingerprint, so previews degrade. Enable only under attack. Keep above Bypass OG image routes or it never fires: /og/tx/*.
Status: Disabled
Rule:
    If `Request Path` `Starts with` `/og/tx/`
    AND `Rate Limit`
        Strategy: Fixed Window
        Window: 60 seconds
        Limit: 200 requests
        Keys: JA4 Digest
    Then `Too Many Requests (429)`
```

```text
Name: [EMERGENCY] Rate limit /tx/<sig> transaction page (JA4)
Description: 600/60s per JA4, Challenge above. Humans solve it and continue; crawlers cannot, so unfurls stop. Enable only under attack: ^/tx/[^/]{80,88}/?$.
Status: Disabled
Rule:
    If `Request Path` `Matches expression` `^/tx/[^/]{80,88}/?$`
    AND `Rate Limit`
        Strategy: Fixed Window
        Window: 60 seconds
        Limit: 600 requests
        Keys: JA4 Digest
    Then `Challenge`
```

```text
Name: Rate limit og/tx image route (IP)
Description: 150/60s per IP, 429 above. Each uncached request renders an image and hits RPC; loose so shared crawler IP pools keep unfurling. Keep above Bypass OG image routes or it never fires: /og/tx/*.
Status: Enabled
Rule:
    If `Request Path` `Starts with` `/og/tx/`
    AND `Rate Limit`
        Strategy: Fixed Window
        Window: 60 seconds
        Limit: 150 requests
        Keys: IP Address
    Then `Too Many Requests (429)`
```

```text
Name: Rate limit /tx/<sig> transaction page (IP)
Description: 300/60s per IP, 429 above. Loose because many users share one IP behind corporate NAT; sized from Log, not calculated. On real-user 429 reports, switch exceed action to Log and re-size later: ^/tx/[^/]{80,88}/?$.
Status: Enabled
Rule:
    If `Request Path` `Matches expression` `^/tx/[^/]{80,88}/?$`
    AND `Rate Limit`
        Strategy: Fixed Window
        Window: 60 seconds
        Limit: 300 requests
        Keys: IP Address
    Then `Too Many Requests (429)`
```

## Account rate limits

Same shape as the tx rate limits, for the account page and its image. Each rule must sit **above** the
`Bypass` for its path (`Bypass /address/<addr> account page` and `Bypass OG image routes`). The IP limits are always
on; the JA4 rules ship disabled — a TLS fingerprint is shared by everyone on the same browser, so it reaches a botnet
rotating IPs only at the cost of hitting real users in the same bucket.

| Rule | Limit | Key | Above it |
| ------------------------------------------ | ----------- | --- | ----------- |
| `Rate limit og/account image route (IP)` | 150 req/60s | IP | `429` |
| `Rate limit /address/<addr> page (IP)` | 300 req/60s | IP | `429` |
| `[EMERGENCY] og/account image route (JA4)` | 200 req/60s | JA4 | `429` |
| `[EMERGENCY] /address/<addr> page (JA4)` | 600 req/60s | JA4 | `Challenge` |

```text
Name: Rate limit og/account image route (IP)
Description: 150/60s per IP, 429 above. Each uncached request renders an image and hits RPC; loose so shared crawler IP pools keep unfurling. Keep above Bypass OG image routes or it never fires: /og/account/*.
Status: Enabled
Rule:
    If `Request Path` `Starts with` `/og/account/`
    AND `Rate Limit`
        Strategy: Fixed Window
        Window: 60 seconds
        Limit: 150 requests
        Keys: IP Address
    Then `Too Many Requests (429)`
```

```text
Name: Rate limit /address/<addr> page (IP)
Description: 300/60s per IP, 429 above. Loose because many users share one IP behind corporate NAT; sized from Log, not calculated. On real-user 429 reports, switch exceed action to Log and re-size later: ^/address/[^/]{32,44}/?$.
Status: Enabled
Rule:
    If `Request Path` `Matches expression` `^/address/[^/]{32,44}/?$`
    AND `Rate Limit`
        Strategy: Fixed Window
        Window: 60 seconds
        Limit: 300 requests
        Keys: IP Address
    Then `Too Many Requests (429)`
```

```text
Name: [EMERGENCY] Rate limit og/account image route (JA4)
Description: 200/60s per JA4, 429 above. Catches botnets per-IP limits can't see; crawler fleets share one fingerprint, so previews degrade. Enable only under attack. Keep above Bypass OG image routes or it never fires: /og/account/*.
Status: Disabled
Rule:
    If `Request Path` `Starts with` `/og/account/`
    AND `Rate Limit`
        Strategy: Fixed Window
        Window: 60 seconds
        Limit: 200 requests
        Keys: JA4 Digest
    Then `Too Many Requests (429)`
```

```text
Name: [EMERGENCY] Rate limit /address/<addr> page (JA4)
Description: 600/60s per JA4, Challenge above. Humans solve it and continue; crawlers cannot, so unfurls stop. Enable only under attack: ^/address/[^/]{32,44}/?$.
Status: Disabled
Rule:
    If `Request Path` `Matches expression` `^/address/[^/]{32,44}/?$`
    AND `Rate Limit`
        Strategy: Fixed Window
        Window: 60 seconds
        Limit: 600 requests
        Keys: JA4 Digest
    Then `Challenge`
```

## Transaction explanation route

`/api/transaction-explanation/*` calls a language model on a cache miss, so each uncached request costs money. The
route refuses a request that BotID does not verify. These dashboard rules bound the requests that reach it, so both
must exist before `NEXT_PUBLIC_TRANSACTION_EXPLANATION_ENABLED` is set to `true`:

| Rule | Condition | Action | Why |
| ---------------- | ------------------------------------------------------------------------------ | ---------- | --------------------------------------------------------------------------------------- |
| Same-origin only | Path starts with `/api/transaction-explanation/` and `Sec-Fetch-Site` is not `same-origin` | Deny | The rule runs before the CDN cache, so another site or a pasted URL cannot read a cached answer |
| Rate limit | Path starts with `/api/transaction-explanation/`, keyed by IP. Example limit: 10 requests per 60 s | Rate limit | One IP address cannot start an unbounded count of model calls |

The limit is an example: the operator decides the count and the window.
[`proposal.md`](../openspec/changes/add-transaction-explanation/proposal.md) states what it costs.

Add no Bypass rule for this path: Bot Filter must keep its challenge on it. The card shows a rate limit and a
challenge as two different messages. It reads the `x-vercel-mitigated: challenge` header to tell the two `429`
responses apart.

## Under attack

Stop at the first step that holds. Rollback at any point: dashboard → ⋯ → **View Audit Log → Restore**, instant, no
redeploy.

1. **Confirm it is the WAF.** `429` + `x-vercel-mitigated` is the WAF; JSON `401`/`403`/`503` is the route's own
   gates; `200` carrying `errors[].code = source_unavailable` is upstream RPC.
2. **Enable `Rate limit MCP`.** It ships disabled, so `/mcp` is unmetered until you switch it on: 100 req/60s per IP,
   `429` above that, then 30 req/60s with `Deny` for 10 minutes. Never disable `Bypass MCP endpoint` as a throttle;
   that closes `/mcp` outright. Ladder in [`app/mcp`](../app/mcp/README.md).
3. **Enable the `[EMERGENCY]` JA4 rules** if the spike is on `/tx/<sig>`, `/og/tx/`, `/address/<addr>` or `/og/account/`.
   Disabling `Bypass /tx/<sig> transaction page` or `Bypass /address/<addr> account page` is the heavier version of the
   emergency switches, trading every unfurl for a challenge on the whole route.
4. **Raise Bot Filter** `log` → `challenge`. Bypassed paths stay up: they match at Custom Rules, Bot Filter runs
   after.
5. **Attack Mode**, last. ACM runs _before_ custom rules, so no rule can exempt a path — `/mcp` and every link
   preview ([`app/og`](../app/og/README.md)) go dark with it.

If `/mcp` must survive step 4: a system bypass covers IPs or CIDRs only — a load generator or fixed-egress partner,
never public traffic — and skips every check including the rate limit; it is untested against ACM, so try it on a
throwaway project. A separate Vercel project works because ACM is project-scoped and same-account cross-project
requests pass as internal. Otherwise accept the outage — `/mcp` is deliberately public, so `Rate limit MCP` is the
only control on it and there is no key to fall back on.

## How evaluation works

Stage order: System Rules → **Attack Challenge Mode** → Custom Rules → Managed Rulesets → Routing. Bot Filter is a
managed ruleset and custom rules run before it, which is why a plain `Bypass` clears it. ACM runs _before_ custom
rules, which is why no rule can exempt a path from it — `bypassSystem` reaches back to System Rules at most.

Within custom rules, evaluation runs top to bottom. `Deny` and `Challenge` stop it, `Log` continues, `Rate Limit`
continues until the limit trips, and `Bypass` skips every remaining custom rule and all managed rulesets. So:

- A `Bypass` above another rule on the same path disables it — this is why a rate limit sits above its bypass.
- `Rate Limit` is not a bypass: under the limit the request still reaches Bot Filter and is challenged.
- `Bypass` works on serverless routes, not just static assets — `GET /og/feature-gate/<address>` reaches its handler.
- `Log` does not clear a challenge — only `Bypass` exempts a path. Tested 2026-09-03: a `Log` rule on `path pre /mcp`
  left `POST /mcp` at `429 [challenge]`, refuting the support claim that `Log` terminates evaluation.
- `Log` as a rate-limit exceed action counts without blocking — for sizing a limit against live traffic, not for
  enforcing.

### Operators

[Full list](https://vercel.com/docs/vercel-firewall/vercel-waf/rule-configuration#operators). OR conditions become
separate condition groups, AND conditions share one. All operators are case insensitive, and `Matches` is
[PCRE](https://www.pcre.org/current/doc/html/pcre2pattern.html), not glob — unanchored without a leading `^`, with
`*` and `+` quantifying the preceding atom. Prefer `Starts with` or `Equals`.

## BotID cannot substitute

`proxy.ts` and `config/botid-middleware.mjs` configure Vercel BotID in application code, for `/api/*` only. It detects
and blocks bots; it grants nothing. The WAF runs at the edge, so a challenged request never reaches it, and
`botIdMiddleware` returns early without an `x-is-human` header — which no non-browser client sends. `/mcp` sits
outside `/api/*` to stay out of that matcher.

`botIdMiddleware` also passes a request when the check throws. The [transaction explanation route](#transaction-explanation-route)
is the exception to both: each request can pay for a model call, so the route runs its own check. It refuses a request
without the header, and it answers `503` when the check throws.

## Blocking crawlers

### robots.txt versus WAF

| Method | What it does | Use when |
| ------------------------------------------------------- | --------------------------------------- | -------------------------------------------------------------------- |
| [`app/robots.txt/route.ts`](../app/robots.txt/route.ts) | Asks a named crawler not to fetch paths | The crawler declares its user agent and honors robots.txt |
| WAF custom rule matching the user agent | Rejects requests at the edge | The crawler does not honor robots.txt or must be stopped immediately |

Prefer robots.txt when the crawler's owner states that it honors the file. The policy then remains in the repository
and goes through code review. A WAF rule lives in the Vercel dashboard and enforces the block regardless of crawler
cooperation.

A named robots.txt group replaces the `User-agent: *` group for that crawler rather than adding to it. Give a blocked
crawler its own group with `Disallow: /`.

### Meta's external agent

Meta documents its user agents on its
[web crawlers page](https://developers.facebook.com/docs/sharing/webmasters/web-crawlers). Only one is blocked:

| User agent | Meta's stated purpose | Why |
| -------------------- | ------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------ |
| `meta-externalagent` | "Crawls the web for use cases such as training foundation AI models or improving products" | Returns no readers. It crawls dynamic pages at scale, and each page costs RPC calls. |

`facebookexternalhit` renders link previews on Facebook, Instagram, and WhatsApp. `meta-externalfetcher` fetches
individual links for Meta AI in response to a person's request. Both lead back to a person and remain allowed.

`meta-externalagent` is disallowed in [`app/robots.txt/route.ts`](../app/robots.txt/route.ts). Meta lists it among
the crawlers that honor the file, so this block does not use a WAF custom rule.
