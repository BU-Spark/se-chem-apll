import { render, screen } from '@testing-library/react';
import ImprovementOffer from './ImprovementOffer';

it('links to the improvement attempt', () => {
  render(<ImprovementOffer href="/quiz?improve=1" />);
  expect(screen.getByRole('link', { name: 'Improve grade' })).toHaveAttribute('href', '/quiz?improve=1');
});

it('offers to resume an attempt already started', () => {
  render(<ImprovementOffer href="/quiz?improve=1" resuming />);
  expect(screen.getByRole('link', { name: 'Resume improvement attempt' })).toBeInTheDocument();
});
