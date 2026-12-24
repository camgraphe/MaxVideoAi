import RecastPage, { generateMetadata as localizedMetadata } from '../../(localized)/[locale]/(marketing)/tools/recast/page';
import { DEFAULT_LOCALE } from '../../default-locale-wrapper';

export const generateMetadata = () => localizedMetadata({ params: Promise.resolve({ locale: DEFAULT_LOCALE }) });

export default function RecastDefaultPage() {
  return <RecastPage params={Promise.resolve({ locale: DEFAULT_LOCALE })} />;
}
