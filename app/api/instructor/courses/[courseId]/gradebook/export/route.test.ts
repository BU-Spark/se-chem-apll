/** @jest-environment node */
import { GET } from './route';
import { apiAccess } from '@/lib/auth/api';
import { loadGradebook } from '@/lib/gradebook';
import { appUser } from '@/test/mocks/appIdentity';
jest.mock('@/lib/auth/api', () => ({ apiAccess: jest.fn() }));
jest.mock('@/lib/gradebook', () => ({ ...jest.requireActual('@/lib/gradebook'), loadGradebook: jest.fn() }));
const context = { params: Promise.resolve({ courseId: 'c1' }) };
beforeEach(() => {
  jest.clearAllMocks();
  (apiAccess as jest.Mock).mockResolvedValue({ user: appUser(), error: null });
});
it('exports authorized grades with download and private cache headers', async () => {
  (loadGradebook as jest.Mock).mockResolvedValue({
    lessons: [{ id: 'a', title: 'Atoms' }],
    rows: [{ id: 's', name: 'Student', email: 's@example.com', grades: { a: { percentage: 75 } } }],
  });
  const response = await GET(new Request('http://localhost'), context);
  expect(apiAccess).toHaveBeenCalledWith('instructor');
  expect(loadGradebook).toHaveBeenCalledWith(appUser(), 'c1');
  expect(response.headers.get('Content-Type')).toContain('text/csv');
  expect(response.headers.get('Content-Disposition')).toContain('attachment');
  expect(response.headers.get('Cache-Control')).toBe('private, no-store');
  expect(await response.text()).toContain('"s","Student","s@example.com","75"');
});
it('rejects unavailable courses and unauthorized callers without exporting data', async () => {
  (loadGradebook as jest.Mock).mockResolvedValue(null);
  expect((await GET(new Request('http://localhost'), context)).status).toBe(404);
  (loadGradebook as jest.Mock).mockClear();
  (apiAccess as jest.Mock).mockResolvedValue({ user: null, error: new Response(null, { status: 403 }) });
  expect((await GET(new Request('http://localhost'), context)).status).toBe(403);
  expect(loadGradebook).not.toHaveBeenCalled();
});
