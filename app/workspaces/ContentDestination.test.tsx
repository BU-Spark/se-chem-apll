import { fireEvent, render, screen } from '@testing-library/react';
import { appUser } from '@/test/mocks/appIdentity';
import { creationPicker } from './creationPicker';

const mockReplace = jest.fn();
const mockFindMany = jest.fn();
jest.mock('next/navigation', () => ({ useRouter: () => ({ replace: mockReplace }) }));
jest.mock('@/lib/prisma', () => ({ prisma: { workspace: { findMany: () => mockFindMany() } } }));
const query = { searchParams: Promise.resolve({}) };
beforeEach(() => {
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
  mockFindMany.mockResolvedValue([{ id: 'chem', name: 'Chemistry' }]);
});

it('requires an explicit node destination and routes to the selected workspace', async () => {
  render(await creationPicker(appUser(), 'nodes', query));
  const submit = screen.getByRole('button', { name: 'Continue' });
  expect(submit).toBeDisabled();
  fireEvent.click(screen.getByRole('radio', { name: /Chemistry/ }));
  fireEvent.click(submit);
  expect(mockReplace).toHaveBeenCalledWith('/workspaces/chem/nodes/new?confirmed=1');
});

it('preselects the current library and allows switching to Personal', async () => {
  render(await creationPicker(appUser(), 'lessons', query, 'chem'));
  expect(screen.getByRole('radio', { name: /Chemistry/ })).toBeChecked();
  expect(screen.getByText('Cancel')).toHaveAttribute('href', '/workspaces/chem');
  fireEvent.click(screen.getByRole('radio', { name: /Personal/ }));
  fireEvent.click(screen.getByText('Continue'));
  expect(mockReplace).toHaveBeenCalledWith('/instructor/lessons/new?confirmed=1');
});

it('skips the picker for a sole destination or a confirmed choice', async () => {
  expect(await creationPicker(appUser({ appRole: 'STUDENT' }), 'nodes', query, 'chem')).toBeNull();
  expect(await creationPicker(appUser(), 'nodes', { searchParams: Promise.resolve({ confirmed: '1' }) })).toBeNull();
  mockFindMany.mockResolvedValue([]);
  expect(await creationPicker(appUser(), 'lessons', query)).toBeNull();
});
