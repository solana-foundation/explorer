import { Address } from '@components/common/Address';
import type { ComponentProps } from 'react';

// Distributes over the union of `address` and `pubkey`, which a plain `Omit` merges into two optional props.
type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;

type Props = DistributiveOmit<ComponentProps<typeof Address>, 'alignRight' | 'inline' | 'wrapLabel'>;

export function InlineAddress(props: Props) {
    return (
        <span className="inline-block max-w-full align-bottom">
            <Address {...props} inline />
        </span>
    );
}
