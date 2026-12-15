import { headers } from 'next/headers';
import { revalidatePath } from 'next/cache';
import { AdminEmptyState } from '@/components/admin-system/feedback/AdminEmptyState';
import { AdminNotice } from '@/components/admin-system/feedback/AdminNotice';
import { AdminSection } from '@/components/admin-system/shell/AdminSection';
import { requireAdmin } from '@/server/admin';
import {
  loadAdminMcpTrialOperations,
  manualReleaseMcpTrial,
} from '@/server/admin-mcp-trial-operations';

type HeaderReader = Pick<Headers, 'get'>;

export function assertSameOrigin(requestHeaders: HeaderReader): void {
  const origin = requestHeaders.get('origin')?.trim() ?? '';
  const host = (
    requestHeaders.get('x-forwarded-host')
    ?? requestHeaders.get('host')
    ?? ''
  ).trim().toLowerCase();
  const forwardedProtocol = requestHeaders.get('x-forwarded-proto')?.trim().toLowerCase();
  const local = /^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/u.test(host);
  let parsed: URL;
  try {
    parsed = new URL(origin);
  } catch {
    throw new Error('Invalid admin action origin.');
  }
  const protocol = local && !forwardedProtocol
    ? parsed.protocol
    : forwardedProtocol === 'http' && local
      ? 'http:'
      : 'https:';
  if (!host
    || (protocol !== 'http:' && protocol !== 'https:')
    || parsed.username
    || parsed.password
    || parsed.host.toLowerCase() !== host
    || parsed.protocol !== protocol
    || parsed.origin !== origin) {
    throw new Error('Invalid admin action origin.');
  }
}

export function normalizeManualReleaseFormData(formData: FormData): {
  userId: string;
  jobId: string;
  reason: string;
} {
  const entries = Array.from(formData.entries());
  const expected = new Set(['userId', 'jobId', 'reason']);
  if (entries.length !== expected.size
    || entries.some(([key, value]) => !expected.has(key) || typeof value !== 'string')
    || new Set(entries.map(([key]) => key)).size !== expected.size) {
    throw new Error('Invalid MCP trial manual release input.');
  }
  const values = Object.fromEntries(entries) as Record<string, string>;
  return {
    userId: values.userId ?? '',
    jobId: values.jobId ?? '',
    reason: values.reason ?? '',
  };
}

export async function releaseTrialAction(formData: FormData): Promise<void> {
  'use server';
  const adminId = await requireAdmin();
  assertSameOrigin(await headers());
  const input = normalizeManualReleaseFormData(formData);
  await manualReleaseMcpTrial({
    adminId,
    userId: input.userId,
    jobId: input.jobId,
    reason: input.reason as 'provider_confirmed_no_output' | 'support_verified_no_output',
  });
  revalidatePath('/admin/mcp');
}

function integer(value: number | null): string {
  return value === null ? 'Indisponible' : new Intl.NumberFormat('fr-FR').format(value);
}

function money(value: number | null): string {
  return value === null
    ? 'Indisponible'
    : new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'USD' }).format(value / 100);
}

export async function McpTrialControls({
  inspectionUserId = null,
}: {
  inspectionUserId?: string | null;
}) {
  await requireAdmin();
  const operations = await loadAdminMcpTrialOperations({ inspectionUserId });
  const inspection = operations.inspection;
  const releaseAvailable = operations.availability === 'available'
    && inspection?.entitlementState === 'reserved'
    && inspection.outputPresent === false
    && inspection.jobId !== null;

  return (
    <AdminSection
      title="État du programme"
      description="Vérifie les réservations et les résultats avant de libérer un essai."
    >
      <div className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-3">
          <OperationValue label="Configuration publiée" value={operations.killSwitch.checkedIn ? 'Activé' : 'Désactivé'} />
          <OperationValue label="Configuration du serveur" value={operations.killSwitch.runtime ? 'Activé' : 'Désactivé'} />
          <OperationValue label="État effectif" value={operations.killSwitch.effective ? 'Activé' : 'Désactivé'} />
        </div>

        {operations.availability === 'unavailable' ? (
          <AdminNotice tone="warning">
            Essais indisponibles pour le moment ({operations.reasonCode}).
          </AdminNotice>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-6">
            <OperationValue label="Acceptés" value={integer(operations.counts?.accepted ?? null)} />
            <OperationValue label="Réservés" value={integer(operations.counts?.reserved ?? null)} />
            <OperationValue label="Consommés" value={integer(operations.counts?.consumed ?? null)} />
            <OperationValue label="Libérés" value={integer(operations.counts?.released ?? null)} />
            <OperationValue label="Coût fournisseur" value={money(operations.providerCostCents)} />
            <OperationValue label="Fréquence suspecte (24 h)" value={integer(operations.suspiciousVelocity)} />
          </div>
        )}

        <form method="get" className="flex flex-wrap items-end gap-3 border-y border-hairline py-4">
          <input type="hidden" name="controls" value="trial" />
          <label className="min-w-0 flex-1 text-sm text-text-secondary">
            Identifiant exact du compte
            <input
              name="trialUserId"
              defaultValue={inspectionUserId ?? ''}
              autoComplete="off"
              className="mt-1 w-full rounded-lg border border-border bg-surface px-3 py-2 font-mono text-sm text-text-primary"
            />
          </label>
          <button type="submit" className="rounded-lg border border-border bg-surface px-4 py-2 text-sm font-semibold text-text-primary">
            Vérifier le compte
          </button>
        </form>

        {inspectionUserId && !inspection ? (
          <AdminEmptyState>Aucun essai retrouvé pour ce compte ou contrôle indisponible.</AdminEmptyState>
        ) : null}

        {inspection ? (
          <div className="py-2">
            <dl className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <OperationValue label="Compte" value={inspection.userId} mono />
              <OperationValue label="Droit à l’essai" value={inspection.entitlementState} />
              <OperationValue label="Devis" value={inspection.quoteState ?? '—'} />
              <OperationValue label="État de la génération" value={inspection.jobState ?? '—'} />
              <OperationValue label="Résultat disponible" value={inspection.outputPresent ? 'Oui' : 'Non'} />
              <OperationValue label="Réservé le" value={inspection.reservedAt ?? 'Aucune réservation'} />
            </dl>
            {releaseAvailable ? (
              <form action={releaseTrialAction} className="mt-4 flex flex-wrap items-end gap-3 border-t border-hairline pt-4">
                <input type="hidden" name="userId" value={inspection.userId} />
                <input type="hidden" name="jobId" value={inspection.jobId ?? ''} />
                <label className="text-sm text-text-secondary">
                  Motif vérifié
                  <select required name="reason" defaultValue="" className="mt-1 block rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text-primary">
                    <option value="" disabled>Choisir le motif de libération</option>
                    <option value="support_verified_no_output">Absence de résultat vérifiée par le support</option>
                    <option value="provider_confirmed_no_output">Absence de résultat confirmée par le fournisseur</option>
                  </select>
                </label>
                <button type="submit" className="rounded-lg border border-danger/40 px-4 py-2 text-sm font-semibold text-danger">
                  Libérer l’essai réservé
                </button>
              </form>
            ) : (
              <AdminNotice tone="info">Seul un essai réservé, cohérent et sans résultat peut être libéré.</AdminNotice>
            )}
          </div>
        ) : null}
      </div>
    </AdminSection>
  );
}

function OperationValue({ label, value, mono = false }: {
  label: string;
  value: string;
  mono?: boolean;
}) {
  return (
    <div className="py-2">
      <dt className="text-xs text-text-muted">{label}</dt>
      <dd className={mono ? 'mt-1 break-all font-mono text-xs text-text-primary' : 'mt-1 text-sm font-semibold text-text-primary'}>{value}</dd>
    </div>
  );
}
