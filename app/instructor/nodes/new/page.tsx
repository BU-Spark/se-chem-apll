import { creationPicker, type CreationQuery } from '@/app/workspaces/creationPicker';
import NodeForm from '@/app/components/NodeForm/NodeForm';
import { requireInstructor } from '@/lib/auth/server';
export default async function NewNodePage(query: CreationQuery) {
  const user = await requireInstructor();
  const picker = await creationPicker(user, 'nodes', query);
  if (picker) return picker;
  return (
    <>
      <p>
        Creating in <strong>Personal</strong>
      </p>
      <NodeForm mode="create" />
    </>
  );
}
