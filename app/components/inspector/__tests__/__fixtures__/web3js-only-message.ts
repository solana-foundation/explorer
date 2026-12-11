/** A legacy message whose instruction count is a 4-byte compact-u16: web3.js decodes it and kit rejects it. */
export const WEB3JS_ONLY_MESSAGE = new Uint8Array([
    1,
    0,
    1,
    2,
    ...new Array<number>(32).fill(7),
    ...new Array<number>(32).fill(9),
    ...new Array<number>(32).fill(5),
    0x80,
    0x80,
    0x80,
    0x00,
]);
