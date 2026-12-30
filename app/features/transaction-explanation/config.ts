import { Cluster } from '@utils/cluster';

/** The one cluster whose transactions the feature explains, so a request names no cluster. */
export const EXPLANATION_CLUSTER = { id: Cluster.Mainnet, slug: 'mainnet-beta' } as const;

/**
 * Changes with every edit of the prompt, the model input, the parse, or `ExplanationResponseStruct`. The CDN and the
 * browser keep an answer for a year, so an old body that fails a changed struct fails on every retry.
 * Before the first production release it stays '1', because only previews hold answers.
 */
export const PROMPT_VERSION = '1';

// The default model id is an id of this API, so change the two together. The URL of an answer does not hold the model,
// so answers of the previous model stay cached until PROMPT_VERSION or the cache version changes.
export const DEFAULT_API_URL = 'https://inference-api.nousresearch.com/v1';
export const DEFAULT_MODEL = 'z-ai/glm-5.3-flash:US';

// On until the cause of the rejected answers is known.
export const DEFAULT_DEBUG = 'true';

/** The limit of the model input, as compact JSON. */
export const MAX_INPUT_BYTES = 24_000;
export const MAX_OUTPUT_TOKENS = 4096;
// Reasoning tokens count towards MAX_OUTPUT_TOKENS, so a high effort can cut the answer off.
export const REASONING_EFFORT = 'low';
export const MODEL_TIMEOUT_MS = 30_000;
export const ERROR_NAME_TIMEOUT_MS = 3000;
