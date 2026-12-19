'use client';

import { useState } from 'react';
import { RotateCcw } from 'lucide-react';
import type { AppLocale } from '@/i18n/locales';
import { planShots } from '@/lib/academy/shot-count';

const copy = {
  en: {
    title: 'How many more shots do you need?', reset: 'Reset',
    fields: ['Final length', 'Already edited', 'Usable per shot'],
    remaining: 'left to cover', one: 'more shot', many: 'more shots',
    done: 'You have enough footage for this length.',
    note: 'Count only the seconds you keep after the edit. One shot may take several tries.',
    error: 'Enter seconds to one decimal place. Only the time already edited can be zero.',
  },
  fr: {
    title: 'Combien de plans restent à faire ?', reset: 'Réinitialiser',
    fields: ['Durée visée', 'Déjà monté', 'Durée utile par plan'],
    remaining: 'à couvrir', one: 'plan à prévoir', many: 'plans à prévoir',
    done: 'Vous avez déjà assez d’images pour cette durée.',
    note: 'Comptez les secondes que vous gardez au montage. Un plan peut demander plusieurs essais.',
    error: 'Indiquez les secondes avec une décimale au maximum. Seule la durée déjà montée peut être nulle.',
  },
  es: {
    title: '¿Cuántos planos te faltan?', reset: 'Restablecer',
    fields: ['Duración final', 'Ya montado', 'Tiempo útil por plano'],
    remaining: 'por cubrir', one: 'plano más', many: 'planos más',
    done: 'Ya tienes material suficiente para esa duración.',
    note: 'Cuenta solo los segundos que quedan en el montaje. Un plano puede requerir varios intentos.',
    error: 'Escribe los segundos con un decimal como máximo. Solo la duración ya montada puede ser cero.',
  },
};

const initial = ['180', '60', '6'];

export function ShotPlanner({ locale }: { locale: AppLocale }) {
  const ui = copy[locale];
  const [values, setValues] = useState(initial);
  const result = planShots(values[0], values[1], values[2]);
  const format = new Intl.NumberFormat(locale);
  const fields = ui.fields.map((_, i) => 'shot-seconds-' + i);
  return (
    <section className="academy-planner" aria-labelledby="shot-count" id="planner">
      <h4 id="shot-count">{ui.title}</h4>
      <div>
        {ui.fields.map((label, i) => (
          <label key={label}>
            {label}
            <span>
              <input id={fields[i]} inputMode="decimal" type="text" autoComplete="off" maxLength={10}
                value={values[i]} onChange={event => {
                  const value = event.currentTarget.value;
                  setValues(old => old.map((v, k) => k === i ? value : v));
                }} /> s
            </span>
          </label>
        ))}
      </div>
      {result ? <progress aria-hidden max="1" value={result.fraction} /> : null}
      <output htmlFor={fields.join(' ')} aria-live="polite" aria-atomic="true">
        {!result ? ui.error : !result.count ? ui.done : <>
          <strong>{format.format(result.count)} {result.count === 1 ? ui.one : ui.many}</strong>
          {' · '}{format.format(result.seconds)} s {ui.remaining}
        </>}
      </output>
      <p>{ui.note}</p>
      <button type="button" onClick={() => setValues(initial)}><RotateCcw size={14} aria-hidden />{ui.reset}</button>
    </section>
  );
}
