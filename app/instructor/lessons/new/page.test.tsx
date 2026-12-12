import { appUser, mockGetAppUser } from '@/test/mocks/appIdentity';
jest.mock('@/lib/auth/identity', () => ({
  getAppUser: jest.requireActual('@/test/mocks/appIdentity').mockGetAppUser,
}));
import NewLessonPage from './page';

const mockNodeFindMany = jest.fn();

jest.mock('@/lib/prisma', () => ({
  prisma: {
    workspace: { findMany: jest.fn().mockResolvedValue([]) },
    node: { findMany: (...args: unknown[]) => mockNodeFindMany(...args) },
  },
}));

describe('NewLessonPage', () => {
  it('only queries published nodes for the import picker', async () => {
    mockGetAppUser.mockResolvedValue(appUser({ clerkUserId: 'instructor-1' }));
    mockNodeFindMany.mockResolvedValue([]);

    await NewLessonPage({ searchParams: Promise.resolve({}) });

    expect(mockNodeFindMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ isDraft: false }),
      })
    );
  });
});
