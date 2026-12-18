"use client";

import { useCallback, useEffect, useId, useLayoutEffect, useRef, type Ref, type ReactNode } from "react";
import { DictationButton } from '@/components/composer/DictationButton.client';
import { ArrowUp, Plus } from "lucide-react";
import styles from "../image-conversation.module.css";
import type {ConversationLocale} from '@/lib/studio/conversation-quote-presentation';

export function ImageConversationComposer({
  text,
  onTextChange,
  onSend,
  blocked,
  sendBlocked=false,
  onOpenLibrary,
  libraryTrigger,
  locale = 'en',
  readOnly = false,
  libraryLabel,
  compact = false,
  shortcuts,
  selected,
  pauseForVoice,
}: {
  text: string;
  onTextChange: (text: string) => void;
  onSend: () => void;
  blocked: boolean;
  sendBlocked?:boolean;
  onOpenLibrary: (trigger: HTMLButtonElement) => void;
  libraryTrigger: Ref<HTMLButtonElement>;
  locale?: ConversationLocale | 'es';
  readOnly?: boolean;
  libraryLabel?: string;
  compact?: boolean;
  shortcuts?: ReactNode;
  selected?: 'audio'|'visual'|'edit';
  pauseForVoice?:()=>void;
}) {
  const t = (en: string, fr: string, es=en) => locale === 'fr' ? fr : locale === 'es' ? es : en;
  const textarea = useRef<HTMLTextAreaElement>(null);
  const lengthNoticeId = useId();
  const tooLong = text.length > 4000;
  const canSend = !blocked && !sendBlocked && Boolean(text.trim()) && !tooLong;
  const compactEdit = compact && !!selected;
  const resizeTextarea = useCallback(() => {
    const element = textarea.current;
    if (!element) return;
    const viewportHeight = compact ? window.visualViewport?.height ?? window.innerHeight : window.innerHeight;
    const maxHeight = Math.max(45, Math.min(160, viewportHeight * 0.22));
    element.style.height = "45px";
    element.style.height = `${Math.max(45, Math.min(element.scrollHeight, maxHeight))}px`;
    // Narrow keyboards can move the final line out of sight when the
    // controls dock next to the draft. Preserve a caret in the middle.
    if (compactEdit && document.activeElement===element && element.selectionStart===element.value.length) {
      element.scrollTop=element.scrollHeight;
    }
  }, [compact,compactEdit]);

  useLayoutEffect(resizeTextarea, [resizeTextarea, text]);
  useEffect(() => {
    // The mobile shell updates its CSS height on the same visualViewport event.
    // Read the new available width after that layout has settled.
    let pending:number|undefined;
    const cancelResize=()=>{
      if(pending!==undefined)window.cancelAnimationFrame(pending);
      pending=undefined;
    };
    const resize=compactEdit && typeof window.requestAnimationFrame==='function' ? () => {
      cancelResize();
      pending=window.requestAnimationFrame(()=>{pending=undefined;resizeTextarea();});
    } : resizeTextarea;
    window.addEventListener("resize", resize);
    if (compact) window.visualViewport?.addEventListener("resize", resize);
    return () => {
      cancelResize();
      window.removeEventListener("resize", resize);
      if (compact) window.visualViewport?.removeEventListener("resize", resize);
    };
  }, [compact, compactEdit, resizeTextarea]);

  const mic=<DictationButton getTextField={() => textarea.current} locale={locale} value={text} onChange={onTextChange} maxLength={4000} disabled={readOnly || blocked} />;
  return (
    <><form
      className={styles.composer}
      data-shortcuts={shortcuts ? true : undefined}
      onSubmit={(event) => {
        event.preventDefault();
        if (canSend) onSend();
      }}
    >
      <button
        type="button"
        disabled={blocked}
        ref={libraryTrigger} data-milo-library=""
        aria-label={libraryLabel??t('Open library', 'Ouvrir la bibliothèque', 'Abrir la biblioteca')}
        onClick={event => onOpenLibrary(event.currentTarget)}
      >
        <Plus size={21} />
      </button>
      <textarea
        ref={textarea}
        rows={1}
        aria-label={t('Message Milo', 'Message à Milo', 'Mensaje a Milo')}
        value={text}
        readOnly={readOnly}
        onChange={(event) => onTextChange(event.target.value)}
        placeholder={selected==='visual'?t('What would you like to change in this shot?', 'Que veux-tu changer sur ce plan ?', '¿Qué quieres cambiar de este plano?') :
          selected==='audio'?t('What would you like to change in this sound?', 'Que veux-tu changer sur ce son ?', '¿Qué quieres cambiar de este sonido?') :
          selected?t('Tell Milo what to change…','Écris ou dicte ta demande à Milo…','Escribe o dicta tu petición a Milo…') :
          shortcuts ? t('Ask Milo anything…','Demande ce que tu veux à Milo…','Pregúntale lo que quieras a Milo…') : compact ? t('Message Milo…', 'Écrivez à Milo…', 'Escribe a Milo…') : t('Tell Milo what you have in mind…', 'Dites à Milo ce que vous avez en tête…', 'Cuéntale a Milo lo que tienes en mente…')}
        maxLength={4000}
        aria-invalid={tooLong || undefined}
        aria-describedby={tooLong ? lengthNoticeId : undefined}
        enterKeyHint="send"
        onKeyDown={(event) => {
          if (
            event.key === "Enter" &&
            !event.shiftKey &&
            !event.nativeEvent.isComposing &&
            event.nativeEvent.keyCode !== 229
          ) {
            event.preventDefault();
            if (canSend) onSend();
          }
        }}
      />
      {shortcuts}
      {pauseForVoice?<span className={styles.voice} onClickCapture={pauseForVoice}>{mic}</span>:mic}
      <button
        className={styles.send}
        type="submit"
        disabled={!canSend}
        aria-label={t('Send to Milo', 'Envoyer à Milo', 'Enviar a Milo')}
      >
        <ArrowUp size={20} />
      </button>
    </form>
    {tooLong && <p id={lengthNoticeId} className={styles.footnote} role="status">{t(
      'The full request is preserved. Shorten it to 4,000 characters before sending.',
      'La demande complète est conservée. Raccourcissez-la à 4 000 caractères avant de l’envoyer.',
      'Se conserva la solicitud completa. Redúcela a 4.000 caracteres antes de enviarla.',
    )}</p>}</>
  );
}
