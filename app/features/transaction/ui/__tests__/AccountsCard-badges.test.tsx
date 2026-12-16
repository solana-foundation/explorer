import { render, screen } from '@testing-library/react';
import { describe, expect, test, vi } from 'vitest';

vi.mock('next/navigation');

import { accountsCardWithProviders } from '../__fixtures__/withTransactionProviders';

describe('transaction::AccountsCard badges', () => {
    test('should show one Program badge for a transaction that invokes one program', async () => {
        render(accountsCardWithProviders());

        expect(await screen.findAllByText('Program', { exact: true })).toHaveLength(1);
    });
});
