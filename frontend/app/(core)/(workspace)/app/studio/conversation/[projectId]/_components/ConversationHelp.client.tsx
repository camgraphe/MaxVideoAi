'use client';

import {useEffect,useRef,type RefObject} from 'react';
import {X,Plus,MessageCircle,SlidersHorizontal,Wallet} from 'lucide-react';
import type {ConversationLocale} from '@/lib/studio/conversation-quote-presentation';
import styles from '../image-conversation.module.css';

export function ConversationHelp({locale,editingEnabled,trial=false,offline=false,onClose,trigger}: {trial?:boolean;offline?:boolean;locale: ConversationLocale;editingEnabled: boolean;onClose: () => void;trigger: RefObject<HTMLButtonElement>}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const t = (en: string,fr: string) => locale === 'fr' ? fr : en;
  useEffect(() => {
    const element = dialog.current;
    const returnTarget = trigger.current;
    element?.showModal();
    return () => {element?.close();returnTarget?.focus();};
  },[trigger]);
  return <dialog ref={dialog} className={styles.help} aria-labelledby="studio-help-title" onCancel={event => {event.preventDefault();onClose();}} onClick={event => {if (event.target === event.currentTarget) {const box=event.currentTarget.getBoundingClientRect();if(event.clientX<box.left||event.clientX>box.right||event.clientY<box.top||event.clientY>box.bottom)onClose();}}}>
    <div className={styles.helpHeading}><div><span className={styles.eyebrow}>STUDIO</span><h2 id="studio-help-title">{t('Make it yours.','À vous de créer.')}</h2></div><button autoFocus onClick={onClose} aria-label={t('Close help','Fermer l’aide')}><X size={18}/></button></div>
    {trial ? <>
      <p className={styles.helpIntro}>{offline
        ? t('This local trial uses sample media and scripted replies. No credits are spent.','Cet essai local utilise des médias de démonstration et des réponses simulées. Aucun crédit ne sera débité.')
        : t('Start with a question or describe what you want to make.', 'Pose une question ou décris ce que tu aimerais créer.')}</p>
      <dl>
        <div><MessageCircle size={19}/><dt>{t('Try a storyboard','Essaie un storyboard')}</dt>
          <dd>{t('Ask Milo to write a storyboard. You can revise the text or ask for an estimate for the images.', 'Écris « Fais un storyboard ». Tu peux reprendre le texte ou demander un devis pour les images.')}</dd></div>
        <div><Plus size={19}/><dt>{t('Give Milo a reference','Donne une référence à Milo')}</dt>
          <dd>{t('Attach a reference with +. To place it in the edit, ask Milo or choose Add to edit beside the file.', 'Utilise + pour joindre un média de la bibliothèque à ton message. Il sert de référence. Pour le placer dans le montage, demande-le à Milo ou clique sur « Ajouter au montage » près du fichier.')}</dd></div>
        {editingEnabled && <div><Plus size={19}/><dt>{t('Show a frame to Milo','Montre un plan à Milo')}</dt>
          <dd>{t('Pause playback and select Attach frame. Only the still is added to your draft. Milo gets it when you send the message.',
            'Mets la vidéo en pause puis clique sur « Joindre l’image ». Vérifie la capture dans ton brouillon. Milo la recevra à l’envoi du message.')}</dd></div>}
        {editingEnabled && <div><SlidersHorizontal size={19}/><dt>{t('Edit in the chat','Monte en discutant avec Milo')}</dt>
          <dd>{t('Open Review the edit in Milo’s reply or choose Tools → Show edit. Click a paused picture or a sound, then say what to change. Hide keeps your draft.', 'Clique sur « Voir le montage » dans la réponse de Milo ou sur « Montage du projet » dans Outils. Choisis l’image en pause ou un son, puis dis ce que tu veux changer. « Réduire » garde ton brouillon.')}</dd></div>}
      </dl>
      <p className={styles.helpFooter}>{offline
        ? t('Use the sample library. Local imports, web calls, generation and export are offline.', 'Utilise les fichiers de démonstration. Les imports personnels, la recherche Web, la génération et l’export sont désactivés pour cet essai.')
        : t('Milo uses assistance credits. You review the price before any generation.', 'Milo utilise des crédits d’assistance. Tu valides le prix avant chaque génération.')}</p>
    </> : <>
    <p className={styles.helpIntro}>{t('Start small or think big. You decide how far to take it.','Une simple idée ou un grand projet. Vous décidez jusqu’où aller.')}</p>
    <dl>
      <div><MessageCircle size={19}/><dt>{t('Ask in your own words','Parlez naturellement')}</dt><dd>{t('Develop an idea, improve a prompt, create media or ask for an edit. Studio can recommend a model and explain its choice.','Développez une idée, affinez un prompt, créez un média ou demandez une retouche. Studio peut conseiller un modèle et expliquer son choix.')}</dd></div>
      <div><Plus size={19}/><dt>{t('Bring your references','Apportez vos références')}</dt><dd>{t('Drop a file into the chat, or use + for your library. Your references stay around the conversation. Select one to reveal its actions. Drag one into your message, or choose Mention in message, to refer to that exact image, video or audio. Collapse them into a small stack anytime.','Déposez un fichier dans le chat ou utilisez + pour la bibliothèque. Vos références restent autour de la conversation. Sélectionnez-en une pour afficher ses actions. Glissez-en un dans le message ou choisissez Citer dans le message pour désigner exactement cette image, vidéo ou ce son. Réduisez-les en une petite pile à tout moment.')}</dd></div>
      <div><Wallet size={19}/><dt>{t('Review before you create','Vérifiez avant de créer')}</dt><dd>{t('A quote shows the model, settings and current price. You confirm before a generation starts. Ask for a different approach or a lower-cost option whenever you need.','Un devis indique le modèle, les réglages et le prix actuel. Vous confirmez avant de générer. Demandez une autre approche ou une option moins coûteuse à tout moment.')}</dd></div>
      {editingEnabled && <div><SlidersHorizontal size={19}/><dt>{t('Keep a hand on the edit','Gardez la main sur le montage')}</dt><dd>{t('Open Timeline to arrange clips, adjust duration and sound, or preview your sequence. You can also describe the change in the conversation. Collapse it whenever you want more room.','Ouvrez Timeline pour déplacer les clips, régler leur durée et le son ou lire le montage. Vous pouvez aussi décrire la modification dans la conversation. Repliez-la pour retrouver de l’espace.')}</dd></div>}
    </dl>
    <p className={styles.helpFooter}>{t('A prompt, an image or a finished sequence — the right result is the one you asked for.','Un prompt, une image ou un montage terminé : le bon résultat est celui que vous demandez.')}</p>
    </>}
  </dialog>;
}
