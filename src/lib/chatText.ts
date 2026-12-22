/**
 * Zet de kleine opmaak uit AI-antwoorden om in stukjes tekst: **vet** en *schuin*.
 * Geen HTML: React toont alles als gewone tekst, dus niets uit een antwoord wordt uitgevoerd.
 */
export interface ChatSegment {
  text: string;
  bold?: boolean;
  italic?: boolean;
}

export function parseChatText(input: string): ChatSegment[] {
  // Citaatpijltjes ("> ") aan het begin van een regel zijn opmaak, geen tekst.
  const text = String(input ?? '').replace(/^[ \t]*>[ \t]?/gm, '');
  const out: ChatSegment[] = [];
  const re = /\*\*([^*\n][^*\n]*?)\*\*|(?<![*\w])\*([^*\s][^*\n]*?)\*(?![*\w])/g;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push({ text: text.slice(last, m.index) });
    if (m[1] !== undefined) out.push({ text: m[1], bold: true });
    else out.push({ text: m[2], italic: true });
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push({ text: text.slice(last) });
  return out.filter((s) => s.text.length > 0);
}
