export function findIdlError<T extends { code: number }>(
    errors: readonly T[] | undefined,
    code: number,
): T | undefined {
    return errors?.find(error => error.code === code);
}
