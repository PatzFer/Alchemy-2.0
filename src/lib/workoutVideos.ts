import type { SavedWorkoutVideo } from '../types';

/** Alleen echte webadressen (http/https). Een link zonder https:// krijgt het erbij. */
export function cleanVideoUrl(raw: string): string | null {
  const text = raw.trim();
  if (!text) return null;
  const withScheme = /^https?:\/\//i.test(text) ? text : `https://${text}`;
  try {
    const u = new URL(withScheme);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
    if (!u.hostname.includes('.')) return null;
    return u.toString();
  } catch {
    return null;
  }
}

export const isYouTube = (url: string) => /(^|\.)youtube\.com$|(^|\.)youtu\.be$/i.test((() => { try { return new URL(url).hostname; } catch { return ''; } })());

/** Haalt de titel van een YouTube-video op (zonder sleutel). Lukt het niet, dan typ je ze zelf. */
export async function fetchVideoTitle(url: string): Promise<string | null> {
  if (!isYouTube(url)) return null;
  try {
    const res = await fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(url)}`);
    if (!res.ok) return null;
    const data = await res.json();
    return typeof data?.title === 'string' ? data.title.slice(0, 120) : null;
  } catch {
    return null;
  }
}

export function addVideo(list: SavedWorkoutVideo[] = [], v: Omit<SavedWorkoutVideo, 'id' | 'createdAt'>, now = new Date()): SavedWorkoutVideo[] {
  if (list.some((x) => x.url === v.url)) return list;
  return [{ ...v, title: v.title.trim().slice(0, 120) || 'Workout-video', minutes: Math.max(1, Math.min(180, Math.round(v.minutes))), id: `vid-${now.getTime()}`, createdAt: now.toISOString() }, ...list];
}

/** Eigen materiaal → welke soort oefeningen de app al kent. Onbekend = enkel Jarvis. */
export function equipmentCategory(name: string): 'Pilates ring' | 'Resistance bands' | 'Dumbbells (1-3 kg)' | 'Bodyweight / Mat' | null {
  const n = name.toLowerCase();
  if (/halter|dumbbell|gewicht|kettlebell/.test(n)) return 'Dumbbells (1-3 kg)';
  if (/band|elastiek/.test(n)) return 'Resistance bands';
  if (/\bring\b|pilatesring/.test(n)) return 'Pilates ring';
  if (/mat/.test(n)) return 'Bodyweight / Mat';
  return null;
}
