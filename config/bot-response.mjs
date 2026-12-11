/** The response to a request that BotID identifies as a bot. The browser reads the status to tell a refusal apart. */
export const BOT_RESPONSE = { body: { error: 'Access denied: request identified as automated bot' }, status: 401 };
