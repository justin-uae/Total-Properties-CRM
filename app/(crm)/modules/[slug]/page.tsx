import { ModulePage } from '@/components/ModulePage';
import { CalendarView } from '@/components/CalendarView';
import { SettingsPage } from '@/components/SettingsPage';
import { ReceptionDashboard } from '@/components/ReceptionDashboard';
import { ReportPage } from '@/components/ReportPage';
import { EmailCenter } from '@/components/EmailCenter';
import { BulletinPage } from '@/components/BulletinPage';
import { ManagementDirectory } from '@/components/property/ManagementDirectory';
import { PropertyAvailability } from '@/components/property/PropertyAvailability';
import { CommissionsPage } from '@/components/property/CommissionsPage';
import { DocumentsPage } from '@/components/property/DocumentsPage';
import { PM_COMMISSIONS, PM_DIRECTORY, PM_DOCUMENTS, PM_LISTS, PM_PROPERTIES, PM_REQUIREMENTS } from '@/lib/property-management';
import { isReportKey } from '@/lib/report-types';
import { moduleMap } from '@/lib/modules';
import { can, requireUser } from '@/lib/auth';
import { navHiddenModules } from '@/lib/roleNav';
import { PermissionAction } from '@prisma/client';
import { notFound, redirect } from 'next/navigation';

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!moduleMap[slug]) notFound();
  const user = await requireUser();
  // Mirrors AppShell's canSee(): nav-hidden modules (permission granted only so a dropdown
  // elsewhere can look records up) are never a browsable page, and everything else needs an
  // explicit VIEW permission (or Master Admin — "dashboard" has no Permission rows for anyone
  // else, so it 404s here too; its real home is the dedicated /dashboard route). Without this,
  // a user could bypass the hidden sidebar link by typing the URL directly.
  if ((navHiddenModules[user.role] || []).includes(slug) || !can(user, slug, PermissionAction.VIEW)) notFound();
  if (slug === 'calendar') return <CalendarView />;
  if (slug === 'reception-dashboard') return <ReceptionDashboard />;
  if (isReportKey(slug)) return <ReportPage report={slug} />;
  if (slug === 'email-center') return <EmailCenter />;
  if (slug === 'tenant-bulletin') return <BulletinPage />;
  if (slug === PM_PROPERTIES) {
    return <PropertyAvailability canExport={can(user, slug, PermissionAction.EXPORT)} perms={{ create: can(user, slug, PermissionAction.CREATE), edit: can(user, slug, PermissionAction.EDIT), delete: can(user, slug, PermissionAction.DELETE) }} />;
  }
  // Availability lists live on the Property Availability page and company profiles.
  if (slug === PM_LISTS) redirect(`/modules/${PM_PROPERTIES}`);
  if (slug === PM_REQUIREMENTS) redirect(`/modules/${PM_DOCUMENTS}`);
  if (slug === PM_DOCUMENTS) {
    return <DocumentsPage canExport={can(user, slug, PermissionAction.EXPORT)} perms={{ create: can(user, slug, PermissionAction.CREATE), edit: can(user, slug, PermissionAction.EDIT), delete: can(user, slug, PermissionAction.DELETE) }} />;
  }
  if (slug === PM_COMMISSIONS) {
    return <CommissionsPage canExport={can(user, slug, PermissionAction.EXPORT)} perms={{ create: can(user, slug, PermissionAction.CREATE), edit: can(user, slug, PermissionAction.EDIT), delete: can(user, slug, PermissionAction.DELETE) }} />;
  }
  if (slug === PM_DIRECTORY) {
    return <ManagementDirectory canExport={can(user, slug, PermissionAction.EXPORT)} perms={{ create: can(user, slug, PermissionAction.CREATE), edit: can(user, slug, PermissionAction.EDIT), delete: can(user, slug, PermissionAction.DELETE) }} />;
  }
  if (slug === 'settings') {
    if (user.role !== 'MASTER_ADMIN') notFound();
    return <SettingsPage />;
  }
  return <ModulePage slug={slug} canInvoice={can(user, 'invoices', PermissionAction.CREATE)} />;
}
