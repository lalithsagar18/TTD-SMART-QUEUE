/**
 * Seva Mitra: one rule-based brain for both the chat window and voice commands.
 * It reads the same demo data as the screens. The backend phase can swap
 * `ask` for a language model without touching the UI.
 */
import { db, prefs, session } from './store';
import { broadcast, updateSettings } from './actions';
import { BOOKING_DAYS, TYPES, addDays, crowd, dateKey, journey, liveStats, parseKey, reportTime, slotTime, waitMinutes, waitNow, SLOT_HOURS } from './sim';
import { formatDay, formatDuration, formatHour, formatNumber, formatTime, translate, type Key } from './i18n';
import type { DarshanType, Lang, ZoneId } from './types';

export interface Reply {
  text: string;
  /** route to open */
  go?: string;
  /** button label for `go`; when set the route is offered instead of opened */
  button?: string;
  sos?: boolean;
  /** a change that waits for a yes; resolves to what was done */
  confirm?: () => Promise<string>;
  /** a general question the AI may answer better than the line written here */
  open?: boolean;
  /** written by the AI, not by the app */
  ai?: boolean;
}

type Three = [string, string, string];
const pick = (lang: Lang, t: Three) => t[lang === 'te' ? 1 : lang === 'hi' ? 2 : 0];

const RE = {
  sos: /\b(emergency|medical|doctor|ambulance|faint(ed)?|unwell|chest pain|missing|sos)\b|\blost\b(?! (my )?(pass|token|ticket|phone|bag))|అత్యవసర|తప్పిపో|డాక్టర్|आपातकाल|डॉक्टर|खो ग|बिछड़/i,
  help: /\bhelp\b|సహాయం|मदद/i,
  book: /\b(book|reserve|booking for|ticket for|want darshan)\b|బుక్|बुक/i,
  cancel: /\b(cancel)\b|రద్దు|रद्द/i,
  mine: /\b(my (pass|token|ticket|booking|slot|turn|status|queue|compartment)|pass|token|status|where am i|my turn)\b|పాస్|టోకెన్|నా వంతు|पास|टोकन|मेरी बारी/i,
  wait: /\b(wait(ing)?|how long|crowd(ed)?|rush|busy|how much time)\b|సమయం|ఎంతసేపు|రద్దీ|कितना|कितनी देर|समय|भीड़|प्रतीक्षा/i,
  dress: /\b(dress|wear|clothes|clothing|saree|dhoti)\b|దుస్తులు|బట్టలు|कपड़े|पोशाक/i,
  phone: /\b(phone|mobile|bag|luggage|camera|shoes|footwear)\b|ఫోన్|బ్యాగ్|फ़ोन|फोन|बैग|सामान/i,
  family: /\b(family|child|children|mother|father|wife|husband)\b|కుటుంబ|परिवार|बच्चा/i,
  plan: /\b(plan|trip|itinerary|yatra|pilgrimage)\b|యాత్ర|ప్రణాళిక|यात्रा|योजना/i,
  map: /\b(map|where|direction|way to|how to reach|find|toilet|water)\b|మ్యాప్|ఎక్కడ|దారి|नक्शा|कहाँ|कहां|रास्ता/i,
  hello: /\b(hi|hello|hey|namaste|namaskaram|govinda)\b|నమస్కారం|గోవింద|नमस्ते|नमस्कार|गोविंद/i,
  thanks: /\b(thank|thanks)\b|ధన్యవాద|धन्यवाद|शुक्रिया/i,
};

const PLACES: [RegExp, ZoneId][] = [
  [/laddu|లడ్డూ|लड्डू/i, 'laddu'],
  [/food|meal|annaprasad|hungry|అన్నప్రసాద|భోజనం|अन्नप्रसाद|भोजन|खाना/i, 'annaprasadam'],
  [/medical|hospital|doctor|వైద్య|चिकित्सा|अस्पताल/i, 'medical'],
  [/tonsure|hair|kalyanakatta|తలనీలాలు|కల్యాణకట్ట|मुंडन|कल्याण/i, 'tonsure'],
  [/pushkarini|tank|bath|పుష్కరిణి|पुष्करिणी/i, 'pushkarini'],
  [/bus|బస్|बस/i, 'busstand'],
  [/footpath|alipiri|steps|మెట్లు|अलिपिरि|पैदल/i, 'footpath'],
  [/compartment|complex|vaikuntam|కంపార్ట్|कम्पार्टमेंट/i, 'complex'],
  [/gate|report|గేట్|गेट/i, 'gate'],
  [/temple|mahadwaram|ఆలయం|మహాద్వారం|मंदिर|महाद्वार/i, 'temple'],
];

/** Words that mean someone needs the senior queue: age, or trouble walking. */
const SENIOR =
  /\b(senior|elderly|old age|wheel ?chair|disabled|handicap(ped)?|(can ?not|can'?t|unable to|hard to|difficult(y)?( to| in)?) ?walk(ing)?|(6[5-9]|[7-9]\d)[- ]?(years?|yrs?)([- ]old)?)\b|\bis (6[5-9]|[7-9]\d)\b(?! ?(km|rupees|rs\b|min))|వృద్ధ|దివ్యాంగ|వీల్‌చైర్|వికలాంగ|నడవలే|बुज़ुर्ग|वरिष्ठ|व्हीलचेयर|दिव्यांग|चल नहीं|चलने में/i;

/** Common questions, answered in words; only what the app itself can stand behind. */
const FAQ: [{ test: (text: string) => boolean }, Three, string?][] = [
  [
    /\b(park|parking|car|vehicle)\b|పార్కింగ్|पार्किंग|गाड़ी/i,
    [
      'This demo has no live parking information. Follow the parking signs at Alipiri and Tirumala, and check the official TTD website for current rules.',
      'ఈ డెమోలో పార్కింగ్ సమాచారం ప్రత్యక్షంగా లేదు. అలిపిరి, తిరుమలలో పార్కింగ్ సూచికలను అనుసరించండి; తాజా నియమాలు TTD అధికారిక వెబ్‌సైట్‌లో చూడండి.',
      'इस डेमो में पार्किंग की ताज़ा जानकारी नहीं है। अलिपिरि और तिरुमला में पार्किंग के संकेत देखें, और ताज़ा नियम टीटीडी की आधिकारिक वेबसाइट पर जाँचें।',
    ],
  ],
  [
    { test: (text: string) => SENIOR.test(text) && !/\b(book|reserve)\b/i.test(text) },
    [
      'Senior and differently abled pilgrims have their own queue: choose it when you book. Ask any volunteer for a wheelchair, and check who qualifies on the official TTD website.',
      'వృద్ధులు, దివ్యాంగులకు ప్రత్యేక క్యూ ఉంది: బుకింగ్‌లో దాన్ని ఎంచుకోండి. వీల్‌చైర్ కోసం ఏ సేవకుడినైనా అడగండి; అర్హత TTD అధికారిక వెబ్‌సైట్‌లో చూడండి.',
      'वरिष्ठ और दिव्यांग श्रद्धालुओं की अलग कतार है: बुकिंग में उसे चुनें। व्हीलचेयर के लिए किसी भी स्वयंसेवक से कहें, और पात्रता टीटीडी की आधिकारिक वेबसाइट पर देखें।',
    ],
    '/pilgrim/book?type=priority',
  ],
  [
    /\b(water|toilet|washroom|restroom|bathroom)\b|మంచినీ|తాగునీ|నీళ్ళు|నీళ్లు|టాయిలెట్|మరుగుదొడ్|पानी|शौचालय/i,
    [
      'Drinking water and toilets are in the queue compartments. Ask a volunteer for the nearest one.',
      'క్యూ కంపార్ట్‌మెంట్లలో తాగునీరు, టాయిలెట్లు ఉన్నాయి. దగ్గరలోనిది ఎక్కడో సేవకుడిని అడగండి.',
      'पीने का पानी और शौचालय कतार के कम्पार्टमेंट में हैं। सबसे पास वाला किसी स्वयंसेवक से पूछें।',
    ],
  ],
];

function typeIn(text: string): DarshanType {
  if (/special|300|seeghra|ప్రత్యేక|विशेष/i.test(text)) return 'special';
  // before the walking words: "cannot walk" means the senior queue, not the footpath
  if (SENIOR.test(text)) return 'priority';
  if (/divya|on foot|walk|footpath|దివ్య|दिव्य|पैदल/i.test(text)) return 'divya';
  return 'ssd';
}

const MONTHS = [
  'jan(?:uary)?|జనవరి|जनवरी',
  'feb(?:ruary)?|ఫిబ్రవరి|फ़रवरी|फरवरी',
  'mar(?:ch)?|మార్చి|मार्च',
  'apr(?:il)?|ఏప్రిల్|अप्रैल',
  'may|మే|मई',
  'june?|జూన్|जून',
  'july?|జూలై|जुलाई',
  'aug(?:ust)?|ఆగస్టు|अगस्त',
  'sep(?:t(?:ember)?)?|సెప్టెంబర్|सितंबर',
  'oct(?:ober)?|అక్టోబర్|अक्टूबर',
  'nov(?:ember)?|నవంబర్|नवंबर',
  'dec(?:ember)?|డిసెంబర్|दिसंबर',
];
const PEOPLE = 'people|persons?|pilgrims?|tickets?|adults?|members?|of us|మంది|लोग|व्यक्ति';

/** "2 january", "Jan 2nd" or "2 జనవరి": the next time that date comes round. */
function calendarDay(text: string, today: Date) {
  for (let month = 0; month < 12; month++) {
    const name = `(?:${MONTHS[month]})(?![a-z])`;
    const found =
      text.match(new RegExp(`(\\d{1,2})(?:st|nd|rd|th)?\\s*(?:of\\s+)?${name}`, 'i')) ??
      text.match(new RegExp(`(?<![a-z])${name}\\s*(\\d{1,2})(?!\\d|\\s*(?:${PEOPLE}))`, 'i'));
    if (!found) continue;
    const date = new Date(today.getFullYear(), month, Number(found[1]));
    if (date.getDate() !== Number(found[1])) return undefined;
    if (dateKey(date) < dateKey(today)) date.setFullYear(date.getFullYear() + 1);
    return date;
  }
  return undefined;
}

function hourIn(text: string) {
  const found = text.match(/\b(\d{1,2})(?::\d{2})?\s*([ap])\.?\s?m\b\.?/i);
  if (!found) return undefined;
  const hour = (Number(found[1]) % 12) + (found[2].toLowerCase() === 'p' ? 12 : 0);
  return SLOT_HOURS.reduce((best, h) => (Math.abs(h - hour) < Math.abs(best - hour) ? h : best), SLOT_HOURS[0]);
}

function countIn(text: string) {
  const words = ['one', 'two', 'three', 'four', 'five', 'six'];
  const found = text.match(new RegExp(`\\b([1-6]|${words.join('|')})\\s*(?:${PEOPLE})`, 'i')) ?? text.match(/\bfamily of ([1-6])\b/i);
  if (!found) return undefined;
  const word = words.indexOf(found[1].toLowerCase());
  return word >= 0 ? word + 1 : Number(found[1]);
}

function dayIn(text: string): Date | undefined {
  const today = new Date();
  const named = calendarDay(text, today);
  if (named) return named;
  if (/day after tomorrow|ఎల్లుండి|परसों/i.test(text)) return addDays(today, 2);
  if (/tomorrow|రేపు|రేపటి|कल/i.test(text)) return addDays(today, 1);
  if (/\btoday\b|ఈరోజు|ఇవాళ|आज/i.test(text)) return today;
  const inDays = text.match(/\bin (\d{1,2}) days?\b/i);
  if (inDays) return addDays(today, Number(inDays[1]));
  const names = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
  const i = names.findIndex((n) => text.toLowerCase().includes(n));
  if (i >= 0) return addDays(today, (i - today.getDay() + 7) % 7 || 7);
  return undefined;
}

export function calmestHour(key: string, full: (h: number) => boolean = () => false) {
  const now = new Date();
  const open = SLOT_HOURS.filter((h) => (key !== dateKey(now) || h > now.getHours()) && !full(h));
  if (!open.length) return undefined;
  return open.reduce((best, h) => (crowd(key, h) < crowd(key, best) ? h : best), open[0]);
}

export function nextBooking(owner: string) {
  return db
    .get()
    .bookings.filter((b) => b.owner === owner && (b.status === 'booked' || b.status === 'checkedIn'))
    .sort((a, b) => Number(b.status === 'checkedIn') - Number(a.status === 'checkedIn') || +slotTime(a) - +slotTime(b))[0];
}

const isQuestion = (text: string) =>
  /\?\s*$|^(how|what|where|when|which|why|who|is|are|am|can|could|should|would|will|do|does|did|has|have)\b|ఎక్కడ|ఎలా|ఎప్పుడు|कहाँ|कहां|कैसे|कब|क्या/i.test(text.trim());

// the control room's orders, in the three languages the screens come in
const CAST = /^(?:(?:broadcast|announce)\b|ప్రకటించు|ప్రకటన(?: చేయి| చేయండి)?|घोषणा(?: करो| करें| कीजिए)?)\s*[:,]?\s*(.+)$/i;
const GATE_WORD = /\bgates?\b|గేట్|गेट/i;
const OPEN_GATE = /^open\b|తెరువు|తెరవండి|తెరవు|खोलो|खोलें|खोलिए|खोल दो/i;
const CLOSE_GATE = /^close\b|మూసేయ|మూసివేయ|మూయండి|बंद करो|बंद करें|बंद कीजिए|बंद कर दो/i;
const FESTIVAL =
  /^(?:(?:turn|switch) (on|off) festival|festival(?: mode)? (on|off)|(?:turn|switch) festival(?: mode)? (on|off)|(enable|start|disable|stop|end) festival)|^(?:పండుగ మోడ్\s*(ఆన్|ఆఫ్)|उत्सव मोड\s*(चालू|बंद))/i;

/** Voice and typed commands for the control room. */
async function askAdmin(text: string): Promise<Reply> {
  const lang = prefs.get().lang;
  const t = (key: Key, vars?: Record<string, string | number>) => translate(lang, key, vars);
  const s = db.get().settings;
  const stats = liveStats(Date.now(), s);
  const wait = (patch = s) => formatDuration(lang, waitNow('ssd', Date.now(), patch));

  // only a plain order changes anything, and only after a yes; a question never does
  const order = isQuestion(text) ? '' : text.replace(/^(?:please|kindly|ok(?:ay)?|hey)[,\s]+/i, '');
  const cast = order.match(CAST);
  if (cast) {
    if (cast[1].length > 160) return { text: t('h_keep160') };
    return {
      text: t('h_sendAll', { text: cast[1] }),
      confirm: async () => {
        await broadcast({ text: cast[1] });
        return t('h_sent');
      },
    };
  }
  // English puts the verb first; Telugu and Hindi put it last
  const open = OPEN_GATE.test(order);
  if (GATE_WORD.test(order) && (open || CLOSE_GATE.test(order))) {
    // "open 4 gates" and "open gate 4" say how many should be open; otherwise it is one more or one fewer
    const named = open ? order.match(/(?:^|\D)([1-6])(?!\d)/) : null;
    const gatesOpen = Math.min(6, Math.max(1, named ? Number(named[1]) : s.gatesOpen + (open ? 1 : -1)));
    if (gatesOpen === s.gatesOpen) return { text: t('h_gatesAlready', { n: gatesOpen }) };
    return {
      text: t('h_haveGates', { n: gatesOpen, m: s.gatesOpen, w: wait({ ...s, gatesOpen }) }),
      confirm: async () => {
        await updateSettings({ gatesOpen });
        return t('h_gatesNow', { n: gatesOpen });
      },
    };
  }
  const mode = order.match(FESTIVAL);
  if (mode) {
    const word = mode.slice(1).find(Boolean)!.toLowerCase();
    const festival = ['on', 'enable', 'start', 'ఆన్', 'चालू'].includes(word);
    if (festival === s.festival) return { text: t(festival ? 'h_festOnAlready' : 'h_festOffAlready') };
    return {
      text: t(festival ? 'h_turnFestOn' : 'h_turnFestOff', { w: wait({ ...s, festival }) }),
      confirm: async () => {
        await updateSettings({ festival });
        return t(festival ? 'h_festNowOn' : 'h_festNowOff');
      },
    };
  }
  if (/festival|పండుగ|उत्सव/i.test(text)) return { text: t(s.festival ? 'h_festOnSay' : 'h_festOffSay') };
  if (GATE_WORD.test(text)) return { text: t('h_gatesSay', { n: s.gatesOpen }) };
  const pages: [RegExp, string, Key][] = [
    [/alert|incident|emergenc|హెచ్చరిక|अलर्ट/i, '/admin/alerts', 'h_alerts'],
    [/forecast|predict|tomorrow|అంచనా|अनुमान/i, '/admin/forecast', 'h_forecast'],
    [/twin|simulat|what if|ట్విన్|ट्विन/i, '/admin/twin', 'h_twin'],
    [/record|search|find pilgrim|bookings|రికార్డు|బుకింగ్|रिकॉर्ड|बुकिंग/i, '/admin/pilgrims', 'h_records'],
    [/staff|team|volunteer|బృందం|సిబ్బంది|टीम|कर्मचारी/i, '/admin/team', 'h_team'],
    [/report|feedback|నివేదిక|అభిప్రాయ|रिपोर्ट/i, '/admin/reports', 'h_reports'],
    [/home|overview|command|హోమ్|కమాండ్|होम|कमांड/i, '/admin', 'h_home'],
  ];
  const page = pages.find(([re]) => re.test(text));
  if (page) return { text: t(page[2], { n: db.get().alerts.filter((a) => a.status !== 'resolved').length }), go: page[1] };
  if (/how many|crowd|wait|status|queue|pilgrim|ఎంత|రద్దీ|క్యూ|భక్తు|వేచి|कितने|कितनी|भीड़|कतार|श्रद्धालु|प्रतीक्षा/i.test(text)) {
    const counts = { n: formatNumber(stats.inQueue), m: formatNumber(stats.perHour), w: wait() };
    return { text: t(s.demoCrowd ? 'h_flowDemo' : 'h_flowLive', counts) };
  }
  return { text: t('h_try'), open: true };
}

export async function ask(raw: string): Promise<Reply> {
  const lang = prefs.get().lang;
  const text = raw.trim();
  const me = session.get();
  if (me?.role === 'admin') return askAdmin(text);
  const settings = db.get().settings;
  const t = (key: Key, vars?: Record<string, string | number>) => translate(lang, key, vars);
  const say = (en: string, te: string, hi: string) => pick(lang, [en, te, hi]);

  if (/\btelugu\b|తెలుగు|तेलुगु/i.test(text)) {
    prefs.set((p) => ({ ...p, lang: 'te' }));
    return { text: 'సరే, ఇకపై తెలుగులో మాట్లాడతాను.' };
  }
  if (/\bhindi\b|हिंदी|हिन्दी|హిందీ/i.test(text)) {
    prefs.set((p) => ({ ...p, lang: 'hi' }));
    return { text: 'ठीक है, अब मैं हिंदी में बात करूँगा।' };
  }
  if (/\benglish\b|ఇంగ్లీష్|अंग्रेज़ी|अंग्रेजी/i.test(text)) {
    prefs.set((p) => ({ ...p, lang: 'en' }));
    return { text: 'Sure, English from now on.' };
  }
  if (/\b(dark|night) (mode|theme|look)\b/i.test(text)) {
    prefs.set((p) => ({ ...p, theme: 'night' }));
    return { text: say('Night look is on.', 'రాత్రి రూపం ఆన్ చేశాను.', 'रात का रूप चालू है।') };
  }
  if (/\b(light|day|dawn) (mode|theme|look)\b/i.test(text)) {
    prefs.set((p) => ({ ...p, theme: 'day' }));
    return { text: say('Dawn look is on.', 'ఉదయం రూపం ఆన్ చేశాను.', 'भोर का रूप चालू है।') };
  }
  if (/\b(big(ger)? (text|letters)|easy reading)\b|పెద్ద అక్షరాలు|बड़े अक्षर/i.test(text)) {
    prefs.set((p) => ({ ...p, elder: true }));
    return { text: say('Easy reading is on: bigger text, stronger contrast.', 'సులభ పఠనం ఆన్ చేశాను.', 'आसान पढ़ाई चालू है।') };
  }

  const emergency = (): Reply => ({
      text: say(
        'I can call volunteers to you. Choose what you need and send it.',
        'సేవకులను పిలుస్తాను. మీకు కావలసిన సహాయం ఎంచుకుని పంపండి.',
        'मैं स्वयंसेवकों को बुला सकता हूँ। ज़रूरत चुनें और भेजें।',
      ),
      sos: true,
  });
  if (RE.sos.test(text)) return emergency();

  if (RE.cancel.test(text)) {
    return {
      text: say('You can cancel it under My passes.', 'నా పాస్‌లలో రద్దు చేయవచ్చు.', 'आप इसे मेरे पास में रद्द कर सकते हैं।'),
      go: '/pilgrim/passes',
      button: t('passes'),
    };
  }

  if (RE.book.test(text) && !/\bmy booking\b/i.test(text)) {
    const type = typeIn(text);
    const day = dayIn(text);
    const hour = day ? hourIn(text) : undefined;
    const count = countIn(text);
    if (day && dateKey(day) > dateKey(addDays(new Date(), BOOKING_DAYS - 1))) {
      return {
        text: say(
          `Booking is open for the next ${BOOKING_DAYS} days. Pick a day from the calendar.`,
          `రాబోయే ${BOOKING_DAYS} రోజులకు మాత్రమే బుకింగ్ తెరిచి ఉంది. క్యాలెండర్ నుండి ఒక రోజు ఎంచుకోండి.`,
          `बुकिंग अगले ${BOOKING_DAYS} दिनों के लिए खुली है। कैलेंडर से एक दिन चुनें।`,
        ),
        go: `/pilgrim/book?type=${type}`,
      };
    }
    const query = new URLSearchParams({
      type,
      ...(day ? { date: dateKey(day) } : {}),
      ...(hour !== undefined ? { hour: String(hour) } : {}),
      ...(count ? { count: String(count) } : {}),
    });
    const chosen = [t(type), day && formatDay(lang, day), hour !== undefined && formatHour(lang, hour), count && t('pilgrimsCount', { n: count })]
      .filter(Boolean)
      .join(', ');
    return {
      text: say(`Booking: ${chosen}.`, `బుకింగ్: ${chosen}.`, `बुकिंग: ${chosen}।`),
      go: `/pilgrim/book?${query}`,
      button: isQuestion(text) ? t('book') : undefined,
    };
  }

  if (RE.mine.test(text)) {
    const b = me && nextBooking(me.id);
    if (!b) {
      return { text: t('noPass') + '. ' + t('noPassSub'), go: '/pilgrim/book', button: t('book') };
    }
    const j = journey(b, Date.now(), settings);
    const detail =
      b.status === 'checkedIn'
        ? `${t(`st${j.stage}` as Key)}. ${j.stage < 6 ? t('darshanIn', { t: formatDuration(lang, j.left) }) + '. ' : ''}${t(`g${j.stage}` as Key)}`
        : `${t('yourSlot', { when: `${formatDay(lang, parseKey(b.date))}, ${formatHour(lang, b.hour)}` })}. ${t('reportBy', { t: formatTime(lang, reportTime(b)) })}.`;
    return { text: `${t(b.type)}, ${b.code}. ${detail} ${t('compartment', { n: b.compartment })}.`, go: '/pilgrim/passes', button: t('showPass') };
  }

  if (RE.wait.test(text)) {
    const day = dayIn(text);
    if (day && dateKey(day) !== dateKey(new Date())) {
      const key = dateKey(day);
      const hour = calmestHour(key) ?? 6;
      return {
        text: `${formatDay(lang, day)}. ${t('calmest', { t: formatHour(lang, hour) })}. ${t('expectedWait')}: ${formatDuration(lang, waitMinutes('ssd', key, hour, settings))} (${t('ssd')}).`,
        go: `/pilgrim/book?type=ssd&date=${key}`,
        button: t('book'),
      };
    }
    const lines = TYPES.map((type) => `${t(type)}: ${formatDuration(lang, waitNow(type, Date.now(), settings))}`);
    return { text: `${t('waitTimes')}.\n${lines.join('\n')}`, go: '/pilgrim/queue', button: t('queue') };
  }

  const faq = FAQ.find(([re]) => re.test(text));
  // a long question usually asks more than one of the short answers below covers
  const wordy = isQuestion(text) && text.trim().split(/\s+/).length > 6;
  if (faq) return { text: say(...faq[1]), go: faq[2], button: faq[2] ? t('book') : undefined, open: true };

  if (RE.dress.test(text)) {
    return {
      text: say(
        'Traditional dress is expected: a dhoti or pyjama with an upper cloth for men, a saree, half-saree or churidar with dupatta for women. Please confirm the current rule on the official TTD website.',
        'సంప్రదాయ దుస్తులు ధరించాలి: పురుషులకు ధోతి లేదా పైజామా, ఉత్తరీయం; స్త్రీలకు చీర, లంగా ఓణీ లేదా దుపట్టాతో చుడీదార్. తాజా నియమాన్ని TTD అధికారిక వెబ్‌సైట్‌లో నిర్ధారించుకోండి.',
        'पारंपरिक पोशाक पहनें: पुरुष धोती या पायजामा और अंगवस्त्र; महिलाएँ साड़ी, हाफ़-साड़ी या दुपट्टे के साथ चूड़ीदार। ताज़ा नियम टीटीडी की आधिकारिक वेबसाइट पर जाँच लें।',
      ),
      open: true,
    };
  }

  if (RE.phone.test(text)) {
    return {
      text: say(
        'Phones, cameras, bags and footwear are not allowed inside the temple. Leave them at the deposit counters near the queue entrance.',
        'ఫోన్లు, కెమెరాలు, బ్యాగులు, పాదరక్షలు ఆలయంలోకి అనుమతించబడవు. క్యూ ప్రవేశం వద్ద కౌంటర్లలో ఉంచండి.',
        'फ़ोन, कैमरा, बैग और जूते-चप्पल मंदिर के अंदर नहीं ले जा सकते। कतार के प्रवेश पर काउंटर में जमा करें।',
      ),
      open: true,
    };
  }

  const place = PLACES.find(([re]) => re.test(text))?.[1];
  if (place || RE.map.test(text)) {
    const name = place ? t(`z_${place}` as Key) : '';
    return {
      text: place
        ? say(`The ${name} is marked on the temple map.`, `ఆలయ మ్యాప్‌లో ఇది గుర్తించి ఉంది: ${name}.`, `${name} मंदिर के नक्शे पर दिखाया गया है।`)
        : say('The temple map shows every place and how busy it is.', 'ఆలయ మ్యాప్‌లో ప్రతి చోటు, అక్కడి రద్దీ కనిపిస్తాయి.', 'मंदिर के नक्शे पर हर जगह और वहाँ की भीड़ दिखती है।'),
      go: place ? `/pilgrim/map?to=${place}` : '/pilgrim/map',
      button: isQuestion(text) ? t('map') : undefined,
      open: wordy,
    };
  }

  if (RE.family.test(text)) {
    return { text: t('familySub'), go: '/pilgrim/family', button: t('family'), open: wordy };
  }
  if (RE.plan.test(text)) {
    return { text: t('planSub'), go: '/pilgrim/plan', button: t('plan'), open: wordy };
  }
  if (RE.thanks.test(text)) return { text: say('Govinda! Have a peaceful darshan.', 'గోవిందా! మీ దర్శనం ప్రశాంతంగా జరగాలి.', 'गोविंदा! आपका दर्शन मंगलमय हो।') };
  if (RE.help.test(text)) return emergency();
  if (RE.hello.test(text)) {
    return {
      text: say(
        `Govinda! The Sarva Darshan wait is about ${formatDuration(lang, waitNow('ssd', Date.now(), settings))} right now. Ask me to book, show your pass or find a place.`,
        `గోవిందా! ప్రస్తుతం సర్వ దర్శనం వేచి సమయం సుమారు ${formatDuration(lang, waitNow('ssd', Date.now(), settings))}. బుక్ చేయమని, పాస్ చూపించమని, దారి చెప్పమని అడగండి.`,
        `गोविंदा! अभी सर्व दर्शन की प्रतीक्षा लगभग ${formatDuration(lang, waitNow('ssd', Date.now(), settings))} है। बुक करने, पास देखने या रास्ता पूछने को कहें।`,
      ),
    };
  }

  return {
    text: say(
      'I can help with waiting times, booking, your pass, directions, family and emergencies. Try "Book darshan for tomorrow".',
      'వేచి సమయాలు, బుకింగ్, మీ పాస్, దారి, కుటుంబం, అత్యవసర సహాయం గురించి అడగవచ్చు. "రేపటికి దర్శనం బుక్ చేయి" అని ప్రయత్నించండి.',
      'प्रतीक्षा समय, बुकिंग, पास, रास्ता, परिवार और आपातकाल में मदद कर सकता हूँ। "कल के लिए दर्शन बुक करो" कहकर देखें।',
    ),
    open: true,
  };
}

export const ADMIN_EXAMPLES: Record<Lang, string[]> = {
  en: ['How many pilgrims are waiting?', 'Open one more gate', 'Festival mode on', 'Show open alerts', 'Broadcast Water is available at every gate'],
  te: ['ఎంత మంది భక్తులు వేచి ఉన్నారు?', 'ఇంకో గేట్ తెరవండి', 'పండుగ మోడ్ ఆన్', 'హెచ్చరికలు చూపు', 'ప్రకటించు: ప్రతి గేట్ వద్ద నీరు ఉంది'],
  hi: ['कितने श्रद्धालु इंतज़ार में हैं?', 'एक और गेट खोलें', 'उत्सव मोड चालू', 'अलर्ट दिखाओ', 'घोषणा: हर गेट पर पानी उपलब्ध है'],
};

export const EXAMPLES: Record<Lang, string[]> = {
  en: ['Book darshan for tomorrow', 'How long is the wait?', 'Show my pass', 'Where is the laddu counter?', 'What should I wear?'],
  te: ['రేపటికి దర్శనం బుక్ చేయి', 'ఎంతసేపు వేచి ఉండాలి?', 'నా పాస్ చూపించు', 'లడ్డూ కౌంటర్ ఎక్కడ?'],
  hi: ['कल के लिए दर्शन बुक करो', 'कितनी देर लगेगी?', 'मेरा पास दिखाओ', 'लड्डू काउंटर कहाँ है?'],
};
