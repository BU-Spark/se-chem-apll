import { roleSwitchingEnabled } from '@/lib/auth/roleSwitching';
import { redirect } from 'next/navigation';
import { homeFor, requireAppUser, isAdmin } from '@/lib/auth/server';
import RoleSelector from './RoleSelector';
export default async function SelectRolePage() {
  const user = await requireAppUser();
  if (!roleSwitchingEnabled()) redirect(homeFor(user));
  return <RoleSelector currentRole={user.appRole} admin={isAdmin(user)} />;
}
