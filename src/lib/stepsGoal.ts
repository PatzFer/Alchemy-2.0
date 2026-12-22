/** Dagdoel stappen en een vriendelijke, eerlijke zin erbij. Geen schuldgevoel. */
export const DAILY_STEPS_GOAL = 4000;

export function stepsLine(steps: number, goal = DAILY_STEPS_GOAL, hour = new Date().getHours()): string {
  const left = Math.max(0, goal - steps);
  const pct = goal > 0 ? steps / goal : 0;
  if (steps >= goal * 1.5) return 'Wauw, ruim over je doel. Je benen hebben het verdiend 👟';
  if (steps >= goal) return 'Doel gehaald! Alles erbij is bonus 🎉';
  if (pct >= 0.75) return `Bijna! Nog ${fmt(left)} stappen, een rondje rond de blok.`;
  if (pct >= 0.5) return `Al over de helft. Nog ${fmt(left)} te gaan.`;
  if (steps >= 1000) return hour >= 18 ? `Nog ${fmt(left)} stappen. Een avondwandelingetje van 20 min doet al veel.` : `Goed bezig. Nog ${fmt(left)} te gaan, op je gemak.`;
  return hour < 12 ? 'De dag is nog jong. Elke stap telt.' : 'Een korte wandeling is genoeg om te starten.';
}

const fmt = (n: number) => Math.round(n).toLocaleString('nl-BE');
