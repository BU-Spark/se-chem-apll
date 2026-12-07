import { render, screen } from '@testing-library/react';
import ReportBugButton from '../ReportBugButton';

describe('ReportBugButton', () => {
  it('opens the bug report form in a new tab', () => {
    render(<ReportBugButton />);
    const link = screen.getByRole('link', { name: 'Report a bug' });
    expect(link).toHaveAttribute(
      'href',
      'https://docs.google.com/forms/d/1SVMpBlkmv_J-kZ4Ket910VCCgCPunEBonv4l45JFozw/viewform'
    );
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');
  });
});
