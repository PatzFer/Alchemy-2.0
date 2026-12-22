import React from 'react';
import type { TarotCard } from '../../lib/tarot';

/** Een klein, eigen getekend tarotkaartje: kleurverloop, gouden rand, nummer, symbool en naam. */
export const TarotCardFace: React.FC<{ card: TarotCard; size?: 'sm' | 'md' }> = ({ card, size = 'md' }) => {
  const dims = size === 'sm' ? 'h-24 w-16' : 'h-36 w-24';
  return (
    <div
      className={`tarot-face relative ${dims} shrink-0 overflow-hidden rounded-xl p-[3px] shadow-lg`}
      style={{ background: 'linear-gradient(145deg, #E9D7A6, #9C7B45 55%, #E9D7A6)' }}
      aria-label={`Tarotkaart: ${card.name}`}
      role="img"
    >
      <div className="relative flex h-full w-full flex-col items-center justify-between rounded-[9px] px-1 py-1.5 text-center"
        style={{ background: `linear-gradient(170deg, ${card.colors[0]} 0%, ${card.colors[1]} 100%)` }}>
        <div className="pointer-events-none absolute inset-[3px] rounded-[7px] border border-[#F4E6C0]/60" />
        <span className={`relative font-serif ${size === 'sm' ? 'text-[9px]' : 'text-[11px]'} tracking-widest text-[#FFF6DF]`} style={{ textShadow: '0 1px 2px rgba(0,0,0,.35)' }}>{card.roman}</span>
        <span className={`relative ${size === 'sm' ? 'text-2xl' : 'text-4xl'} leading-none text-[#FFF6DF]`} style={{ textShadow: '0 2px 6px rgba(0,0,0,.35)' }}>{card.symbol}</span>
        <span className={`relative w-full rounded-sm bg-black/20 px-0.5 font-serif ${size === 'sm' ? 'text-[8px]' : 'text-[10px]'} leading-tight text-[#FFF6DF]`}>{card.name}</span>
      </div>
    </div>
  );
};
