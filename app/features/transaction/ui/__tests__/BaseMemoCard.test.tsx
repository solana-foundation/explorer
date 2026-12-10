import { render } from '@testing-library/react';

import { BaseMemoCard } from '../BaseMemoCard';

describe('BaseMemoCard', () => {
    it('should render nothing without memos', () => {
        const { container } = render(<BaseMemoCard memos={[]} />);

        expect(container).toBeEmptyDOMElement();
    });
});
