export function formatDecimal(value: bigint, scale: number): string {
    // Moves the point in the digits, because a division as `number` loses digits above 2^53.
    const digits = (value < 0n ? -value : value).toString().padStart(scale + 1, '0');
    const whole = digits.slice(0, digits.length - scale);
    let fraction = digits.slice(digits.length - scale);
    while (fraction.endsWith('0')) fraction = fraction.slice(0, -1);
    return `${value < 0n ? '-' : ''}${whole}${fraction ? `.${fraction}` : ''}`;
}
