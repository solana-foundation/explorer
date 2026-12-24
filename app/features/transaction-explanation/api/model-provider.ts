import 'server-only';

import { toError } from '@explorer/utils';
import { array, type Infer, is, nonempty, nullable, optional, string, type } from 'superstruct';

import { isTimeoutError } from '@/app/shared/lib/http-utils';

import { PROMPT } from '../model/answer-contract';

const DEFAULT_API_URL = 'https://inference-api.nousresearch.com/v1';
export const MAX_OUTPUT_TOKENS = 4096;
const MODEL_TIMEOUT_MS = 30_000;
// Reasoning tokens count towards MAX_OUTPUT_TOKENS, so a high effort can cut the answer off.
const REASONING_EFFORT = 'low';

export type ModelCallResult =
    | { kind: 'answer'; output: unknown }
    | { kind: 'paused' | 'overloaded'; providerStatus: number }
    | { kind: 'timeout'; providerStatus?: number }
    | ModelCallError;

export type ModelCallError = { kind: 'error'; error: Error; providerAnswer?: ProviderAnswer };

/** The status and the start of the body of a provider error. */
type ProviderAnswer = { status: number; body: string };

export async function generateExplanation(input: string, model: string): Promise<ModelCallResult> {
    const baseUrl = getExplanationApiUrl();
    const apiKey = process.env.TRANSACTION_EXPLANATION_API_KEY;
    if (!apiKey) return { error: new Error('TRANSACTION_EXPLANATION_API_KEY is not set'), kind: 'error' };

    let response: Response;
    try {
        response = await fetch(new URL('chat/completions', baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`), {
            body: JSON.stringify({
                max_tokens: MAX_OUTPUT_TOKENS,
                messages: [
                    { content: PROMPT, role: 'system' },
                    { content: input, role: 'user' },
                ],
                model,
                reasoning_effort: REASONING_EFFORT,
            }),
            headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
            method: 'POST',
            signal: AbortSignal.timeout(MODEL_TIMEOUT_MS),
        });
    } catch (error) {
        return isTimeoutError(error) ? { kind: 'timeout' } : { error: toError(error), kind: 'error' };
    }

    if (!response.ok) return toProviderFailure(response.status, await readErrorBody(response, apiKey));

    let body: unknown;
    try {
        body = await response.json();
    } catch (error) {
        return isTimeoutError(error)
            ? { kind: 'timeout', providerStatus: response.status }
            : { error: toError(error), kind: 'error' };
    }
    if (!is(body, ChatCompletionStruct)) {
        return { error: new Error('The model provider answered a body that is not a chat completion'), kind: 'error' };
    }
    return { kind: 'answer', output: readAnswer(body.choices[0]?.message.content) };
}

const MAX_ERROR_BODY_LENGTH = 1000;

async function readErrorBody(response: Response, apiKey: string): Promise<string> {
    const body = await response.text().catch(() => '');
    // A provider can repeat the key in the error for a rejected key.
    return body.replaceAll(apiKey, '<key>');
}

function toProviderFailure(status: number, body: string): ModelCallResult {
    if (status === 402 || isSpendLimit(status, body)) return { kind: 'paused', providerStatus: status };
    if (status === 429 || status >= 500) return { kind: 'overloaded', providerStatus: status };
    return {
        error: new Error(`The model provider answered ${status}`),
        kind: 'error',
        providerAnswer: { body: body.slice(0, MAX_ERROR_BODY_LENGTH), status },
    };
}

// Anthropic documents both forms: https://platform.claude.com/docs/en/api/rate-limits#spend-limits
const SPEND_CAP_CODE = 'enforced_spend_limit_reached';
const SPEND_LIMIT_MESSAGES = [
    'You have reached your specified API usage limits',
    'You have reached your specified workspace API usage limits',
];

function isSpendLimit(status: number, body: string): boolean {
    const error = parseProviderError(body);
    if (status === 429) return error?.details?.error_code === SPEND_CAP_CODE;
    return status === 400 && SPEND_LIMIT_MESSAGES.some(start => error?.message.startsWith(start));
}

function parseProviderError(body: string): ProviderError | undefined {
    try {
        const parsed: unknown = JSON.parse(body);
        return is(parsed, ProviderErrorStruct) ? parsed.error : undefined;
    } catch {
        return undefined;
    }
}

const ProviderErrorStruct = type({
    error: type({ details: optional(nullable(type({ error_code: optional(string()) }))), message: string() }),
});
type ProviderError = Infer<typeof ProviderErrorStruct>['error'];

function readAnswer(content: string | null | undefined): unknown {
    if (!content) return undefined;
    try {
        return JSON.parse(content.slice(content.indexOf('{'), content.lastIndexOf('}') + 1));
    } catch {
        // The parser rejects a string and keeps it, so the log shows what the model wrote.
        return content;
    }
}

const ChatCompletionStruct = type({
    choices: nonempty(array(type({ message: type({ content: nullable(string()) }) }))),
});

/** The base URL of an OpenAI-compatible API that serves the model of `getExplanationModel`. */
function getExplanationApiUrl(): string {
    return process.env.TRANSACTION_EXPLANATION_API_URL || DEFAULT_API_URL;
}
