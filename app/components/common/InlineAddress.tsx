import { Address } from '@components/common/Address';
import type { ComponentProps } from 'react';

export function InlineAddress(props: ComponentProps<typeof Address>) {
    return (
        <span className="inline-block max-w-full align-bottom">
            <Address {...props} inline />
        </span>
    );
}
