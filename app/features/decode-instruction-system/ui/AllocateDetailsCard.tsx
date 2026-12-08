import { address, bytes, defineInstructionCard } from '@entities/instruction-card';
import type { AllocateInfo } from '@explorer/parsers/programs/system';

export const AllocateDetailsCard = defineInstructionCard<AllocateInfo>({
    fields: info => [address('Account Address', info.account), bytes('Allocated Data Size', info.space)],
    title: 'System Program: Allocate Account',
});
