import Lesson, { generateMetadata as localizedMetadata, generateStaticParams } from '@/app/(localized)/[locale]/(marketing)/academy/[slug]/page';
import DefaultMarketingLayout from '@/app/default-marketing-layout';
import { DEFAULT_LOCALE } from '@/app/default-locale-wrapper';

export { generateStaticParams };
export const dynamicParams = false;
export const revalidate = 3600;
type Props = { params: Promise<{ slug: string }> };
const english = async (params: Props['params']) => ({ locale: DEFAULT_LOCALE, ...(await params) });

export const generateMetadata = ({ params }: Props) => localizedMetadata({ params: english(params) });

export default function LessonDefaultPage({ params }: Props) {
  return <DefaultMarketingLayout><Lesson params={english(params)} /></DefaultMarketingLayout>;
}
