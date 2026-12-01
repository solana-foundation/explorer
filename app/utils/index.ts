import { isDigits } from '@shared/lib/digits';
import type { PublicKey, TransactionSignature } from '@solana/web3.js';
import { HumanizeDuration, HumanizeDurationLanguage } from 'humanize-duration-ts';

// Switch to web3 constant when web3 updates superstruct
export const LAMPORTS_PER_SOL = 1_000_000_000;
export const MICRO_LAMPORTS_PER_LAMPORT = 1_000_000;

export const INNER_INSTRUCTIONS_START_SLOT = 46915769;

export type SignatureProps = {
    signature: TransactionSignature;
};

export function normalizeTokenAmount(raw: string | number, decimals: number): number {
    let rawTokens: number;
    if (typeof raw === 'string') rawTokens = parseInt(raw);
    else rawTokens = raw;
    return rawTokens / Math.pow(10, decimals);
}

export function microLamportsToLamports(microLamports: number | bigint): number {
    if (typeof microLamports === 'number') {
        return microLamports / MICRO_LAMPORTS_PER_LAMPORT;
    }

    const microLamportsString = microLamports.toString().padStart(7, '0');
    const splitIndex = microLamportsString.length - 6;
    const lamportString = `${microLamportsString.slice(0, splitIndex)}.${microLamportsString.slice(splitIndex)}`;
    return parseFloat(lamportString);
}

export function microLamportsToLamportsString(microLamports: number | bigint, maximumFractionDigits = 6): string {
    const lamports = microLamportsToLamports(microLamports);
    return new Intl.NumberFormat('en-US', { maximumFractionDigits }).format(lamports);
}

export function lamportsToSol(lamports: number | bigint): number {
    if (typeof lamports === 'number') {
        return lamports / LAMPORTS_PER_SOL;
    }

    let signMultiplier = 1;
    if (lamports < 0) {
        signMultiplier = -1;
    }

    const absLamports = lamports < 0 ? -lamports : lamports;
    const lamportsString = absLamports.toString(10).padStart(10, '0');
    const splitIndex = lamportsString.length - 9;
    const solString = `${lamportsString.slice(0, splitIndex)}.${lamportsString.slice(splitIndex)}`;
    return signMultiplier * parseFloat(solString);
}

export function lamportsToSolString(lamports: number | bigint, maximumFractionDigits = 9): string {
    const sol = lamportsToSol(lamports);
    return new Intl.NumberFormat('en-US', { maximumFractionDigits }).format(sol);
}

export function numberWithSeparator(s: string): string {
    const sign = s.startsWith('-') ? '-' : '';
    const [integer, ...fraction] = s.slice(sign.length).split('.');
    if (integer === undefined || !isDigits(integer)) return s;

    const groups: string[] = [];
    for (let end = integer.length; end > 0; end -= 3) groups.unshift(integer.slice(Math.max(0, end - 3), end));
    return [sign + groups.join(','), ...fraction].join('.');
}

const HUMANIZER = new HumanizeDuration(new HumanizeDurationLanguage());
HUMANIZER.setOptions({
    delimiter: ' ',
    language: 'short',
    largest: 3,
    round: true,
    spacer: '',
    units: ['d', 'h', 'm', 's'],
});
HUMANIZER.addLanguage('short', {
    d: () => 'd',
    decimal: '.',
    h: () => 'h',
    m: () => 'm',
    mo: () => 'mo',
    ms: () => 'ms',
    s: () => 's',
    w: () => 'w',
    y: () => 'y',
});

/** `slotTime` has no default: clusters run at different rates, and only measurement gives the rate. */
export function slotsToHumanString(slots: number, slotTime: number): string {
    return HUMANIZER.humanize(slots * slotTime);
}

export function wrap(input: string, length: number): string {
    const result = [];
    while (input.length) {
        result.push(input.substr(0, length));
        input = input.substr(length);
    }
    return result.join('\n');
}

export function camelToTitleCase(str: string): string {
    // eslint-disable-next-line no-restricted-syntax -- insert space before uppercase letters
    const result = str.replace(/([A-Z])/g, ' $1');
    return result.charAt(0).toUpperCase() + result.slice(1);
}

export function snakeToTitleCase(str: string): string {
    // eslint-disable-next-line no-restricted-syntax -- convert snake_case to Title Case
    const result = str.replace(/([-_]\w)/g, g => ` ${g.charAt(1).toUpperCase()}`);
    return result.charAt(0).toUpperCase() + result.slice(1);
}

export function snakeToPascal(string: string) {
    return string
        .split('/')
        .map(snake =>
            snake
                .split('_')
                .map(substr => substr.charAt(0).toUpperCase() + substr.slice(1))
                .join(''),
        )
        .join('/');
}

export function capitalizeFirstLetter(input: string) {
    return input.charAt(0).toUpperCase() + input.slice(1);
}

export function abbreviatedNumber(value: number, fixed = 1) {
    if (value < 1e3) return String(value);
    if (value >= 1e3 && value < 1e6) return `${+(value / 1e3).toFixed(fixed)}K`;
    if (value >= 1e6 && value < 1e9) return `${+(value / 1e6).toFixed(fixed)}M`;
    if (value >= 1e9 && value < 1e12) return `${+(value / 1e9).toFixed(fixed)}B`;
    if (value >= 1e12) return `${+(value / 1e12).toFixed(fixed)}T`;
    // NaN fails every comparison above.
    return undefined;
}

type PluralUnit = 'account' | 'hour' | 'instruction' | 'second';
export function pluralWord(n: number | bigint, unit: PluralUnit): string {
    const isOne = typeof n === 'bigint' ? n === 1n : n === 1;
    return isOne ? unit : `${unit}s`;
}

export function pluralUnits(n: number | bigint, unit: PluralUnit): string {
    return `${n.toString()} ${pluralWord(n, unit)}`;
}

export const pubkeyToString = (key: PublicKey | string = '') => {
    return typeof key === 'string' ? key : key.toBase58();
};
