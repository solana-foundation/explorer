import 'server-only';

import { type LoggedError, toLoggedError } from '@explorer/utils';
import { array, type Infer, is, nonempty, nullable, optional, string, type } from 'superstruct';

import { isTimeoutError } from '@/app/shared/lib/http-utils';

import { PROMPT } from '../model/answer-contract';

const DEFAULT_API_URL = 'https://inference-api.nousresearch.com/v1';
export const MAX_OUTPUT_TOKENS = 4096;
export const MODEL_TIMEOUT_MS = 30_000;
// Reasoning tokens count towards MAX_OUTPUT_TOKENS, so a high effort can cut the answer off.
const REASONING_EFFORT = 'low';

export type ModelCallResult =
    | { kind: 'answer'; output: unknown; finishReason: string | undefined }
    | ({ kind: 'paused' | 'overloaded' | 'timeout' } & FailureDetails)
    | ModelCallError;

export type ModelCallError = { kind: 'error'; error: LoggedError; providerAnswer?: ProviderAnswer };

/** What a report holds. Neither field holds the API key. */
type FailureDetails = { error?: LoggedError; providerAnswer?: ProviderAnswer };

/** The status and the start of the body of a provider response. */
type ProviderAnswer = { status: number; body: string };

export async function generateExplanation(input: string, model: string): Promise<ModelCallResult> {
    const baseUrl = getExplanationApiUrl();
    const apiKey = process.env.TRANSACTION_EXPLANATION_API_KEY;
    if (!apiKey) return toError('TRANSACTION_EXPLANATION_API_KEY is not set');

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
        return toRequestFailure(error, apiKey);
    }

    const { status } = response;
    let body: string;
    try {
        body = await response.text();
    } catch (error) {
        const providerAnswer = { body: UNREADABLE_BODY, status };
        return response.ok
            ? { ...toRequestFailure(error, apiKey), providerAnswer }
            : toProviderFailure(UNREADABLE_BODY, providerAnswer);
    }

    // A provider can repeat the key in the error for a rejected key.
    const providerAnswer = { body: body.replaceAll(apiKey, '<key>').slice(0, MAX_ERROR_BODY_LENGTH), status };
    if (!response.ok) return toProviderFailure(body, providerAnswer);

    const completion = parseJson(body);
    if (!is(completion, ChatCompletionStruct)) {
        return { ...toError('The model provider answered a body that is not a chat completion'), providerAnswer };
    }
    const [choice] = completion.choices;
    return {
        finishReason: choice?.finish_reason ?? undefined,
        kind: 'answer',
        output: readAnswer(choice?.message.content),
    };
}

const MAX_ERROR_BODY_LENGTH = 1000;
const UNREADABLE_BODY = '<unreadable body>';

// The provider closed an open connection. Any other code, such as ENOTFOUND, can mean a wrong URL.
const DROPPED_CONNECTION_CODES: readonly unknown[] = ['ECONNRESET', 'EPIPE', 'UND_ERR_SOCKET'];

function toRequestFailure(error: unknown, apiKey: string): Exclude<ModelCallResult, { kind: 'answer' }> {
    const logged = toLoggedError(error);
    // A key that is not a valid header value is in the message of the error.
    const redacted = { ...logged, message: logged.message.replaceAll(apiKey, '<key>') };
    if (isTimeoutError(error)) return { error: redacted, kind: 'timeout' };
    return { error: redacted, kind: DROPPED_CONNECTION_CODES.includes(logged.code) ? 'overloaded' : 'error' };
}

function toProviderFailure(body: string, providerAnswer: ProviderAnswer): ModelCallResult {
    const { status } = providerAnswer;
    if (status === 402 || isSpendLimit(status, body)) return { kind: 'paused', providerAnswer };
    if (status === 429 || status >= 500) return { kind: 'overloaded', providerAnswer };
    return { ...toError(`The model provider answered ${status}`), providerAnswer };
}

function toError(message: string): ModelCallError {
    return { error: toLoggedError(new Error(message)), kind: 'error' };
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
    const parsed = parseJson(body);
    return is(parsed, ProviderErrorStruct) ? parsed.error : undefined;
}

function parseJson(text: string): unknown {
    try {
        return JSON.parse(text);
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
    choices: nonempty(
        array(type({ finish_reason: optional(nullable(string())), message: type({ content: nullable(string()) }) })),
    ),
});

/** The base URL of an OpenAI-compatible API that serves the model of `getExplanationModel`. */
function getExplanationApiUrl(): string {
    return process.env.TRANSACTION_EXPLANATION_API_URL || DEFAULT_API_URL;
}
