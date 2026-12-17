import { Badge } from '@components/shared/ui/badge';
import { type SignatureScheme, SignatureSchemeBadge } from '@entities/signature-scheme';
import type { TransactionAccount } from '@explorer/parsers/transaction';

type Props = {
    account: TransactionAccount;
    index: number;
    isProgram: boolean;
    /** The scheme of this signer's signature. Absent for non-signers and until the raw transaction loads. */
    signatureScheme?: SignatureScheme | undefined;
};

export function AccountBadges({ account, index, isProgram, signatureScheme }: Props) {
    return (
        <>
            {index === 0 && (
                <Badge ui="dashkit" variant="success">
                    Fee Payer
                </Badge>
            )}
            {account.signer && (
                <Badge ui="dashkit" variant="info">
                    Signer
                </Badge>
            )}
            {signatureScheme && <SignatureSchemeBadge scheme={signatureScheme} />}
            {account.writable && (
                <Badge ui="dashkit" variant="danger">
                    Writable
                </Badge>
            )}
            {isProgram && (
                <Badge ui="dashkit" variant="warning">
                    Program
                </Badge>
            )}
            {account.source === 'lookupTable' && (
                <Badge ui="dashkit" variant="gray">
                    Address Table Lookup
                </Badge>
            )}
        </>
    );
}
