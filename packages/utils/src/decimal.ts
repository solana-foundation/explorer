/** `value / 10^scale` as a decimal string with no trailing zero. Exact for any size, and signed. */
export function formatDecimal(value: bigint, scale: number): string {
    const digits = (value < 0n ? -value : value).toString().padStart(scale + 1, '0');
    const whole = digits.slice(0, digits.length - scale);
    let fraction = digits.slice(digits.length - scale);
    while (fraction.endsWith('0')) fraction = fraction.slice(0, -1);
    return `${value < 0n ? '-' : ''}${whole}${fraction ? `.${fraction}` : ''}`;
}

/** `a - b` for two decimal strings, exact for any number of digits. */
export function subtractDecimalStrings(a: string, b: string): string {
    const scale = Math.max(fractionDigits(a), fractionDigits(b));
    return formatDecimal(toScaledInteger(a, scale) - toScaledInteger(b, scale), scale);
}

function fractionDigits(decimal: string): number {
    const point = decimal.indexOf('.');
    return point === -1 ? 0 : decimal.length - point - 1;
}

function toScaledInteger(decimal: string, scale: number): bigint {
    const [whole = '0', fraction = ''] = decimal.split('.');
    return BigInt(`${whole}${fraction.padEnd(scale, '0')}`);
}
