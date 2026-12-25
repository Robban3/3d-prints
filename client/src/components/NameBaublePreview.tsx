import { useEffect, useId, useRef } from 'react';
import { normalizeOrnamentName } from '../lib/ornamentName';

/** Illustrative live sketch of the ribbed bauble, not a production rendering. */
export function NameBaublePreview({ name, withYear }: { name: string; withYear: boolean }) {
  const text = normalizeOrnamentName(name) || 'Ditt namn';
  const id = useId();
  const nameRef = useRef<SVGTextElement>(null);
  useEffect(() => {
    let active = true;
    const fit = () => {
      const element = nameRef.current;
      if (!active || !element || typeof element.getComputedTextLength !== 'function') return;
      element.setAttribute('font-size', '95');
      const width = element.getComputedTextLength();
      if (width > 0) element.setAttribute('font-size', String(Math.min(95, 270 * 95 / width)));
    };
    fit();
    void document.fonts?.load('italic 700 95px "Ornament Script"', text).then(fit).catch(() => undefined);
    return () => { active = false; };
  }, [text]);
  const ribs = Array.from({ length: 10 }, (_, index) => {
    const x = 35 + index * 36;
    return `M 200 88 C ${x - 110} 145, ${x + 110} 280, 200 397`;
  });
  return (
    <figure className="name-ornament-preview">
      <div className="name-ornament-preview__heading"><span className="badge">Din personliga julkula</span></div>
      <svg viewBox="0 0 400 430" role="img" aria-labelledby={id}>
        <title id={id}>{`Förhandsvisning av julkula med namnet ${text}${withYear ? ' och årtal 2026' : ''}`}</title>
        <defs>
          <clipPath id={`${id}-ball`}><circle cx="200" cy="243" r="151" /></clipPath>
          <linearGradient id={`${id}-ivory`} x1="0" x2="1" y1="0" y2="1">
            <stop stopColor="#fffae9" /><stop offset=".65" stopColor="#e9ddc7" /><stop offset="1" stopColor="#b6a48b" />
          </linearGradient>
          <filter id={`${id}-shadow`} x="-20%" y="-30%" width="140%" height="160%">
            <feDropShadow dx="0" dy="2" stdDeviation="1.5" floodColor="#4e3929" floodOpacity=".65" />
          </filter>
        </defs>
        <circle cx="200" cy="47" r="16" stroke={`url(#${id}-ivory)`} strokeWidth="9" fill="none" />
        <rect x="179" y="65" width="42" height="31" rx="8" fill={`url(#${id}-ivory)`} />
        <circle cx="200" cy="243" r="151" fill="#534d42" opacity=".8" />
        <g clipPath={`url(#${id}-ball)`} fill="none" strokeLinecap="round">
          <g stroke="#b09f85" strokeWidth="8" opacity=".75" transform="translate(400 0) scale(-1 1)">
            {ribs.map((d, index) => <path key={index} d={d} />)}
          </g>
          <g stroke={`url(#${id}-ivory)`} strokeWidth="11">
            {ribs.map((d, index) => <path key={index} d={d} />)}
          </g>
          <circle cx="200" cy="243" r="150" stroke={`url(#${id}-ivory)`} strokeWidth="9" />
        </g>
        <g filter={`url(#${id}-shadow)`} fill="#fff3db" stroke="#b7a48a" strokeWidth=".7" paintOrder="stroke fill">
          <text ref={nameRef} x="200" y={withYear ? 245 : 267} textAnchor="middle" fontSize="95" className="name-ornament-preview__name">{text}</text>
          {withYear && <text x="200" y="298" textAnchor="middle" fontSize="34" className="name-ornament-preview__name">2026</text>}
        </g>
      </svg>
      <figcaption>Illustrativ förhandsvisning. Textens placering och fästen anpassas inför print.</figcaption>
    </figure>
  );
}
