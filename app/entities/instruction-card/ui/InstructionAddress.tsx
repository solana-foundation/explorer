import { KitAddress } from '@components/common/KitAddress';
import type { Address } from '@solana/kit';

export function InstructionAddress({ address, tokenLabel }: { address: Address; tokenLabel?: boolean | undefined }) {
    return <KitAddress address={address} link wrapLabel fetchTokenLabelInfo={tokenLabel} />;
}
