// Next.js inlines a NEXT_PUBLIC_ variable only when it is read as process.env.NAME.
// Declaring each name keeps that dot access legal under noPropertyAccessFromIndexSignature.
declare namespace NodeJS {
    interface ProcessEnv {
        CI?: string;
        COINGECKO_API_KEY?: string;
        DEVNET_RPC_URL?: string;
        FEATURE_GATE_BASE_URL?: string;
        FEATURE_GATE_OG_ENABLED?: string;
        GITHUB_ACTIONS?: string;
        GRAFANA_LOKI_TOKEN?: string;
        GRAFANA_LOKI_URL?: string;
        GRAFANA_LOKI_USER?: string;
        JUPITER_API_KEY?: string;
        MAINNET_RPC_URL?: string;
        MCP_ACCESS_KEYS?: string;
        MCP_BLOCKED_IPS?: string;
        MCP_ENDPOINT_ENABLED?: string;
        MCP_GA_API_SECRET?: string;
        MCP_GA_MEASUREMENT_ID?: string;
        MCP_SOLANA_RPC_URL_DEVNET?: string;
        MCP_SOLANA_RPC_URL_MAINNET_BETA?: string;
        MCP_SOLANA_RPC_URL_TESTNET?: string;
        NEXT_LOG_LEVEL?: string;
        NEXT_PUBLIC_BAD_TOKENS?: string;
        NEXT_PUBLIC_BOTID_ENABLED?: string;
        NEXT_PUBLIC_DEVNET_RPC_URL?: string;
        NEXT_PUBLIC_DISABLE_TOKEN_SEARCH?: string;
        NEXT_PUBLIC_GOOGLE_ANALYTICS_ID?: string;
        NEXT_PUBLIC_GOOGLE_TAG_ID?: string;
        NEXT_PUBLIC_IBRL_EXPLORER_URL?: string;
        NEXT_PUBLIC_INTERACTIVE_IDL_ENABLED?: string;
        NEXT_PUBLIC_MAINNET_RPC_URL?: string;
        NEXT_PUBLIC_METADATA_ENABLED?: string;
        NEXT_PUBLIC_METADATA_MAX_CONTENT_SIZE?: string;
        NEXT_PUBLIC_METADATA_TIMEOUT?: string;
        NEXT_PUBLIC_METADATA_USER_AGENT?: string;
        NEXT_PUBLIC_RECEIPT_ENABLED?: string;
        NEXT_PUBLIC_RECEIPT_JITO_ACCOUNTS?: string;
        NEXT_PUBLIC_SEARCH_DISABLE_TOKENS?: string;
        NEXT_PUBLIC_SEARCH_DISABLE_UNVERIFIED_TOKENS?: string;
        NEXT_PUBLIC_SIMD_0553_FEE_ENABLED?: string;
        NEXT_PUBLIC_STAKE_TOTAL_REWARD_ENABLED?: string;
        NEXT_PUBLIC_TESTNET_RPC_URL?: string;
        NEXT_PUBLIC_UTL_API_BASE_URL?: string;
        NEXT_PUBLIC_UTL_API_TIMEOUT_MS?: string;
        NEXT_PUBLIC_WHITELISTED_RPCS?: string;
        NEXT_RUNTIME?: string;
        PING_API_KEY?: string;
        RECEIPT_BASE_URL?: string;
        RECEIPT_CACHE_HEADERS?: string;
        RECEIPT_OG_IMAGE_VERSION?: string;
        RUGCHECK_API_KEY?: string;
        SEARCH_JUPITER_API_KEY?: string;
        SEO_DISALLOW_BOTS?: string;
        SOLANA_DEVNET_RPC?: string;
        SOLANA_MAINNET_RPC?: string;
        SOLANA_TESTNET_RPC?: string;
        SOLSCAN_API_KEY?: string;
        TESTNET_RPC_URL?: string;
        VERCEL_DRAIN_SECRET?: string;
        VERCEL_ENV?: string;
        VERCEL_LOG_DRAIN_VERIFY?: string;
    }
}
