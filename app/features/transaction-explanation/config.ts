import { Cluster } from '@utils/cluster';

/** The one cluster whose transactions the feature explains, and its name in the route path. */
export const EXPLANATION_CLUSTER = { id: Cluster.Mainnet, slug: 'mainnet-beta' } as const;

/** The limit of the model input, as compact JSON. */
export const MAX_INPUT_BYTES = 24_000;
export const MAX_OUTPUT_TOKENS = 4096;
// Reasoning tokens count towards MAX_OUTPUT_TOKENS, so a high effort can cut the answer off.
export const REASONING_EFFORT = 'low';
export const MODEL_TIMEOUT_MS = 30_000;
export const ERROR_NAME_TIMEOUT_MS = 3000;
