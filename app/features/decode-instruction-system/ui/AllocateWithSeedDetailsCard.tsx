import { address, bytes, defineInstructionCard, string } from '@entities/instruction-card';
import type { AllocateWithSeedInfo } from '@explorer/parsers/programs/system';

export const AllocateWithSeedDetailsCard = defineInstructionCard<AllocateWithSeedInfo>({
    fields: info => [
        address('Account Address', info.account),
        address('Base Address', info.base),
        string('Seed', info.seed),
        bytes('Allocated Data Size', info.space),
        address('Assigned Program Id', info.owner),
    ],
    title: 'System Program: Allocate Account w/ Seed',
});
