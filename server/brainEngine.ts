import { GoogleGenAI } from "@google/genai";
import { parseAgendaRequest } from "./localCalendarIntent";

export interface BrainContext {
  currentDate?: string;
  currentDayOfWeek?: string;
  activeWorld?: string; // 'all' | 'personal' | 'mariluna'
  activeContextItem?: {
    id?: string;
    type?: string;
    title?: string;
    name?: string;
    content?: string;
    description?: string;
    realm?: string;
    [key: string]: any;
  };
  calendarEvents?: Array<{
    id?: string;
    title?: string;
    date?: string;
    startTime?: string;
    endTime?: string;
    realm?: string;
    location?: string;
    [key: string]: any;
  }>;
  tasks?: Array<{
    id?: string;
    title?: string;
    dueDate?: string;
    status?: string;
    priority?: string;
    realm?: string;
    estimatedDuration?: number;
    [key: string]: any;
  }>;
  projects?: Array<{
    id?: string;
    title?: string;
    status?: string;
    realm?: string;
    targetDate?: string;
    description?: string;
    [key: string]: any;
  }>;
  ideas?: Array<{
    id?: string;
    title?: string;
    content?: string;
    pillar?: string;
    status?: string;
    realm?: string;
    [key: string]: any;
  }>;
  goals?: Array<{
    id?: string;
    title?: string;
    description?: string;
    progress?: number;
    timeframe?: string;
    realm?: string;
    status?: string;
    [key: string]: any;
  }>;
  contentPlan?: {
    quarterTheme?: string;
    monthlyTheme?: string;
    pillars?: string[];
    recentPosts?: any[];
  };
  offerings?: Array<{
    id?: string;
    title?: string;
    price?: number;
    description?: string;
    [key: string]: any;
  }>;
  workingHours?: string;
  preferences?: any;
  memoriesSample?: string[];
  memoryItems?: Array<{ content: string; category?: string; realm: 'personal' | 'mariluna'; type: 'explicit' | 'confirmed'; confidence?: string }>;
  wellbeing?: any;
  dailyCheckIns?: any[];
  intentions?: Array<{
    id?: string;
    title?: string;
    date?: string;
    realm?: string;
    status?: string;
    completed?: boolean;
  }>;
  todayIntention?: {
    id?: string;
    title?: string;
    status?: string;
    completed?: boolean;
  };
}

export type JarvisIntent =
  | 'greeting'
  | 'calendar_agenda'
  | 'todays_priorities'
  | 'task_question'
  | 'goal_question'
  | 'mariluna_strategy'
  | 'content_brainstorm'
  | 'capacity_evaluation'
  | 'priority_challenge'
  | 'pricing_offering_question'
  | 'contextual_item'
  | 'follow_up_planning'
  | 'action_request'
  | 'wellbeing_checkin_query'
  | 'ambiguous';

/**
 * Detect user language (Dutch vs English)
 */
export function isDutchMessage(text: string): boolean {
  if (!text) return true;
  const dutchKeywords = [
    /\bwat\b/i, /\bis\b/i, /\ber\b/i, /\bop\b/i, /\bmijn\b/i, /\bplanning\b/i,
    /\bvrijdag\b/i, /\bmaandag\b/i, /\bdinsdag\b/i, /\bwoensdag\b/i, /\bdonderdag\b/i,
    /\bzaterdag\b/i, /\bzondag\b/i, /\bvandaag\b/i, /\bmorgen\b/i, /\bhoe\b/i,
    /\bwaar\b/i, /\bmoet\b/i, /\bik\b/i, /\bme\b/i, /\brichten\b/i, /\bsparren\b/i,
    /\bbespreek\b/i, /\bidee\b/i, /\btaken\b/i, /\bproject\b/i, /\bwelke\b/i,
    /\bgeef\b/i, /\blaat\b/i, /\bzien\b/i, /\bheb\b/i, /\bwelk\b/i, /\bwanneer\b/i,
    /\bneem\b/i, /\blaten\b/i, /\bwe\b/i, /\bover\b/i, /\bje\b/i, /\bvan\b/i,
    /\bhet\b/i, /\been\b/i, /\bvoor\b/i, /\bmet\b/i, /\bdit\b/i, /\bdeze\b/i,
    /\bhallo\b/i, /\bgoedemorgen\b/i, /\bgoedenavond\b/i, /\bhoi\b/i
  ];
  let matches = 0;
  for (const regex of dutchKeywords) {
    if (regex.test(text)) matches++;
  }
  return matches >= 1;
}

/**
 * Classify user intent precisely
 */
export function classifyIntent(
  userMsg: string,
  history: Array<{ role: string; content: string }>,
  ctx: BrainContext
): { intent: JarvisIntent; resolvedTargetDay?: string; resolvedTargetContext?: any } {
  const msgLower = (userMsg || '').trim().toLowerCase();
  const isDutch = isDutchMessage(userMsg);

  // 1. GREETING ("Hallo", "Goedemorgen", "Hi", "Hey")
  if (/^(hallo|goedemorgen|goedenavond|goedemiddag|hoi|hi|hey|hello|greetings)\b/i.test(msgLower) && msgLower.length <= 15) {
    return { intent: 'greeting' };
  }

  // 2. CONTEXTUAL ITEM ("Bespreek met Alchemy" or activeContextItem present with "bespreek")
  if (ctx.activeContextItem && (msgLower.includes('bespreek') || msgLower.includes('dit') || msgLower.length <= 25)) {
    return { intent: 'contextual_item', resolvedTargetContext: ctx.activeContextItem };
  }

  // 3. PRICING / OFFERING QUESTION ("Wat kost...", "Hoeveel kost...", "Price of...")
  if (msgLower.includes('kost') || msgLower.includes('prijs') || msgLower.includes('price') || msgLower.includes('cost')) {
    return { intent: 'pricing_offering_question' };
  }

  // 4. ACTION REQUEST ("Maak hier een taak van", "Voeg toe aan mijn taken", "Create a task")
  if (msgLower.includes('maak hier een taak') || msgLower.includes('voeg taak toe') || msgLower.includes('create a task')) {
    return { intent: 'action_request' };
  }

  // 5. CAPACITY EVALUATION ("Evaluate realistic day capacity", "capaciteit", "werkbelasting")
  if (msgLower.includes('capacity') || msgLower.includes('capaciteit') || msgLower.includes('evaluate realistic day')) {
    return { intent: 'capacity_evaluation' };
  }

  // 6. PRIORITY CHALLENGE ("Constructively challenge my priorities", "daag me uit", "distractions")
  if (msgLower.includes('challenge') || msgLower.includes('daag me uit') || msgLower.includes('low-leverage')) {
    return { intent: 'priority_challenge' };
  }

  // 7. CONTENT BRAINSTORM ("Brainstorm 3 fresh strategic content angles...", "brainstorm")
  if (msgLower.includes('brainstorm') || msgLower.includes('contentidee') || msgLower.includes('content angles') || msgLower.includes('invalshoeken')) {
    return { intent: 'content_brainstorm' };
  }

  // 8. FOLLOW-UP PLANNING ("Voor deze week", "En voor morgen?", "En donderdag?")
  const isShortFollowUp = msgLower.length <= 25 && (
    msgLower.startsWith('voor deze week') ||
    msgLower.startsWith('for this week') ||
    msgLower.startsWith('en voor') ||
    msgLower.startsWith('en morgen') ||
    msgLower.startsWith('en vrijdag')
  );

  if (isShortFollowUp && history.length > 1) {
    const previousUserMsgs = history.filter((m) => m.role === 'user').slice(-2, -1);
    const prevText = previousUserMsgs[0]?.content?.toLowerCase() || '';
    if (prevText.includes('planning') || prevText.includes('agenda') || prevText.includes('vrijdag') || prevText.includes('richten') || prevText.includes('focus')) {
      return { intent: 'follow_up_planning', resolvedTargetDay: 'deze week' };
    }
  }

  // 9. CALENDAR / AGENDA QUESTION ("Wat staat er deze vrijdag op mijn planning?", "Wat heb ik morgen staan?")
  const isAgendaQuery = msgLower.includes('vrijdag') || msgLower.includes('friday') ||
                        msgLower.includes('planning') || msgLower.includes('agenda') ||
                        msgLower.includes('afspraken') || msgLower.includes('schedule') ||
                        msgLower.includes('maandag') || msgLower.includes('dinsdag') ||
                        msgLower.includes('woensdag') || msgLower.includes('donderdag') ||
                        msgLower.includes('morgen') || msgLower.includes('vandaag');

  if (isAgendaQuery) {
    let day = 'vandaag';
    if (msgLower.includes('vrijdag') || msgLower.includes('friday')) day = 'vrijdag';
    else if (msgLower.includes('donderdag') || msgLower.includes('thursday')) day = 'donderdag';
    else if (msgLower.includes('woensdag') || msgLower.includes('wednesday')) day = 'woensdag';
    else if (msgLower.includes('dinsdag') || msgLower.includes('tuesday')) day = 'dinsdag';
    else if (msgLower.includes('maandag') || msgLower.includes('monday')) day = 'maandag';
    else if (msgLower.includes('zaterdag') || msgLower.includes('saturday')) day = 'zaterdag';
    else if (msgLower.includes('zondag') || msgLower.includes('sunday')) day = 'zondag';
    else if (msgLower.includes('morgen') || msgLower.includes('tomorrow')) day = 'morgen';
    else if (msgLower.includes('deze week') || msgLower.includes('this week')) day = 'deze week';

    return { intent: 'calendar_agenda', resolvedTargetDay: day };
  }

  // 10. TODAY'S PRIORITIES ("Waar moet ik me nu op richten?", "Wat moet ik nu doen?")
  if (msgLower.includes('richten') || msgLower.includes('focus') || msgLower.includes('prioriteit') || msgLower.includes('wat moet ik nu doen')) {
    return { intent: 'todays_priorities' };
  }

  // 11. TASK QUESTION ("Welke taken moet ik vandaag doen?", "Wat zijn mijn taken?")
  if (msgLower.includes('taken') || msgLower.includes('tasks') || msgLower.includes('openstaande taken')) {
    return { intent: 'task_question' };
  }

  // 12. GOAL QUESTION ("Wat was mijn doel voor deze week?", "Wat zijn mijn actieve doelen?")
  if (msgLower.includes('doel') || msgLower.includes('doelen') || msgLower.includes('goals') || msgLower.includes('kwartaaldoel')) {
    return { intent: 'goal_question' };
  }

  // 13. MARILUNA STRATEGY ("Mariluna strategie", "hoe positioneren we")
  if (msgLower.includes('mariluna') && (msgLower.includes('strategie') || msgLower.includes('positionering') || msgLower.includes('aanbod'))) {
    return { intent: 'mariluna_strategy' };
  }

  // 14. WELLBEING / ENERGY / SLEEP CHECK-IN QUERY
  if (msgLower.includes('energie') || msgLower.includes('slaap') || msgLower.includes('check-in') || msgLower.includes('welzijn') || msgLower.includes('hoe voel ik me')) {
    return { intent: 'wellbeing_checkin_query' };
  }

  return { intent: 'ambiguous' };
}

/**
 * Execute intent-aware data retrieval and build a precise response
 */
export function buildIntentAwareResponse(
  intentObj: { intent: JarvisIntent; resolvedTargetDay?: string; resolvedTargetContext?: any },
  userMsg: string,
  ctx: BrainContext,
  world: string
): string {
  const isDutch = isDutchMessage(userMsg);
  const msgLower = (userMsg || '').toLowerCase();

  // Adding to the agenda works without AI too (only after her confirmation in the app).
  const agenda = isDutch && ctx.currentDate ? parseAgendaRequest(userMsg, ctx.currentDate) : null;
  if (agenda) {
    const day = new Date(agenda.date + 'T12:00:00Z').toLocaleDateString('nl-BE', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
    const action = { type: 'ADD_CALENDAR_EVENT', label: 'Zet in agenda', data: agenda };
    return `Zal ik dit in je agenda zetten? "${agenda.title}", ${day}, ${agenda.startTime}–${agenda.endTime}. Tik op de knop en het staat erin.\n\n\`\`\`action\n${JSON.stringify(action)}\n\`\`\``;
  }

  const asksAboutMemories = /\b(wat weet je nog|wat herinner je je|wat heb ik je (laten|gevraagd te) onthouden|what do you remember|what have i asked you to remember)\b/i.test(userMsg || '');
  if (asksAboutMemories) {
    const memories = (ctx.memoryItems || []).slice(0, 10);
    if (memories.length === 0) {
      return isDutch
        ? 'Ik heb in deze werkruimte momenteel geen bevestigde herinneringen die ik volgens je privacy-instellingen mag gebruiken.'
        : 'I do not currently have confirmed memories in this workspace that your privacy settings allow me to use.';
    }
    const list = memories.map((memory) => `- ${memory.content}`).join('\n');
    return isDutch
      ? `Dit zijn de bevestigde herinneringen die ik in deze werkruimte mag gebruiken:\n\n${list}`
      : `These are the confirmed memories I may use in this workspace:\n\n${list}`;
  }

  switch (intentObj.intent) {
    case 'greeting': {
      if (isDutch) {
        return `Hé Patz! Wat speelt er? Gooi maar op tafel.`;
      } else {
        return `Good morning Patz. Good to connect. How can I assist you with your schedule or Mariluna Studio today?`;
      }
    }

    case 'calendar_agenda':
    case 'follow_up_planning': {
      const targetDay = intentObj.resolvedTargetDay || 'vandaag';
      const calendarEvents = ctx.calendarEvents || [];
      const tasks = ctx.tasks || [];

      if (targetDay === 'deze week') {
        // Full week planning overview
        const activeTasks = tasks.filter((t) => t.status !== 'completed');
        if (calendarEvents.length === 0 && activeTasks.length === 0) {
          return isDutch
            ? `Deze week staat er niks in je agenda en geen open taken. Lekker leeg dus.`
            : `There are currently no events or open tasks scheduled on your planning for this week.`;
        }

        let resp = isDutch
          ? `Dit staat er deze week:\n\n`
          : `Here is your planning overview for this week:\n\n`;

        if (calendarEvents.length > 0) {
          resp += isDutch ? `**Afspraken:**\n` : `**Scheduled Events:**\n`;
          calendarEvents.forEach((e) => {
            resp += `- ${e.date || ''} (${e.startTime || e.time || 'Hele dag'}): ${e.title}\n`;
          });
          resp += `\n`;
        }

        if (activeTasks.length > 0) {
          resp += isDutch ? `**Nog te doen deze week:**\n` : `**Active Tasks this week:**\n`;
          activeTasks.slice(0, 7).forEach((t) => {
            resp += `- ${t.title} ${t.dueDate ? `(Deadline: ${t.dueDate})` : ''} (${t.realm === 'mariluna' ? 'Mariluna' : 'Privé'})\n`;
          });
        }
        return resp.trim();
      } else {
        // Specific day planning overview
        const dayEvents = calendarEvents.filter((e) => {
          if (!e.date) return false;
          return e.date.toLowerCase().includes(targetDay.toLowerCase()) || (targetDay === 'vandaag' && e.date === ctx.currentDate);
        });

        const dayTasks = tasks.filter((t) => {
          if (!t.dueDate) return false;
          return t.dueDate.toLowerCase().includes(targetDay.toLowerCase()) || (targetDay === 'vandaag' && t.dueDate === ctx.currentDate);
        });

        if (dayEvents.length === 0 && dayTasks.length === 0) {
          return isDutch
            ? `Voor ${targetDay} staat er niks gepland. Geen afspraken, geen taken.`
            : `There are currently no events or tasks scheduled on your planning for ${targetDay}.`;
        }

        let resp = isDutch
          ? `Dit staat er voor ${targetDay}:\n\n`
          : `Here is your schedule for ${targetDay}:\n\n`;

        if (dayEvents.length > 0) {
          resp += isDutch ? `**Afspraken:**\n` : `**Events:**\n`;
          dayEvents.forEach((e) => {
            resp += `- ${e.startTime || e.time || 'Hele dag'}: ${e.title}\n`;
          });
          resp += `\n`;
        }

        if (dayTasks.length > 0) {
          resp += isDutch ? `**Geplande taken:**\n` : `**Tasks:**\n`;
          dayTasks.forEach((t) => {
            resp += `- ${t.title} (${t.estimatedDuration || 30}m)\n`;
          });
        }
        return resp.trim();
      }
    }

    case 'todays_priorities': {
      const activeTasks = (ctx.tasks || []).filter((t) => t.status !== 'completed');
      const topGoals = ctx.goals || [];
      const strategicFocus = ctx.contentPlan?.quarterTheme;
      const intentionTitle = ctx.todayIntention?.title;
      const intentionDone = ctx.todayIntention?.completed;

      if (activeTasks.length === 0) {
        let resp = isDutch
          ? `Je takenlijst is leeg. Echt waar, niks.`
          : `Your task list is completely clear right now.`;
        if (intentionTitle) {
          resp += isDutch
            ? ` Je intentie voor vandaag is **"${intentionTitle}"**${intentionDone ? ' (al gedaan)' : ''}.`
            : ` Your intention for today is **"${intentionTitle}"**${intentionDone ? ' (completed)' : ''}.`;
        }
        if (strategicFocus) {
          resp += isDutch
            ? ` Je focus van nu: **"${strategicFocus}"**.`
            : ` Your strategic focus is: **"${strategicFocus}"**.`;
        }
        resp += isDutch
          ? ` Ruimte dus voor je intentie, of gewoon even niks. Mag ook.`
          : ` This gives you room to focus on your intention or rest.`;
        return resp;
      }

      const priorityTasks = activeTasks.slice(0, 3);
      if (isDutch) {
        let resp = `Als ik naar je agenda en taken kijk, zou ik hiermee beginnen:\n\n`;
        if (intentionTitle) {
          resp += `✨ **Je intentie**: "${intentionTitle}"${intentionDone ? ' (gedaan!)' : ''}\n\n`;
        }
        resp += `**Eerst:**\n`;
        priorityTasks.forEach((t, idx) => {
          resp += `${idx + 1}. **${t.title}** (${t.realm === 'mariluna' ? 'Mariluna Studio' : 'Privé'})\n`;
        });
        if (topGoals.length > 0) {
          resp += `\n*Past bij je doel: "${topGoals[0].title}"*`;
        }
        return resp;
      } else {
        let resp = `Based on your calendar, tasks, and context, here are your top focus points:\n\n`;
        if (intentionTitle) {
          resp += `✨ **Daily Intention**: "${intentionTitle}"${intentionDone ? ' (completed)' : ' (active)'}\n\n`;
        }
        resp += `**Key Tasks:**\n`;
        priorityTasks.forEach((t, idx) => {
          resp += `${idx + 1}. **${t.title}** (${t.realm === 'mariluna' ? 'Mariluna' : 'Personal'})\n`;
        });
        if (topGoals.length > 0) {
          resp += `\n*Aligns with goal: "${topGoals[0].title}"*`;
        }
        return resp;
      }
    }

    case 'task_question': {
      const activeTasks = (ctx.tasks || []).filter((t) => t.status !== 'completed');
      if (activeTasks.length === 0) {
        return isDutch
          ? `Je hebt geen open taken. Niks. Geniet ervan.`
          : `There are currently no open tasks in your system.`;
      }

      let resp = isDutch
        ? `Dit staat er nog open (${activeTasks.length}):\n\n`
        : `You currently have ${activeTasks.length} active task(s):\n\n`;

      activeTasks.forEach((t) => {
        resp += `- **${t.title}** ${t.dueDate ? `(Deadline: ${t.dueDate})` : ''} [${t.realm === 'mariluna' ? 'Mariluna' : 'Privé'}]\n`;
      });
      return resp.trim();
    }

    case 'goal_question': {
      const goals = ctx.goals || [];
      if (goals.length === 0) {
        return isDutch
          ? `Je hebt nog geen doelen staan. Ook prima.`
          : `There are currently no active goals stored in Alchemy.`;
      }

      let resp = isDutch ? `Je doelen van nu:\n\n` : `Your active goals in Alchemy:\n\n`;
      goals.forEach((g) => {
        resp += `- **${g.title}** (${g.progress || 0}% voortgang) [${g.realm === 'mariluna' ? 'Mariluna' : 'Privé'}]\n`;
        if (g.description) resp += `  *${g.description}*\n`;
      });
      return resp.trim();
    }

    case 'pricing_offering_question': {
      const offerings = ctx.offerings || [];
      const matched = offerings.find((o) =>
        o.title && msgLower.includes(o.title.toLowerCase())
      ) || (offerings.length === 1 ? offerings[0] : null);

      if (matched) {
        if (matched.price !== undefined && matched.price !== null && !isNaN(matched.price)) {
          return isDutch
            ? `**"${matched.title}"** staat in je aanbod voor **€${matched.price}**.`
            : `The offering **"${matched.title}"** is registered in your Mariluna offerings with a price of **€${matched.price}**.`;
        } else {
          return isDutch
            ? `**"${matched.title}"** staat in je aanbod, maar er hangt nog geen prijs aan.`
            : `The offering **"${matched.title}"** is in your Mariluna offerings, but no price is currently stored.`;
        }
      } else {
        return isDutch
          ? `Ik vind niks met die naam in je Mariluna-aanbod, dus ook geen prijs. Andere naam misschien?`
          : `There is no product or service with that name stored in your Mariluna offerings. No stored price is available.`;
      }
    }

    case 'contextual_item': {
      const item = intentObj.resolvedTargetContext || ctx.activeContextItem;
      const title = item?.title || item?.name || 'Geselecteerd element';
      const type = item?.type || 'item';
      const content = item?.content || item?.description || '';

      if (isDutch) {
        return `Oké, **"${title}"**.\n\n` +
          (content ? `> *Inhoud*: ${content}\n\n` : '') +
          `Wat wil je ermee? Een eerste kleine stap bedenken, er wat ideeën omheen gooien, of gewoon even laten liggen?`;
      } else {
        return `Discussing the ${type} **"${title}"**.\n\n` +
          (content ? `> *Content*: ${content}\n\n` : '') +
          `Would you like to refine next execution steps, brainstorm content angles, or adjust its priority in your weekly plan?`;
      }
    }

    case 'capacity_evaluation': {
      const tasks = (ctx.tasks || []).filter((t) => t.status !== 'completed');
      const totalTaskMins = tasks.reduce((sum, t) => sum + (t.estimatedDuration || 30), 0);
      const totalEventMins = (ctx.calendarEvents || []).length * 45;
      const totalMins = totalTaskMins + totalEventMins;
      const totalHours = (totalMins / 60).toFixed(1);

      if (isDutch) {
        return `Even eerlijk rekenen:\n\n` +
          `- **Gepland**: zo'n ${totalHours} uur (${tasks.length} open taken)\n` +
          `- **Je werktijd**: ${ctx.workingHours || '09:00 - 17:00'}\n` +
          `- **Mijn blik**: ${totalMins > 300 ? 'Dat is veel. Schuif wat niet hoeft gerust door, je avond is van jou.' : 'Dat past. Er is zelfs nog wat lucht.'}\n\n` +
          `Tip: kies er twee die er echt toe doen. De rest is bonus.`;
      } else {
        return `Day Capacity Assessment:\n\n` +
          `- **Total planned workload**: ~${totalHours} hours (${tasks.length} active tasks)\n` +
          `- **Working hours container**: ${ctx.workingHours || '09:00 - 17:00'}\n` +
          `- **Assessment**: ${totalMins > 300 ? 'High capacity load. Move secondary administrative tasks to preserve recovery.' : 'Grounded, sustainable pace with healthy buffer space.'}\n\n` +
          `Recommendation: Keep your 17:00 end boundary firm and protect your deep work windows.`;
      }
    }

    case 'content_brainstorm': {
      const theme = ctx.contentPlan?.quarterTheme || 'wat Mariluna nu bezighoudt';
      if (isDutch) {
        return `Paar ideeën om mee te spelen, rond **"${theme}"**:\n\n` +
          `1. **Achter de schermen van een ritueel**\n` +
          `> Wat je klaarzet, waarom, en wat er gebeurt als het misgaat. Echt, niet glossy.\n\n` +
          `2. **Eén kruid, uitgelegd**\n` +
          `> Wat de traditie zegt, wat de wetenschap zegt, en waar die twee elkaar raken.\n\n` +
          `3. **Kaart van de week (Lenormand)**\n` +
          `> Eén kaart trekken en er nuchter over vertellen. Kort, persoonlijk, met een knipoog.\n\n` +
          `Niks moet. Pak er één, of geen.`;
      } else {
        return `Here are 3 fresh, strategic content angles for Mariluna around the theme **"${theme}"**:\n\n` +
          `1. **The Compromise Trap (Carousel)**\n` +
          `> *Hook*: Why compromising on your core vision silently erodes your brand autonomy.\n` +
          `> *Core*: Contrasting mass-market flexibility with uncompromised editorial standards.\n\n` +
          `2. **Sovereign Pricing & Quiet Luxury (Essay)**\n` +
          `> *Hook*: Pricing is not an accounting calculation—it is an energetic boundary.\n` +
          `> *Core*: How Mariluna positions for clients who choose depth and authority over noise.\n\n` +
          `3. **The Non-Negotiable Morning (Reel)**\n` +
          `> *Hook*: How sovereign leadership starts before opening your inbox.\n` +
          `> *Core*: A grounded behind-the-scenes look at ritualized morning focus.`;
      }
    }

    case 'priority_challenge': {
      const tasks = (ctx.tasks || []).filter((t) => t.status !== 'completed');
      if (isDutch) {
        return `Oké, eerlijk dan:\n\n` +
          `- **Dit telt het meest**: ${tasks[0] ? `"${tasks[0].title}"` : 'nog niks dat eruit springt'}\n` +
          `- **Afleiding**: ${tasks.length > 2 ? `Kleine dingen zoals "${tasks[tasks.length - 1]?.title}" vreten stiekem energie.` : 'ik zie weinig ruis.'}\n\n` +
          `Doe eerst dat ene ding, daarna pas de kleine klusjes.`;
      } else {
        return `Constructive Audit of Your Priorities:\n\n` +
          `- **Primary Needle-Mover**: ${tasks[0] ? `"${tasks[0].title}"` : 'Core project deliverable'}\n` +
          `- **Potential Distraction**: ${tasks.length > 2 ? `Secondary tasks like "${tasks[tasks.length - 1]?.title}" mimic progress while delaying core output.` : 'No clear low-leverage distractions.'}\n\n` +
          `Recommendation: Protect your prime cognitive hours for your main outcome before opening minor tasks.`;
      }
    }

    case 'wellbeing_checkin_query': {
      if (world === 'mariluna') {
        return isDutch
          ? `Je check-ins zijn privé en blijven uit Mariluna. Daar kijk ik hier niet in.`
          : `Private check-in and wellbeing data is quarantined from Mariluna business context.`;
      }

      const checkIns = ctx.dailyCheckIns || [];
      if (checkIns.length === 0) {
        return isDutch
          ? `Je hebt nog geen check-ins gedaan. Geen stress.`
          : `No previous check-ins recorded in your Private domain yet.`;
      }

      const latest = checkIns[0];
      let resp = isDutch ? `Je laatste check-ins:\n\n` : `Here is your recent check-in summary:\n\n`;

      if (latest) {
        resp += isDutch ? `**Laatste keer (${latest.date}):**\n` : `**Latest Check-In (${latest.date}):**\n`;
        resp += `- Energie: ${latest.energy}\n`;
        if (latest.sleepTime && latest.wakeTime) {
          resp += `- Slaapvenster: ${latest.sleepTime} tot ${latest.wakeTime}\n`;
        }
        if (latest.mood) resp += `- Stemming: ${latest.mood}\n`;
        if (latest.notes) resp += `- Notitie: "${latest.notes}"\n`;
      }

      if (checkIns.length >= 3) {
        resp += isDutch
          ? `\nJe hebt er nu ${checkIns.length}. Genoeg om straks wat patronen te zien.`
          : `\nYou currently have ${checkIns.length} recorded check-ins for trend observation.`;
      }

      return resp.trim();
    }

    case 'ambiguous':
    default: {
      if (isDutch) {
        return `Zal ik naar je planning kijken, of wil je gewoon even hardop denken over wat er deze week toe doet?`;
      } else {
        return `Would you like to review your specific schedule for this week, or brainstorm your strategic focus?`;
      }
    }
  }
}
