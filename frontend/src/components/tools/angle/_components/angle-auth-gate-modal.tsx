import type { AngleCopy } from '../_lib/angle-workspace-copy';
import { useI18n } from '@/lib/i18n/I18nProvider';
import { ToolSignInDialog } from '../../ToolSignInDialog.client';
import { buildLoginHref } from '@/lib/auth-entry-href';

export function AngleAuthGateModal({
  loginRedirectTarget,
  onClose,
  open,
  copy,
}: {
  loginRedirectTarget: string;
  onClose: () => void;
  open: boolean;
  copy: AngleCopy;
}) {
  const { locale } = useI18n();
  if (!open) return null;
  return <ToolSignInDialog copy={copy.authGate} onClose={onClose}
    signUp={buildLoginHref({ mode: 'signup', nextPath: loginRedirectTarget, locale })}
    signIn={buildLoginHref({ mode: 'signin', nextPath: loginRedirectTarget, locale })} />;
}
