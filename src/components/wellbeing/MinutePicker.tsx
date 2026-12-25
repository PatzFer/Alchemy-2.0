import React from 'react';

export const MINUTE_PRESETS = [2, 3, 5, 8, 10, 15, 20, 30, 45, 60, 90];

/** Minuten kiezen: vaste knoppen, of zelf een getal typen (1 tot 180). */
export const MinutePicker: React.FC<{ value: number; onChange: (m: number) => void; chipClass: (on: boolean) => string; id?: string }> = ({ value, onChange, chipClass, id }) => {
  const custom = !MINUTE_PRESETS.includes(value);
  return (
    <>
      {MINUTE_PRESETS.map((m) => (
        <button key={m} type="button" onClick={() => onChange(m)} className={chipClass(value === m)}>{m}</button>
      ))}
      <input
        id={id}
        type="number"
        inputMode="numeric"
        min={1}
        max={180}
        placeholder="zelf"
        aria-label="Zelf minuten ingeven"
        value={custom ? value : ''}
        onChange={(e) => {
          const n = Math.round(Number(e.target.value));
          if (Number.isFinite(n) && n >= 1) onChange(Math.min(180, n));
        }}
        className={`w-16 ${chipClass(custom)} text-center`}
      />
    </>
  );
};
