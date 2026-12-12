'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import grid from '@/app/components/InstructorGrid/grid.module.css';
import styles from './ContentDestination.module.css';

export default function ContentDestination({
  kind,
  workspaces,
  personal,
  current,
}: {
  kind: 'nodes' | 'lessons';
  workspaces: { id: string; name: string }[];
  personal: boolean;
  current?: string;
}) {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const [selected, setSelected] = useState(current ? `/workspaces/${current}` : '');
  const cancel = current ? `/workspaces/${current}` : `/instructor/${kind}`;
  const options = workspaces.map((w) => ({ path: `/workspaces/${w.id}`, name: w.name, detail: 'Shared workspace' }));
  if (personal) options.unshift({ path: '/instructor', name: 'Personal', detail: 'Your personal library' });
  useEffect(() => {
    const element = dialog.current!;
    element.showModal();
    return () => element.close();
  }, []);
  return (
    <dialog
      ref={dialog}
      className={styles.dialog}
      aria-labelledby="destination-title"
      onCancel={(event) => {
        event.preventDefault();
        router.replace(cancel);
      }}
    >
      <h2 id="destination-title">Create a new {kind === 'nodes' ? 'node' : 'lesson'}</h2>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (selected) router.replace(`${selected}/${kind}/new?confirmed=1`);
        }}
      >
        <fieldset>
          <legend>Where would you like to create it?</legend>
          {options.map(({ path, name, detail }) => (
            <label key={path}>
              <input
                type="radio"
                name="destination"
                required
                checked={selected === path}
                onChange={() => setSelected(path)}
              />
              <span>
                {name}
                <small>{detail}</small>
              </span>
            </label>
          ))}
        </fieldset>
        <Link href="/workspaces/new">+ Create new workspace</Link>
        <footer>
          <Link replace href={cancel}>
            Cancel
          </Link>
          <button className={grid.createButton} disabled={!selected}>
            Continue
          </button>
        </footer>
      </form>
    </dialog>
  );
}
