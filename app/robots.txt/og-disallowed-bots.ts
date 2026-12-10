/**
 * Crawlers kept off the OG image routes, as robots.txt user-agent tokens.
 *
 * Docs:
 * Ahrefs {@link https://ahrefs.com/robot#our-bots}
 * Amazon {@link https://developer.amazon.com/amazonbot}
 * Apple {@link https://support.apple.com/en-us/119829}
 * Exa {@link https://images.crawler.exa.ai/}
 * Google {@link https://developers.google.com/crawling/docs/crawlers-fetchers/google-common-crawlers}
 * Meta {@link https://developers.facebook.com/docs/sharing/webmasters/web-crawlers}
 * Perplexity {@link https://docs.perplexity.ai/guides/bots}
 * Petalsearch (Huawei) {@link https://webmaster.petalsearch.com/site/petalbot}
 */
export const OG_DISALLOWED_BOTS = [
    'AhrefsBot',
    'Amazonbot',
    'Amzn-SearchBot',
    'Applebot',
    'ExaSearchBot-Images',
    'GoogleOther',
    'meta-webindexer',
    'PerplexityBot',
    'PetalBot',
] as const;
