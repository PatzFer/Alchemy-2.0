import { AssistantMessage, AssistantAction } from '../types';
import { aiSpeakerLabel } from './aiLabel';

const ALLOWED_ACTION_TYPES = new Set<AssistantAction['type']>([
  'SUGGEST_TASK',
  'RESCHEDULE_TASK',
  'ADD_MEMORY',
  'CREATE_PROJECT',
  'CREATE_CONTENT',
  'MOVE_IDEA_TO_PRIVE',
  'ADD_CALENDAR_EVENT',
  'DELETE_CALENDAR_EVENT',
  'ADD_GOAL_STEPS',
  'SAVE_RECIPE',
  'SAVE_NOTE',
]);

function assistantWorld(world: string): AssistantMessage['world'] {
  return world === 'mariluna' ? 'mariluna' : world === 'all' ? 'all' : 'personal';
}

function createAssistantMessage(
  content: string,
  world: string,
  suggestedAction?: AssistantAction,
): AssistantMessage {
  return {
    id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    role: 'assistant',
    content,
    timestamp: new Date().toISOString(),
    world: assistantWorld(world),
    ...(suggestedAction ? { suggestedAction } : {}),
  };
}

export async function sendChatMessage(
  messages: { role: string; content: string }[],
  context: Record<string, any>,
  world: string
): Promise<AssistantMessage> {
  const lastMsg = messages.length > 0 ? messages[messages.length - 1].content : '';

  try {
    // De server geeft Gemini max ~30 s en de reserve (Claude Haiku) max 15 s; de browser wacht net iets langer.
    const res = await fetch('/api/ai/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages, context, world }),
      signal: AbortSignal.timeout(50_000),
    });

    if (!res.ok) {
      const errPayload = await res.json().catch(() => null);
      if (res.status === 401 || errPayload?.authenticationRequired === true) {
        return createAssistantMessage(
          'Je Alchemy-sessie is vergrendeld of verlopen. Ontgrendel de app opnieuw en verstuur je bericht daarna nogmaals. Je bericht is niet verwerkt en er zijn geen gegevens gewijzigd.',
          world,
        );
      }
      const serverMessage = errPayload && typeof errPayload.error === 'string' ? errPayload.error.trim() : '';
      if (serverMessage.length > 20 && /\s/.test(serverMessage)) {
        return createAssistantMessage(serverMessage, world);
      }
      throw new Error(`Jarvis endpoint returned HTTP ${res.status}`);
    }

    const data = await res.json();
    if (!data || typeof data.content !== 'string' || !data.content.trim()) {
      throw new Error('Jarvis returned an empty or invalid response.');
    }

    let content = data.content;
    let suggestedAction: AssistantAction | undefined;
    const actionBlockStart = content.indexOf('```action');
    if (actionBlockStart >= 0) {
      const actionBlock = content.slice(actionBlockStart);
      const actionMatch = actionBlock.match(/^```action\s*([\s\S]*?)\s*```/);
      if (actionMatch) {
        try {
          const actionData = JSON.parse(actionMatch[1]);
          const validType = ALLOWED_ACTION_TYPES.has(actionData?.type);
          const validPayload = actionData?.data !== null &&
            typeof actionData?.data === 'object' &&
            !Array.isArray(actionData.data);
          if (validType && validPayload) {
            suggestedAction = {
              type: actionData.type,
              label: typeof actionData.label === 'string' && actionData.label.trim()
                ? actionData.label.slice(0, 100)
                : 'Aanbeveling bekijken',
              payload: actionData.data,
            };
          } else {
            console.warn('Jarvis action block rejected: unsupported type or invalid payload.');
          }
        } catch (err) {
          console.warn('Jarvis action block could not be parsed:', err);
        }
      } else {
        console.warn('Jarvis returned an incomplete action block; it was discarded.');
      }
      // Remove the entire action tail, even if its closing fence is missing.
      content = content.slice(0, actionBlockStart).trim();
    }

    const message = createAssistantMessage(content || 'Ik heb je bericht ontvangen, maar geen tekstueel antwoord gekregen.', world, suggestedAction);
    const spokenBy = aiSpeakerLabel(data.provider, data.model, data.reserve === true);
    return spokenBy ? { ...message, spokenBy } : message;
  } catch (error) {
    console.warn('Jarvis is temporarily unavailable:', error);
    const isDutch = /\b(wat|is|er|op|mijn|planning|vrijdag|hoe|waar|moet|ik|me|richten|sparren|bespreek|idee|taken|project|welke|kun je|wil je)\b/i.test(lastMsg);
    const fallbackText = isDutch
      ? 'Jarvis is momenteel niet bereikbaar. Je bericht blijft in dit gesprek staan, maar ik heb je agenda of gegevens niet kunnen raadplegen en er is niets gewijzigd. Controleer je verbinding of probeer het straks opnieuw.'
      : 'Jarvis is temporarily unavailable. Your message remains in this conversation, but I could not access your schedule or data and nothing has been changed. Check your connection or try again shortly.';
    return createAssistantMessage(fallbackText, world);
  }
}

export async function requestGoalBreakdown(
  goalTitle: string,
  realm: string,
  timeframe: string
): Promise<any> {
  const res = await fetch('/api/ai/breakdown-goal', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ goalTitle, realm, timeframe }),
  });
  const payload = await res.json().catch(() => null);
  if (!res.ok) {
    const message = payload && typeof payload.error === 'string'
      ? payload.error
      : 'Jarvis is momenteel niet beschikbaar. Controleer je verbinding en probeer het opnieuw.';
    throw new Error(message);
  }
  if (!payload || !Array.isArray(payload.milestones)) {
    throw new Error('Jarvis gaf geen geldig stappenplan terug. Je doel is niet gewijzigd.');
  }
  return payload;
}

export async function requestIdeaAnalysis(rawIdea: string, realm: string): Promise<any> {
  const res = await fetch('/api/ai/analyze-idea', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ rawIdea, realm }),
  });
  const payload = await res.json().catch(() => null);
  if (!res.ok) {
    const message = payload && typeof payload.error === 'string'
      ? payload.error
      : 'Jarvis kan dit idee nu niet analyseren. Je ruwe idee kan wel veilig bewaard worden.';
    throw new Error(message);
  }
  if (!payload || typeof payload.summary !== 'string' || typeof payload.category !== 'string') {
    throw new Error('Jarvis gaf geen geldige analyse terug. Je ruwe idee kan wel bewaard worden.');
  }
  return payload;
}

export async function requestStylingEvaluationPhoto(
  imageBase64: string,
  profileContext: Record<string, any>,
  optionalNotes?: string,
  optionalUrl?: string
): Promise<any> {
  const mimeType = imageBase64.startsWith('data:image/png')
    ? 'image/png'
    : imageBase64.startsWith('data:image/webp')
    ? 'image/webp'
    : 'image/jpeg';

  let res: Response;
  try {
    res = await fetch('/api/brain/evaluate-styling', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        imageBase64,
        mimeType,
        profileContext,
        optionalNotes,
        optionalUrl,
      }),
    });
  } catch {
    throw Object.assign(new Error('Geen verbinding. Ik probeer het zo opnieuw.'), { status: 0 });
  }

  const payload = await res.json().catch(() => null);
  if (!res.ok) {
    const message = payload && typeof payload.error === 'string'
      ? payload.error
      : 'Visuele kledinganalyse is momenteel niet beschikbaar. Controleer je Gemini-instelling en persoonlijke AI-toestemming.';
    throw Object.assign(new Error(message), { status: res.status });
  }
  if (!payload || !['JA', 'TWIJFEL', 'NEE'].includes(payload.verdict)) {
    throw new Error('De visuele analyse gaf geen geldig resultaat terug. Probeer het opnieuw.');
  }
  return payload;
}

/** Kleurencheck uit een selfie. De foto wordt niet bewaard, alleen doorgegeven aan Gemini. */
export async function requestColourCheck(imageBase64: string, hairNote?: string): Promise<Record<string, unknown>> {
  const res = await fetch('/api/brain/colour-check', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ imageBase64, mimeType: 'image/jpeg', hairNote }),
  });
  const payload = await res.json().catch(() => null);
  if (!res.ok) {
    throw new Error(payload && typeof payload.error === 'string' ? payload.error : 'De kleurencheck lukt nu niet. Probeer het later opnieuw.');
  }
  if (!payload || typeof payload !== 'object') throw new Error('De kleurencheck gaf geen bruikbaar antwoord.');
  return payload as Record<string, unknown>;
}

/** Leest een Renpho-screenshot. Geeft ruwe cijfers terug; de app maakt ze veilig en toont eerst een voorstel. */
export async function requestScaleReading(imageBase64: string, today: string): Promise<Record<string, unknown>> {
  const res = await fetch('/api/brain/scale-reading', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ imageBase64, mimeType: 'image/jpeg', today }),
  });
  const payload = await res.json().catch(() => null);
  if (!res.ok) {
    throw new Error(payload && typeof payload.error === 'string' ? payload.error : 'De screenshot kon nu niet gelezen worden. Typ de cijfers gerust zelf in.');
  }
  if (!payload || typeof payload !== 'object') throw new Error('Geen bruikbaar antwoord gekregen.');
  return payload as Record<string, unknown>;
}

/** Leest een screenshot met lichaamsmetingen. Geeft ruwe cijfers; de app vult eerst het formulier in. */
export async function requestMeasurementsReading(imageBase64: string, today: string): Promise<Record<string, unknown>> {
  const res = await fetch('/api/brain/measurements-reading', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ imageBase64, mimeType: 'image/jpeg', today }),
  });
  const payload = await res.json().catch(() => null);
  if (!res.ok) throw new Error(payload && typeof payload.error === 'string' ? payload.error : 'De screenshot kon nu niet gelezen worden. Typ de cijfers gerust zelf in.');
  if (!payload || typeof payload !== 'object') throw new Error('Geen bruikbaar antwoord gekregen.');
  return payload as Record<string, unknown>;
}

/** Zondagse terugblik door Jarvis. Krijgt alleen samengevatte cijfers (Privé). */
export async function requestWeekReview(facts: unknown): Promise<{ story: string; wentWell: string[]; couldBetter: string[]; suggestions: string[] }> {
  let res: Response;
  try {
    res = await fetch('/api/brain/week-review', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ facts }),
    });
  } catch {
    throw Object.assign(new Error('Geen verbinding.'), { status: 0 });
  }
  const payload = await res.json().catch(() => null);
  if (!res.ok || !payload || typeof payload.story !== 'string') {
    throw Object.assign(new Error(payload?.error || 'Jarvis kon je week nu niet bekijken.'), { status: res.status });
  }
  const list = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);
  return { story: payload.story, wentWell: list(payload.wentWell), couldBetter: list(payload.couldBetter), suggestions: list(payload.suggestions) };
}

/** Schat kcal en eiwit van één gerecht (alleen de naam gaat mee). */
export async function requestFoodEstimate(label: string): Promise<{ kcal: number; protein: number }> {
  let res: Response;
  try {
    res = await fetch('/api/brain/food-estimate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ label }),
    });
  } catch {
    throw new Error('Geen verbinding. Vul de kcal even zelf in.');
  }
  const payload = await res.json().catch(() => null);
  if (!res.ok || !payload || typeof payload.kcal !== 'number') {
    throw new Error(payload?.error || 'Jarvis kon het nu niet schatten. Vul de kcal even zelf in.');
  }
  return { kcal: payload.kcal, protein: Number(payload.protein) || 0 };
}

/** "Wat doe ik aan?": één outfit uit je eigen kast (alleen tekst naar Jarvis). */
export async function requestOutfit(input: unknown): Promise<{ title: string; pieceIds: string[]; howToWear: string[]; why?: string; extra?: string; weather?: string }> {
  let res: Response;
  try {
    res = await fetch('/api/brain/outfit', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(input) });
  } catch {
    throw new Error('Geen verbinding. Probeer zo nog eens.');
  }
  const payload = await res.json().catch(() => null);
  if (!res.ok || !payload || !Array.isArray(payload.pieceIds)) throw new Error(payload && typeof payload.error === 'string' ? payload.error : 'Jarvis kon nu geen outfit maken.');
  return payload;
}

/** Kladblok: Jarvis stelt voor wat eruit kan (zij beslist). */
export async function requestNotebookScan(text: string, already: string[]): Promise<{ text: string; to: import('./notebook').PickDestination; why?: string }[]> {
  let res: Response;
  try {
    res = await fetch('/api/brain/notebook-scan', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text, already }) });
  } catch {
    throw new Error('Geen verbinding. Probeer zo nog eens.');
  }
  const payload = await res.json().catch(() => null);
  if (!res.ok || !payload || !Array.isArray(payload.items)) throw new Error(payload && typeof payload.error === 'string' ? payload.error : 'Jarvis kon je kladblok nu niet lezen.');
  return payload.items;
}
