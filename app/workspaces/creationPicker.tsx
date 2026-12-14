import { canTeach, isAdmin, type Principal } from '@/lib/auth/policy';
import { prisma } from '@/lib/prisma';
import ContentDestination from './ContentDestination';

export type CreationQuery = { searchParams: Promise<{ confirmed?: string }> };

export async function creationPicker(
  user: Principal,
  kind: 'nodes' | 'lessons',
  query: CreationQuery,
  current?: string
) {
  if ((await query.searchParams).confirmed === '1') return null;
  const workspaces = await prisma.workspace.findMany({
    where: isAdmin(user) ? {} : { members: { some: { userId: user.id, role: { in: ['OWNER', 'ADMIN', 'EDITOR'] } } } },
    select: { id: true, name: true },
    orderBy: { name: 'asc' },
  });
  const personal = canTeach(user);
  if (workspaces.length + Number(personal) <= 1) return null;
  return <ContentDestination kind={kind} workspaces={workspaces} personal={personal} current={current} />;
}
