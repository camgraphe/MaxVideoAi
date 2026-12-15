import { getHomepageSlots, type HomepageSlotWithVideo } from '@/server/homepage';
import { HomepageVideoManager } from '@/components/admin/HomepageVideoManager';

function project(slot: HomepageSlotWithVideo) {
  const { sectionId, key, title, subtitle, videoId, video, type } = slot;
  return { sectionId, key, title, subtitle: subtitle ?? '', videoId, type, video: video ? {
    id:video.id, engineLabel:video.engineLabel, thumbUrl:video.thumbUrl ?? null, videoUrl:video.videoUrl ?? null,
  } : null };
}

export async function ArchivedSlots() {
  const { hero, gallery } = await getHomepageSlots();
  return <section>
    <p className="ar-alert">Ces réglages historiques ne remplacent ni le film Cinéma ni les vidéos de la sélection classique. La galerie historique est en lecture seule.</p>
    <HomepageVideoManager initialHero={hero.map(project)} gallery={gallery.map(project)}/>
  </section>;
}
