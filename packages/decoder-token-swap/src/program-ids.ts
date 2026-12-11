import { type Address, address } from '@solana/kit';

export const LEGACY_TOKEN_SWAP_PROGRAM_IDS: {
    devnet: readonly Address[];
    mainnet: readonly Address[];
    testnet: readonly Address[];
} = {
    devnet: [
        address('BSfTAcBdqmvX5iE2PW88WFNNp2DHhLUaBKk5WrnxVkcJ'),
        address('H1E1G7eD5Rrcy43xvDxXCsjkRggz7MWNMLGJ8YNzJ8PM'),
        address('CMoteLxSPVPoc7Drcggf3QPg3ue8WPpxYyZTg77UGqHo'),
        address('EEuPz4iZA5reBUeZj6x1VzoiHfYeHMppSCnHZasRFhYo'),
    ],
    mainnet: [
        address('9qvG1zUp8xF1Bi4m6UdRNby1BAAuaDrUxSpv4CmRRMjL'),
        address('2n2dsFSgmPcZ8jkmBZLGUM2nzuFqcBGQ3JEEj6RJJcEg'),
    ],
    testnet: [
        address('2n2dsFSgmPcZ8jkmBZLGUM2nzuFqcBGQ3JEEj6RJJcEg'),
        address('9tdctNJuFsYZ6VrKfKEuwwbPp4SFdFw3jYBZU8QUtzeX'),
        address('CrRvVBS4Hmj47TPU3cMukurpmCUYUrdHYxTQBxncBGqw'),
    ],
};

export const TOKEN_SWAP_PROGRAM_IDS: readonly [Address, ...Address[]] = [
    address('SwaPpA9LAaLfeLi3a68M4DjnLqgtticKg6CnyNwgAC8'), // mainnet / testnet / devnet
    ...new Set(Object.values(LEGACY_TOKEN_SWAP_PROGRAM_IDS).flat()),
    address('5rdpyt5iGfr68qt28hkefcFyF4WtyhTwqKDmHSBG8GZx'), // localnet
];
