import StoryboardPage, { generateMetadata as localizedMetadata } from '../../(localized)/[locale]/(marketing)/tools/storyboard/page';
import { DEFAULT_LOCALE } from '../../default-locale-wrapper';

export const generateMetadata = () => localizedMetadata({ params: Promise.resolve({ locale: DEFAULT_LOCALE }) });

export default function StoryboardDefaultPage() {
  return <StoryboardPage params={Promise.resolve({ locale: DEFAULT_LOCALE })} />;
}
