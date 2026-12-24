import RestorationPage, { generateMetadata as localizedMetadata } from '../../(localized)/[locale]/(marketing)/tools/video-restoration/page';
import { DEFAULT_LOCALE } from '../../default-locale-wrapper';

export const generateMetadata = () => localizedMetadata({ params: Promise.resolve({ locale: DEFAULT_LOCALE }) });

export default function RestorationDefaultPage() {
  return <RestorationPage params={Promise.resolve({ locale: DEFAULT_LOCALE })} />;
}
