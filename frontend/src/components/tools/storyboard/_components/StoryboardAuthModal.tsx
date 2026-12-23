import { ToolSignInDialog } from '../../ToolSignInDialog.client';
import type { AppLocale } from '@/i18n/locales';
import { buildLoginHref } from '@/lib/auth-entry-href';
import type { StoryboardCopy } from '../_lib/storyboard-workspace-copy';

export function StoryboardAuthModal({ copy, onClose, example, locale }: { locale: AppLocale; copy: StoryboardCopy; onClose: () => void; example?: boolean }) {
  const nextPath = example ? '/app/tools/storyboard?example=high-tide' : '/app/tools/storyboard';
  return <ToolSignInDialog onClose={onClose}
    copy={{ title: copy.authTitle, body: copy.authBody, primary: copy.authPrimary, secondary: copy.authSecondary, close: copy.close }}
    signUp={buildLoginHref({ mode: 'signup', nextPath, locale })}
    signIn={buildLoginHref({ mode: 'signin', nextPath, locale })} />;
}
