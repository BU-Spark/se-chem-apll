import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Select Role',
  description: 'Choose your role to get started',
};

export default function SelectRoleLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
