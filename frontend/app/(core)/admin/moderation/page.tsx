import { ModerationTable } from '@/components/admin/ModerationTable';
import { AdminPageHeader } from '@/components/admin-system/shell/AdminPageHeader';
import { AdminActionLink } from '@/components/admin-system/shell/AdminActionLink';
import { moderationTabTitle, parseModerationBucket, parseModerationSurface } from '@/lib/admin/moderation-filters';
import { requireAdmin } from '@/server/admin';
import { readModerationQueue } from '@/server/admin-moderation-queue';

export const dynamic = 'force-dynamic';

type Props = { searchParams?: Promise<Record<string, string | string[] | undefined>> };

export async function generateMetadata({ searchParams }: Props) {
  const surface = (await searchParams)?.surface;
  return { title: { absolute: moderationTabTitle(parseModerationSurface(typeof surface === 'string' ? surface : null)) } };
}

export default async function AdminModerationPage({ searchParams }: Props) {
  await requireAdmin();
  const params = await searchParams;
  const param = (name: string) => typeof params?.[name] === 'string' ? params[name] : null;
  const bucket = parseModerationBucket(param('bucket'));
  const surface = parseModerationSurface(param('surface'));
  const filters = {
    queryText: param('q')?.trim().slice(0, 160) ?? '', engineId: param('engineId')?.slice(0, 200) ?? '',
    days: [1, 7, 30].includes(Number(param('days'))) ? Number(param('days')) : 0,
  };
  const page = await readModerationQueue({ bucket, surface, ...filters }).catch(error => {
    console.error('[admin/moderation] queue unavailable', error);
    return null;
  });
  return (
    <div className="flex min-w-0 flex-col gap-4">
      <AdminPageHeader title="Modération" actions={<>
        <AdminActionLink href="/admin/video-seo">SEO vidéo</AdminActionLink>
        <AdminActionLink href="/admin/playlists">Pages exemples</AdminActionLink>
      </>} />
      <ModerationTable key={JSON.stringify([surface, bucket, filters])}
        videos={page?.videos ?? []} initialCursor={page?.nextCursor ?? null}
        initialError={page ? null : 'La file de modération est indisponible. Réessaie dans un instant.'}
        initialBucket={bucket} initialSurface={surface} initialFilters={filters} embedded />
    </div>
  );
}
