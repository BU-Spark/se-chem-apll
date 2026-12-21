import { render, screen } from '@testing-library/react';
import ReportBugButton from '../ReportBugButton';

describe('ReportBugButton', () => {
  it('opens the bug report form in a new tab', () => {
    render(<ReportBugButton />);
    const link = screen.getByRole('link', { name: 'Report a bug' });
    expect(link).toHaveAttribute(
      'href',
      'https://docs.google.com/forms/d/e/1FAIpQLSdZNcx6bJN0ZismkOKEGaDIPxmNjVewzvA13Rw1Oc9jXr6PGQ/viewform'
    );
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');
  });
});
