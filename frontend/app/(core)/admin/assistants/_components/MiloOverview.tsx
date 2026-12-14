import Link from 'next/link';
import { AdminNotice } from '@/components/admin-system/feedback/AdminNotice';
import { AdminSection } from '@/components/admin-system/shell/AdminSection';
import { AdminMetricGrid } from '@/components/admin-system/surfaces/AdminMetricGrid';
import { AdminStatTable } from '@/components/admin-system/surfaces/AdminStatTable';
import { ADMIN_TIME_ZONE, formatAdminReportingTime } from '@/lib/admin/reporting-window';
import { miloRanges, type MiloRange } from '@/server/admin-assistant-review/contracts';
import type { MiloCounts, MiloMetrics } from '@/server/admin-assistant-review/milo-metrics';
import type { MiloCosts } from '@/server/admin-assistant-review/milo-costs';
import { STUDIO_SOL_CREDITS_PER_DOLLAR } from '@/lib/studio/assistance-contract';

const count = new Intl.NumberFormat('en-US').format;
const quantity = (n: number, label: string) => `${count(n)} ${label}${n === 1 ? '' : 's'}`;
const percent = new Intl.NumberFormat('en-US', { style: 'percent', maximumFractionDigits: 1 });
const date = new Intl.DateTimeFormat('en-GB', { timeZone: ADMIN_TIME_ZONE, day: 'numeric', month: 'short' });
const rate = (part: number, base: number) => base ? percent.format(part / base) : '—';
const resolved = (row: MiloCounts) => row.complete + row.partial + row.failed;
const dollars = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format;
function cost(row: MiloCosts['total'] | NonNullable<MiloCosts['workspaces']>[number]) {
  const { minUsd, maxUsd } = row;
  if ('priced' in row && !row.priced && row.unpriced) return '—';
  const usd = (n: number) => n > 0 && n < 0.01 ? '<$0.01' : dollars(n);
  return usd(minUsd) === usd(maxUsd) ? usd(minUsd) : `${usd(minUsd)}–${usd(maxUsd)}`;
}

type Props = { metrics: MiloMetrics; period: MiloRange; href: (period: MiloRange) => string };

export function MiloOverview({ metrics, period, href }: Props) {
  return (
    <AdminSection
      title="Milo usage and outcomes"
      description={`${date.format(new Date(metrics.from))} – ${formatAdminReportingTime(metrics.to)} Madrid · Create and Studio · Admin excluded. Filters below only affect the list.`}
      action={
        <nav aria-label="Milo reporting period" className="flex gap-1 rounded-lg border border-border p-1 text-xs font-medium">
          {miloRanges.map(value => (
            <Link key={value} href={href(value)} prefetch={false} scroll={false}
              aria-current={period === value ? 'page' : undefined}
              className={`rounded-md px-3 py-2 ${period === value ? 'bg-text-primary text-surface' : 'text-text-secondary hover:bg-bg'}`}>
              {value.slice(0, -1)} days
            </Link>
          ))}
        </nav>
      }
      contentClassName="pb-2"
    >
      {metrics.status === 'unavailable'
        ? <AdminNotice tone="warning" className="mt-3">Milo metrics are unavailable for this period. Review records load separately.</AdminNotice>
        : <MiloSummary metrics={metrics} />}
    </AdminSection>
  );
}

function MiloSummary({ metrics }: { metrics: Extract<MiloMetrics, { status: 'available' }> }) {
  const { total, composer, studio, studioJobs, costs } = metrics;
  const reviewed = total.useful + total.needsWork;
  const finished = resolved(total);
  return (
    <>
      <AdminMetricGrid columnsClassName="grid-cols-2 sm:grid-cols-3 2xl:grid-cols-6" items={[
        { label: 'Milo accounts', value: count(total.accounts), helper: `${quantity(total.requests, 'request')} across both workspaces` },
        { label: 'Creator adoption', value: rate(total.creatorsUsingMilo, total.activeCreators),
          helper: `${count(total.creatorsUsingMilo)} of ${quantity(total.activeCreators, 'active creator')} used Milo` },
        { label: 'Used on 2+ days', value: rate(total.repeatAccounts, total.accounts),
          helper: `${count(total.repeatAccounts)} of ${quantity(total.accounts, 'Milo account')}` },
        { label: 'Top account share', value: rate(total.largestAccountRequests, total.requests),
          helper: `${count(total.largestAccountRequests)} of ${quantity(total.requests, 'request')} from one account` },
        { label: 'Reply success', value: rate(total.complete, finished),
          helper: `${count(total.complete)} full ${total.complete === 1 ? 'reply' : 'replies'} out of ${quantity(finished, 'resolved request')}` },
        { label: 'Chat cost · USD', value: costs ? cost(costs.total) : '—',
          helper: costs ? `${quantity(costs.total.priced, 'priced call')} · ${count(costs.total.unpriced)} unpriced` : 'Supplier costs unavailable' },
      ]} />
      {costs?.launch === null && <AdminNotice tone="warning">Launch budget unavailable. Check accounting before enabling additional usage.</AdminNotice>}
      {costs?.launch && <AdminNotice className="my-3" tone={costs.launch.alert ? 'warning' : 'info'}>
        <p className="text-text-primary">
          {costs.launch.alert ? 'Review launch spending. ' : ''}Milo launch · {dollars(costs.launch.grossUsd)} of {dollars(costs.launch.limitUsd)} committed.
          {' '}{dollars(costs.launch.giftCents / 100)} left for extra messages. Includes admin, media and pending reservations since launch, across all reporting periods.
        </p>
      </AdminNotice>}
      {total.requests ? (
        <div className="flex flex-wrap gap-x-5 gap-y-1 py-3 text-xs leading-5 text-text-secondary">
          <span>{count(total.failed)} failed · {count(composer.spendingLimits)} blocked by limits in Create</span>
          <span>{count(studio.partial)} partial Studio {studio.partial === 1 ? 'reply' : 'replies'} · {count(total.requests - finished)} unresolved</span>
          <span>{quantity(reviewed, 'internal review')}</span>
        </div>
      ) : <p className="py-3 text-sm text-text-secondary">No Milo requests recorded in this period.</p>}
      <details className="border-b border-hairline text-sm">
        <summary className="cursor-pointer py-2 font-medium text-text-primary">Workspaces, costs and metric definitions</summary>
        <div className="divide-y divide-hairline border-y border-hairline lg:hidden">
          {[composer, studio].map(row => (
            <div key={row.source} className="py-2 text-xs leading-5 text-text-secondary tabular-nums">
              <p className="flex items-center justify-between font-semibold text-text-primary">
                <span>{row.source === 'composer' ? 'Create' : 'Studio'}</span>
                <span>{rate(row.complete, resolved(row))} success</span>
              </p>
              <p>{quantity(row.accounts, 'account')} · {quantity(row.requests, 'request')}</p>
              <p>{count(row.complete)} full · {count(row.partial)} partial · {count(row.failed)} failed · {count(row.requests - resolved(row))} unresolved</p>
            </div>
          ))}
        </div>
        <AdminStatTable className="hidden lg:block" rows={[composer, studio]} getRowKey={row => row.source} empty={null}
          tableClassName="whitespace-nowrap tabular-nums" columns={[
            { key: 'name', header: 'Workspace', render: row => row.source === 'composer' ? 'Create' : 'Studio' },
            { key: 'accounts', header: 'Accounts', render: row => count(row.accounts) },
            { key: 'requests', header: 'Requests', render: row => count(row.requests) },
            { key: 'full', header: 'Full replies', render: row => count(row.complete) },
            { key: 'rate', header: 'Success', render: row => rate(row.complete, resolved(row)) },
            { key: 'partial', header: 'Partial', render: row => count(row.partial) },
            { key: 'failed', header: 'Failed', render: row => count(row.failed) },
            { key: 'open', header: 'Unresolved', render: row => count(row.requests - resolved(row)) },
          ]} />
        <div className="grid gap-3 py-3 text-xs leading-5 text-text-secondary md:grid-cols-2">
          {costs && (
            <div className="md:col-span-2">
              <div className="flex flex-wrap gap-x-6 gap-y-1 text-sm tabular-nums text-text-primary">
                {costs.levels.map(row => <span key={row.level}>{row.level} · <strong>{cost(row)}</strong> ({count(row.priced)} priced{row.unpriced ? `, ${count(row.unpriced)} unpriced` : ''})</span>)}
              </div>
              <p>Supplier cost for settled chat calls created in this period, including deleted projects. A request can use several calls. Excludes media analysis and generation.</p>
              {costs.workspaces === null && <p>Workspace credit accounting is unavailable.</p>}
              {!!costs.workspaces?.length && (
                <>
                  <div className="my-2 grid gap-2 sm:grid-cols-2">
                    {costs.workspaces.map(row => (
                      <div key={row.workspace} className="rounded-lg border border-hairline p-3 tabular-nums">
                        <strong className="text-text-primary">{row.workspace} · {cost(row)} supplier cost</strong>
                        <p>{count(row.included)} included credits used · {rate(row.cached, row.input)} of input tokens cached</p>
                        <p>{count(row.purchased)} purchased credits used ({dollars(row.purchased / STUDIO_SOL_CREDITS_PER_DOLLAR)})</p>
                      </div>
                    ))}
                  </div>
                  <p>Credits used on priced calls after refunds. Pack usage is valued at the credit conversion rate. Provider promotions are excluded.</p>
                </>
              )}
            </div>
          )}
          <p><strong>Create.</strong> {quantity(composer.proposals, 'prompt or script proposal')} in {count(composer.complete)} full {composer.complete === 1 ? 'reply' : 'replies'}. Apply and generation are untracked here.</p>
          <p><strong>Studio.</strong> {studioJobs
            ? `${count(studioJobs.completed)} of ${quantity(studioJobs.linked, 'linked job')} completed for ${quantity(studioJobs.accounts, 'account')}.`
            : 'Linked generation outcomes are unavailable.'}</p>
          <p><strong>Adoption.</strong> Active creators have a completed generation submitted in this period. Each Milo account counts once overall, even if it used both workspaces. Days follow Madrid time.</p>
          <p><strong>Reply success.</strong> Full replies divided by full, partial and failed requests. Studio replies requiring continuation count as partial. Pending and unknown states stay unresolved.</p>
          <p className="md:col-span-2"><strong>Internal reviews.</strong> {reviewed
            ? `${count(total.useful)} useful and ${count(total.needsWork)} needing work, using the latest verdict per request.`
            : 'No requests have a current rating.'} Customer satisfaction is unmeasured.</p>
        </div>
      </details>
    </>
  );
}
