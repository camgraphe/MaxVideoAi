import Academy, { generateMetadata as localizedMetadata } from '@/app/(localized)/[locale]/(marketing)/academy/page';
import DefaultMarketingLayout from '@/app/default-marketing-layout';
import { DEFAULT_LOCALE } from '@/app/default-locale-wrapper';

export const revalidate = 3600;
const params = Promise.resolve({ locale: DEFAULT_LOCALE });
export const generateMetadata = () => localizedMetadata({ params });

export default function AcademyDefaultPage() {
  return <DefaultMarketingLayout><Academy params={params} /></DefaultMarketingLayout>;
}
