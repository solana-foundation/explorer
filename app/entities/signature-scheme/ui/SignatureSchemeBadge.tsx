import { Badge } from '@components/shared/ui/badge';
import { SIGNATURE_SCHEME } from '@explorer/parsers/transaction';

import { type SignatureScheme, signatureSchemeLabel } from '../lib/signature-scheme';

export function SignatureSchemeBadge({ scheme }: { scheme: SignatureScheme }) {
    return (
        <Badge ui="dashkit" variant={scheme === SIGNATURE_SCHEME.mlDsa44 ? 'info' : 'gray'}>
            {signatureSchemeLabel(scheme)}
        </Badge>
    );
}
