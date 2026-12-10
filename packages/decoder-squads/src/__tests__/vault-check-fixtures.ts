import { address } from '@solana/kit';

export const V4_VAULT = address('8jj7zJgdr5bDndc7evM74FMGwzLPmd4u4QxNzFi1BMai');

export const V4_MULTISIG = address('7qipzLR9j1JcvdxE1XJEFgvoyFmgBpgw5hMdHBMPcJtM');

export const V4_VAULT_RESPONSE = {
    account: {
        bump: 253,
        configAuthority: '11111111111111111111111111111111',
        createKey: 'BskG16nJgpHART81mkgk1rGpZP571vRGRsDKRZJoHMii',
        members: [
            { key: 'prpHJmuXnqdaz92tBVdwsqmqyhqPLuq5Km35a5QWco3', permissions: { mask: 1 } },
            { key: 'DMzKQsLNyyxz5Qy6XTpUrmvKS9jYxHF1izM2fAsbVuuc', permissions: { mask: 7 } },
            { key: '7CZffT9hnZtCz1paZiP6pb7GgsFLAN9rAejxuk2MBoKc', permissions: { mask: 7 } },
            { key: '9jZyScVnafYtT8RLCxKJXQPYfvPXrGfTBM6ruGZXH5bR', permissions: { mask: 7 } },
            { key: 'FDwWm1wxofzbDHgWcDjYU5ojEFYEgsQWLycqSaefXgoC', permissions: { mask: 7 } },
            { key: 'F9zc8HRzUgVu76hizRD8PL3svtpuk22Ei7FLYvHWAxpG', permissions: { mask: 7 } },
        ],
        rentCollector: null,
        staleTransactionIndex: 151,
        threshold: 4,
        timeLock: 3600,
        total_signers: 5,
        transactionIndex: 162,
    },
    address: V4_MULTISIG,
    defaultVault: V4_VAULT,
    metadata: { version: 'v4' },
};

export const V3_VAULT = address('CvQZZ23qYDWF2RUpxYJ8y9K4skmuvYEEjH7fK58jtipQ');

export const V3_MULTISIG = address('7ZyDFzet6sKgZLN4D89JLfo7chu2n7nYdkFt5RCFk8Sf');

export const V3_VAULT_RESPONSE = {
    address: V3_MULTISIG,
    allow_external_execute: false,
    authority_index: 1,
    bump: 255,
    create_key: '53ypYj2P6v5doCjDba6A4qWuUgkpa6SBLAfY5o2G6xep',
    keys: [
        '3ZR4gMzciDHZudi5e1evdESKZuCQEE9QNHLkMoRsfDxQ',
        '89FnbsKH8n6FXCghGUijxh3snqx3e6VXJ7q1fQAHWkQQ',
        '8orpmxSAiVjHWBL3JDvdQtQUT4yYMDkPA72vW2cTVjiP',
        'CHRDWWqUs6LyeeoD7pJb3iRfnvYeMfwMUtf2N7zWk7uh',
        'Dg5NLa5JuwfRMkuwZEguD9RpVrcQD3536GxogUv7pLNV',
        'EhJqf1p39c8NnH5iuZAJyw778LQua1AhZWxarT5SF8sT',
        'GGG2JyBtwbPAsYwUQED8GBbj9UMi7NQa3uwN3DmyGNtz',
    ],
    metadata: { version: 'v3' },
    ms_change_index: 186,
    threshold: 4,
    transaction_index: 208,
};

export const VAULT_NOT_FOUND_RESPONSE = { message: 'Bad request: Vault not found', status: 400 };
