import { CreatorMarketingRoute, creatorMetadata, type CreatorRouteProps } from '@/components/tools/creator-marketing/CreatorMarketingRoute';
export const generateMetadata = (props: CreatorRouteProps) => creatorMetadata('video-focus-fix', props);
export default async function Page(props: CreatorRouteProps) { return CreatorMarketingRoute({ ...props, id: 'video-focus-fix' }); }
