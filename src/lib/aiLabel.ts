/** Wie heeft er gesproken? Een kort, gewoon label onder elk Jarvis-antwoord. */
export function aiSpeakerLabel(provider?: string, model?: string, reserve?: boolean): string | undefined {
  const p = (provider || '').toLowerCase();
  const m = (model || '').toLowerCase();
  if (p === 'gemini' || p === 'gemini-server' || m.startsWith('gemini')) return 'Gemini';
  if (p === 'claude' || p === 'anthropic-server' || m.startsWith('claude')) {
    const name = m.includes('haiku') ? 'Claude Haiku' : 'Claude';
    return reserve ? `${name} (reserve)` : name;
  }
  if (p === 'openai' || p === 'openai-server') return 'ChatGPT';
  if (p === 'local') return 'Lokale regels (geen AI)';
  return undefined;
}
