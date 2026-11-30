import { notFound } from 'next/navigation';
import { PermissionAction } from '@prisma/client';
import { can, requireUser } from '@/lib/auth';
import { PM_DIRECTORY } from '@/lib/property-management';
import { ManagementProfile } from '@/components/property/ManagementProfile';

/** Detail pages under a module. Only the Management Directory has one so far (company profiles). */
export default async function Page({ params }: { params: Promise<{ slug: string; id: string }> }) {
  const { slug, id } = await params;
  if (slug !== PM_DIRECTORY) notFound();
  const user = await requireUser();
  if (!can(user, slug, PermissionAction.VIEW)) notFound();
  return <ManagementProfile id={id} perms={{ create: can(user, slug, PermissionAction.CREATE), edit: can(user, slug, PermissionAction.EDIT), delete: can(user, slug, PermissionAction.DELETE) }} />;
}
