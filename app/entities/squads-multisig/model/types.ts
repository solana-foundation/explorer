import type { SquadsVaultCheckResponse } from '@explorer/decoder-squads/vault-check';
import { PublicKey } from '@solana/web3.js';
import { array, type Infer, instance, number, type } from 'superstruct';

export type SquadsMultisigMapInfo = Extract<SquadsVaultCheckResponse, { isSquad: true }>;

export const SquadsV4MultisigAccount = type({
    members: array(type({ key: instance(PublicKey) })),
    threshold: number(),
});

export const SquadsV3MultisigAccount = type({ keys: array(instance(PublicKey)), threshold: number() });

export type MinimalMultisigInfo =
    | { version: 'v4'; multisig: Infer<typeof SquadsV4MultisigAccount> }
    | { version: 'v3'; multisig: Infer<typeof SquadsV3MultisigAccount> };
