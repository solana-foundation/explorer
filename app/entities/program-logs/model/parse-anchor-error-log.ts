export type AnchorErrorLog = {
    name: string;
    code: number;
    message: string;
};

export function parseAnchorErrorLog(line: string): AnchorErrorLog | undefined {
    const [, name, code, message] = line.match(ANCHOR_ERROR) ?? [];
    if (name === undefined || code === undefined || message === undefined) return undefined;

    return { code: Number(code), message, name };
}

// eslint-disable-next-line no-restricted-syntax -- Anchor writes this line in a fixed format
const ANCHOR_ERROR = /^Program log: AnchorError .*Error Code: (\w+)\. Error Number: (\d+)\. Error Message: (.*)$/;
