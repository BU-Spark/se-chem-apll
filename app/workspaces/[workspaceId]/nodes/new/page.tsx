import { creationPicker, type CreationQuery } from '@/app/workspaces/creationPicker';
import NodeForm from '@/app/components/NodeForm/NodeForm';
import { requireAppUser } from '@/lib/auth/server';
import { requireWorkspace } from '@/lib/workspaces/access';
import { workspacePageAccess } from '@/lib/workspaces/pages';
export default async function NewWorkspaceNode(query: CreationQuery & { params: Promise<{ workspaceId: string }> }) {
  const user = await requireAppUser();
  const { workspaceId } = await query.params;
  const workspace = await workspacePageAccess(() => requireWorkspace(user, workspaceId, 'content.create'));
  const picker = await creationPicker(user, 'nodes', query, workspaceId);
  if (picker) return picker;
  return (
    <>
      <p>
        Creating in <strong>{workspace.name}</strong>
      </p>
      <NodeForm mode="create" workspaceId={workspaceId} returnTo={`/workspaces/${workspaceId}`} />
    </>
  );
}
