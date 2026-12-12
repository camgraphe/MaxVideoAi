import { text, type LocalizedText } from '../[usecase]/_lib/best-for-editorial-copy';

export const chapters: Record<string, { cover: string; label: LocalizedText }> = {
  'image-to-video': {
    cover: '/hero/best-for-image-to-video.webp',
    label: text('Animate an image', 'Animer une image', 'Anima una imagen'),
  },
  'cinematic-realism': {
    cover: '/hero/best-for-cinematic-realism.webp',
    label: text('Cinematic realism', 'Créer un rendu cinéma', 'Logra un estilo de cine'),
  },
  'character-reference': {
    cover: '/assets/model-examples/kling-v4/00a65f0d00c44b9ce6a016a17135cf2f992183be9f435cee97f194eb123885ef.webp',
    label: text('Keep a character consistent', 'Garder le même personnage', 'Mantén el mismo personaje'),
  },
  'reference-to-video': {
    cover: '/assets/model-examples/magi-2/vesper-market-v2.webp',
    label: text('Use several references', 'Combiner des références', 'Combina referencias'),
  },
  'multi-shot-video': {
    cover: '/hero/showcase-happywan-one-hand-free-34s.webp',
    label: text('Direct multiple shots', 'Enchaîner plusieurs plans', 'Dirige varias tomas'),
  },
  '4k-video': {
    cover: '/assets/model-examples/happywan/88815b15d431c3526aeb663485075f1169135a2cbc09d7600c702b9352c5cd13.webp',
    label: text('Deliver in 4K', 'Finaliser en 4K', 'Entrega en 4K'),
  },
  'ads': {
    cover: '/hero/showcase-wan-3-city-22s.webp',
    label: text('Create a video ad', 'Créer une publicité', 'Crea un anuncio'),
  },
  'ugc-ads': {
    cover: '/assets/model-examples/kling-v4/da0cd70ef82c92020d351532df4722204754360c09d8c4e94bac0dc1912608db.webp',
    label: text('Shoot a UGC ad', 'Créer une publicité UGC', 'Crea un anuncio UGC'),
  },
  'product-videos': {
    cover: '/hero/best-for-product-ads.webp',
    label: text('Show a product', 'Filmer un produit', 'Muestra un producto'),
  },
  'lipsync-dialogue': {
    cover: '/assets/model-examples/kling-v4/e921b25742c985d2f958e16083807f1d919673b940f7f2a259a50bf4727415b8.webp',
    label: text('Dialogue and lip sync', 'Synchroniser les dialogues', 'Sincroniza los diálogos'),
  },
  'fast-drafts': {
    cover: '/hero/best-for-fast-drafts-city.webp',
    label: text('Test a draft', 'Tester un premier plan', 'Prueba un borrador'),
  },
  'stylized-anime': {
    cover: '/hero/showcase-seedance-2-5-cat-15s.webp',
    label: text('Anime and illustration', 'Animer un dessin', 'Anima una ilustración'),
  },
};
