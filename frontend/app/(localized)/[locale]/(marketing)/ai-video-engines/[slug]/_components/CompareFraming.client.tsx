'use client';

import Image from 'next/image';
import { RectangleHorizontal, Square, RectangleVertical } from 'lucide-react';
import { useState } from 'react';
import type { AppLocale } from '@/i18n/locales';

const formats = [
  { label: '16:9', width: 100, Icon: RectangleHorizontal },
  { label: '1:1', width: 100 * 9 / 16, Icon: Square },
  { label: '9:16', width: 100 * (9 / 16) ** 2, Icon: RectangleVertical },
];

export function CompareFraming({ locale }: { locale: AppLocale }) {
  const [selected, setSelected] = useState(formats[0]);
  const label = { en: 'Framing preview', fr: 'Aperçu du cadrage', es: 'Vista previa del encuadre' }[locale];
  return <figure className="compare-framing">
    <div className="compare-landscape">
      <Image src="/assets/compare/framing-coast.webp" fill loading="lazy" sizes="(max-width: 950px) 92vw, 54vw"
        alt={{
          fr: 'Une femme en combinaison rouge sur une falaise face à la mer',
          es: 'Una mujer vestida de rojo en un acantilado frente al mar',
          en: 'A woman in a red jumpsuit on a cliff overlooking the sea',
        }[locale]} />
      <div className="compare-crop" style={{ width: `${selected.width}%` }} aria-hidden />
    </div>
    <figcaption>
      <span>{label}</span>
      <div role="group" aria-label={label}>
        {formats.map(format => <button key={format.label} type="button" aria-pressed={selected === format}
          onClick={() => setSelected(format)}>
          <format.Icon size={16} aria-hidden />{format.label}
        </button>)}
      </div>
    </figcaption>
  </figure>;
}
