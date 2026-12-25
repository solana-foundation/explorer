// REVIEW(HOO-1701): sample answers for the review of the design. Delete this file and its call before the merge.
import type { Explanation } from './explanation';

const SAMPLES = new Map<string, Explanation>([
    // Written by hand from the transaction data.
    [
        '4LXpF3MCdp69iFmD27Sn812UNpqFPHM4qXH7Y12E964p9GHXvwMe1XEmyasogVT2N4XEctdQQLf1sHY6Gvsa5sFX',
        {
            // eslint-disable-next-line unicorn/no-null -- the route answers JSON, which has no undefined
            failure: null,
            headline: [
                { address: '3V9bd3EN5aNuhE4RiHGbZ1eZakJ1F9cDb8V4YLjCG8cg', type: 'address' },
                { text: ' sent ', type: 'text' },
                {
                    amount: { amount: '3.8', asset: 'token', mint: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v' },
                    type: 'amount',
                },
                { text: ' to ', type: 'text' },
                { address: 'B2v68t8MXb9zUms1VQKuCcvjrjKDK6fLd8ZngqmBGy1M', type: 'address' },
                { text: '.', type: 'text' },
            ],
            kind: 'transfer',
            note: [{ text: 'The transaction also advanced a nonce and set the compute budget.', type: 'text' }],
            steps: [
                {
                    instructions: [2],
                    segments: [
                        { text: 'Moved the tokens to the token account ', type: 'text' },
                        { address: 'Efc6bp3wVC2iQpewxRmKdZM8vzt9DCFFhL7EiHYNGunv', type: 'address' },
                        { text: '.', type: 'text' },
                    ],
                },
            ],
        },
    ],
    // An answer that the model gave for this transaction.
    [
        '67BkFSVbZ27icB4PnEKxJ2LQjTXUwRCsW3xmggzuvK6MwsKmeCTcUUhrzZnqekLFnpHmMWjmdzjwFQ9FfonksHCf',
        {
            failure: [
                { text: 'Instruction 7 failed when the program ', type: 'text' },
                { address: 'Ai79nstcyrAqNLjQCyf1oVtURp7NWBfB9ikUC1U2QRBm', type: 'address' },
                {
                    text: ' returned custom error code 4, and the reason for that code is not known. The swaps did not take effect and the temporary account was not kept, so the sender paid only the fee.',
                    type: 'text',
                },
            ],
            headline: [
                { address: '7dCpddNZMG65RrGCf3gUcPmdmHufik4j7cYRxY5jchbB', type: 'address' },
                {
                    text: ' tried to swap one token for another through Whirlpool and then swap it back through Raydium Clmm, but the transaction failed.',
                    type: 'text',
                },
            ],
            kind: 'swap',
            note: [
                {
                    text: 'The transaction used a nonce and included steps to create a temporary token account, ',
                    type: 'text',
                },
                { address: '6gWC1wVBetGB2mT7QCEdZdzWQUGP8sBcfdSJh6r1SGba', type: 'address' },
                { text: ', and close it after the swaps.', type: 'text' },
            ],
            steps: [
                {
                    instructions: [7],
                    segments: [
                        { text: 'Called the program ', type: 'text' },
                        { address: 'Ai79nstcyrAqNLjQCyf1oVtURp7NWBfB9ikUC1U2QRBm', type: 'address' },
                        {
                            text: ', which made a swap on Whirlpool and a swap back on Raydium Clmm before failing.',
                            type: 'text',
                        },
                    ],
                },
            ],
        },
    ],
]);

/** Returns the sample of a transaction on a Vercel preview and on a local server, and never in production. */
export function getReviewSample(signature: string): Explanation | undefined {
    const isReview = process.env.NEXT_PUBLIC_VERCEL_ENV === 'preview' || process.env.NODE_ENV === 'development';
    return isReview ? SAMPLES.get(signature) : undefined;
}
