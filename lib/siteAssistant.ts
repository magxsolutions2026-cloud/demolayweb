import { LODGE_ADDRESS, googleMapsLodgeUrl, googleStreetViewOpenUrl } from '@/lib/lodgeLocation';

export type SiteAssistantAction =
  | { kind: 'join'; label: string }
  | { kind: 'navigate'; label: string; href: string }
  | { kind: 'external'; label: string; href: string };

export type SiteAssistantReply = {
  title: string;
  paragraphs: string[];
  bullets?: string[];
  actions?: SiteAssistantAction[];
  suggestedPrompts?: string[];
};

type KnowledgeEntry = SiteAssistantReply & {
  id: string;
  keywords: string[];
};

const CONTACT_EMAIL = 'tdlpscdemolay@gmail.com' as const;

const JOIN_ACTION: SiteAssistantAction = { kind: 'join', label: 'Open Join Us' };
const ABOUT_ACTION: SiteAssistantAction = { kind: 'navigate', label: 'About the chapter', href: '/about' };
const EVENTS_ACTION: SiteAssistantAction = { kind: 'navigate', label: 'View events', href: '/events' };
const NEWS_ACTION: SiteAssistantAction = { kind: 'navigate', label: 'Read news', href: '/news' };
const OFFICERS_ACTION: SiteAssistantAction = { kind: 'navigate', label: 'Meet the officers', href: '/officers' };
const CONTACT_ACTION: SiteAssistantAction = { kind: 'navigate', label: 'Contact the chapter', href: '/contact' };
const SHOP_ACTION: SiteAssistantAction = { kind: 'navigate', label: 'See fundraisers', href: '/#shop' };
const FEED_ACTION: SiteAssistantAction = { kind: 'navigate', label: 'See the chapter feed', href: '/#feed' };
const MAPS_ACTION: SiteAssistantAction = { kind: 'external', label: 'Open Google Maps', href: googleMapsLodgeUrl };
const STREET_VIEW_ACTION: SiteAssistantAction = {
  kind: 'external',
  label: 'Open Street View',
  href: googleStreetViewOpenUrl,
};

export const SITE_ASSISTANT_STARTERS = [
  'What is DeMolay?',
  'How do I join?',
  'Who was Jacques DeMolay?',
  'Where is the lodge?',
] as const;

const WELCOME_REPLY: SiteAssistantReply = {
  title: 'Welcome to T. De Leon Chapter No. 47',
  paragraphs: [
    'I am the public website guide for the chapter. I can help you understand DeMolay, the chapter, joining, events, news, fundraising campaigns, the Seven Cardinal Virtues, and how to visit or contact the lodge.',
    'If you are a prospective member, parent, supporter, or guest, ask naturally and I will keep the answer clear and grounded in the public site.',
  ],
  actions: [JOIN_ACTION, EVENTS_ACTION, CONTACT_ACTION],
  suggestedPrompts: [...SITE_ASSISTANT_STARTERS],
};

const FALLBACK_REPLY: SiteAssistantReply = {
  title: 'I can help with the public side of the chapter',
  paragraphs: [
    'I can best help with DeMolay, T. De Leon Chapter No. 47, how to join, lodge location, chapter history, events, news, fundraising campaigns, officers, and virtues.',
    'If your question is broader, try asking it in a simpler way and I will guide you to the closest section of the website.',
  ],
  actions: [FEED_ACTION, JOIN_ACTION, CONTACT_ACTION],
  suggestedPrompts: ['Tell me about the chapter', 'What events do you have?', 'How can supporters help?', 'How do I contact the chapter?'],
};

const KNOWLEDGE_ENTRIES: KnowledgeEntry[] = [
  {
    id: 'site-guide',
    title: 'How I can help',
    keywords: ['what can you do', 'what can i ask', 'help me', 'website', 'site', 'who are you', 'where should i start'],
    paragraphs: [
      'This website is the public home of T. De Leon Chapter No. 47, Order of DeMolay. I can guide you through the chapter feed, public routes, joining, chapter background, virtues, events, news, campaigns, and contact details.',
      'If you want the fastest starting point, the landing page highlights the chapter identity, current feed, Seven Cardinal Virtues, and lodge location.',
    ],
    actions: [FEED_ACTION, JOIN_ACTION, CONTACT_ACTION],
    suggestedPrompts: ['What is DeMolay?', 'Tell me about the chapter', 'Where is the lodge?', 'How do I join?'],
  },
  {
    id: 'demolay',
    title: 'What DeMolay is',
    keywords: ['what is demolay', 'demolay', 'youth organization', 'ages 12 17', 'leadership organization', 'brotherhood'],
    paragraphs: [
      'DeMolay International is a leadership and character organization for young men, founded in 1919 in Kansas City, Missouri, USA. Members meet in local groups called chapters, and DeMolay chapters exist in many countries, including the Philippines.',
      'Members learn to run meetings, speak in public, plan events, manage money and lead service projects, all guided by the Seven Cardinal Virtues. Young men practice leadership by actually holding chapter offices.',
      'T. De Leon Chapter No. 47 accepts petitioners ages 12 to 17.',
    ],
    bullets: ['Brotherhood', 'Leadership', 'Character', 'Service'],
    actions: [ABOUT_ACTION, JOIN_ACTION, OFFICERS_ACTION],
    suggestedPrompts: ['What are the Seven Cardinal Virtues?', 'How do I join?', 'Tell me about the chapter', 'Is this good for parents to know?'],
  },
  {
    id: 'chapter',
    title: 'About T. De Leon Chapter No. 47',
    keywords: ['t de leon', 't deleon', 'chapter no 47', 'tell me about the chapter', 'your chapter', 'ilagan', 'isabela chapter'],
    paragraphs: [
      'T. De Leon Chapter No. 47 is a DeMolay chapter in Ilagan City, Isabela, Philippines. It was established on September 21, 1986 and is sponsored by Isabela Masonic Lodge No. 60 of Free and Accepted Masons.',
      'The chapter meets at the Isabela Masonic Lodge No. 60 on Rizal Street, Ilagan City. Its motto is “Timeless Devotion, Lasting Camaraderie.” A new set of officers is installed every year.',
      'Chapter life includes regular meetings and degree work, service projects in Ilagan, and fundraising drives that support chapter programs. Initiated members of the chapter are called Sir Knights.',
    ],
    actions: [ABOUT_ACTION, OFFICERS_ACTION, FEED_ACTION],
    suggestedPrompts: ['What is DeMolay?', 'What is your chapter history?', 'Where is the lodge?', 'How can I join?'],
  },
  {
    id: 'join',
    title: 'How to join',
    keywords: ['join', 'membership', 'apply', 'petition', 'become a member', 'how do i join', 'join us'],
    paragraphs: [
      'The chapter accepts petitioners ages 12 to 17. You do not need a Mason in your family to join.',
      'Steps: 1) Send a petition with the Join Us form on this website. 2) The chapter reviews it; once approved, a parent or guardian consent form is emailed to you. 3) You are initiated by receiving the Initiatory and DeMolay Degrees in a chapter ceremony. 4) After initiation you are a full member, called a Sir Knight in this chapter.',
      'Families with questions before petitioning can email the chapter from the Contact page.',
    ],
    actions: [JOIN_ACTION, CONTACT_ACTION],
    suggestedPrompts: ['What is DeMolay?', 'Is this for parents too?', 'Where is the lodge?', 'Tell me about the chapter'],
  },
  {
    id: 'parents',
    title: 'For parents and families',
    keywords: ['parent', 'parents', 'family', 'families', 'my son', 'benefits', 'is this good', 'safe'],
    paragraphs: [
      'For parents, the website frames DeMolay as a youth leadership and character-building organization. The emphasis is on brotherhood, responsibility, service, discipline, leadership growth, and strong values.',
      'A helpful next step for families is to learn what DeMolay is, review the chapter background, and use the Join Us or contact options for membership questions.',
    ],
    actions: [JOIN_ACTION, ABOUT_ACTION, CONTACT_ACTION],
    suggestedPrompts: ['What is DeMolay?', 'How do I join?', 'What are the Seven Cardinal Virtues?', 'Where is the lodge?'],
  },
  {
    id: 'virtues',
    title: 'The Seven Cardinal Virtues',
    keywords: ['virtues', 'seven cardinal virtues', 'values', 'filial love', 'courtesy', 'patriotism', 'fidelity'],
    paragraphs: [
      'The landing page highlights the Seven Cardinal Virtues of DeMolay as the moral foundation of chapter life. They are presented as principles to live in thought, word, and deed.',
    ],
    bullets: [
      'Filial Love: love and respect for parents.',
      'Reverence for Sacred Things: faith and respect for spiritual belief.',
      'Courtesy: kindness and respect toward others.',
      'Comradeship: faithful friendship and brotherhood.',
      'Fidelity: loyalty to values, duty, and country.',
      'Cleanness: purity in thought, word, and action.',
      'Patriotism: honoring and serving one’s country well.',
    ],
    actions: [ABOUT_ACTION, JOIN_ACTION],
    suggestedPrompts: ['What is DeMolay?', 'Tell me about the chapter', 'How do I join?', 'What is your chapter history?'],
  },
  {
    id: 'events',
    title: 'Events and calendar',
    keywords: ['events', 'event', 'calendar', 'schedule', 'degree', 'service project', 'activities'],
    paragraphs: [
      'The public site has a dedicated Events page for chapter activities, degrees, and service projects. The landing page chapter feed also surfaces event highlights alongside news and campaigns.',
      'If you want the most direct route for public event browsing, the Events page is the clearest destination.',
    ],
    actions: [EVENTS_ACTION, FEED_ACTION],
    suggestedPrompts: ['Do you have news too?', 'How can I stay updated?', 'Where is the lodge?', 'Tell me about the chapter'],
  },
  {
    id: 'news',
    title: 'News and announcements',
    keywords: ['news', 'announcement', 'announcements', 'stories', 'updates', 'bulletin'],
    paragraphs: [
      'The website includes a News & Announcements page and also features updates inside the landing-page chapter feed. This is where visitors can follow public chapter stories, announcements, and recent updates.',
      'If someone asks what is happening now, the chapter feed and the news page are the best public sources on the site.',
    ],
    actions: [NEWS_ACTION, FEED_ACTION],
    suggestedPrompts: ['What events do you have?', 'Do you have fundraisers?', 'How can I stay updated?', 'Tell me about the chapter'],
  },
  {
    id: 'campaigns',
    title: 'Fundraisers and merch',
    keywords: ['campaign', 'campaigns', 'fundraiser', 'fundraising', 'support', 'donate', 'shirt', 'tshirt', 'merch', 'buy', 'order', 'order now', 'product', 'shop'],
    paragraphs: [
      'When the chapter runs a fundraiser, it appears in the "Support the chapter" section of the home page with every item for sale, such as shirts, food or other merch.',
      'Open the drive, pick your items and options, and place an order. You get a reference code by email; pay any chapter officer in cash or GCash and show the code to claim your items.',
    ],
    actions: [SHOP_ACTION, CONTACT_ACTION],
    suggestedPrompts: ['What events do you have?', 'How can supporters help?', 'Where is the lodge?', 'How do I contact the chapter?'],
  },
  {
    id: 'location',
    title: 'Lodge location and contact',
    keywords: ['where', 'location', 'address', 'lodge', 'map', 'street view', 'visit', 'contact', 'email', 'phone', 'reach'],
    paragraphs: [
      `The public lodge location shown on the site is ${LODGE_ADDRESS}. The contact page lists ${CONTACT_EMAIL} for chapter inquiries and also provides direct links for maps and Street View.`,
      'Visitors can use Google Maps, Street View, or the contact page depending on whether they want directions, a visual reference, or a direct inquiry.',
    ],
    actions: [CONTACT_ACTION, MAPS_ACTION, STREET_VIEW_ACTION],
    suggestedPrompts: ['How do I join?', 'Tell me about the chapter', 'What events do you have?', 'How can I stay updated?'],
  },
  {
    id: 'officers',
    title: 'Chapter officers',
    keywords: ['officer', 'officers', 'leaders', 'leadership team', 'chapter officers'],
    paragraphs: [
      'A DeMolay chapter is led by its own young members. The top officer is the Master Councilor, assisted by the Senior Councilor and Junior Councilor. Other offices include Senior and Junior Deacon, Senior and Junior Steward, Orator, Almoner, Chaplain, Marshal, Standard Bearer, Sentinel, Scribe, Treasurer and the seven Preceptors.',
      'Officers are elected or appointed for a term and installed in a public ceremony. The current officers of T. De Leon Chapter No. 47 are listed on the Officers page.',
    ],
    actions: [OFFICERS_ACTION, ABOUT_ACTION],
    suggestedPrompts: ['Tell me about the chapter', 'What is DeMolay?', 'How do I join?', 'Where is the lodge?'],
  },
  {
    id: 'history',
    title: 'Chapter history',
    keywords: ['chapter history', 'history', 'established', 'chartered', '1985', '1986', 'teodoro', 'ogyidio', 'why is it called t de leon', 'when was the chapter', 'first master councilor', 'angangan'],
    paragraphs: [
      'According to chapter notes presented on the site, the chapter was sponsored in 1985 in Ilagan, Isabela through the generosity of Dr. Ogyidio De Leon.',
      'The chapter was named in honor of his late father, Teodoro De Leon.',
      'The chapter notes also say the chapter was established on September 21, 1986, following the first public installation period in 1986.',
      'The first Master Councilor of T. De Leon Chapter No. 47 was Jhon C. Angangan.',
    ],
    actions: [ABOUT_ACTION, CONTACT_ACTION],
    suggestedPrompts: ['Tell me about the chapter', 'What is DeMolay?', 'How do I join?', 'Where is the lodge?'],
  },
  {
    id: 'founding',
    title: 'How DeMolay began',
    keywords: ['who founded', 'who started', 'how did demolay', 'founder', 'founded', 'frank land', 'frank s land', 'dad land', 'origin', 'started', 'begin', 'began', '1919', 'kansas city', 'louis lower'],
    paragraphs: [
      'DeMolay was founded in 1919 in Kansas City, Missouri by Frank S. Land, a Freemason and civic leader. He mentored Louis G. Lower, a young man who had lost his father, and Louis invited eight friends to meet. Those nine young men were the first DeMolays.',
      'Frank Land became known to members as “Dad” Land, and adult advisors in DeMolay are still called “Dad” today. The organization grew quickly and spread to chapters around the world.',
    ],
    actions: [ABOUT_ACTION, JOIN_ACTION],
    suggestedPrompts: ['Who was Jacques DeMolay?', 'What are the Seven Cardinal Virtues?', 'How do I join?', 'Tell me about the chapter'],
  },
  {
    id: 'jacques-demolay',
    title: 'Who Jacques DeMolay was',
    keywords: ['jacques', 'jacques demolay', 'jacques de molay', 'named after', 'knights templar', 'templar', 'why demolay', 'grand master'],
    paragraphs: [
      'The order is named after Jacques DeMolay, the last Grand Master of the Knights Templar. He was imprisoned for years and executed in Paris in 1314 after refusing to betray his friends and his principles.',
      'DeMolay honors him as an example of loyalty, courage and keeping faith with one’s comrades, which is why fidelity and comradeship are among the Seven Cardinal Virtues.',
    ],
    actions: [ABOUT_ACTION],
    suggestedPrompts: ['How did DeMolay begin?', 'What are the Seven Cardinal Virtues?', 'What is DeMolay?', 'How do I join?'],
  },
  {
    id: 'degrees',
    title: 'Degrees and ceremonies',
    keywords: ['degree', 'degrees', 'initiation', 'initiatory', 'demolay degree', 'ceremony', 'ritual', 'installation', 'initiated'],
    paragraphs: [
      'A new member becomes a DeMolay by receiving two degrees: the Initiatory Degree and the DeMolay Degree. They are ceremonies that teach the order’s lessons and the Seven Cardinal Virtues, performed by the chapter’s officers.',
      'Chapters also hold public installations, where new officers are seated for their term. Parents, friends and guests are welcome at public ceremonies.',
    ],
    actions: [EVENTS_ACTION, JOIN_ACTION],
    suggestedPrompts: ['How do I join?', 'Who are the officers?', 'What are the Seven Cardinal Virtues?', 'What events do you have?'],
  },
  {
    id: 'masonic',
    title: 'DeMolay and the Masons',
    keywords: ['mason', 'masons', 'masonic', 'freemason', 'freemasonry', 'lodge sponsor', 'sponsor', 'sponsored', 'secret society', 'religion', 'religious'],
    paragraphs: [
      'DeMolay is sponsored and supported by Masonic bodies, but it is its own youth organization. Members do not need a Mason in the family, and joining DeMolay does not make anyone a Mason.',
      'T. De Leon Chapter No. 47 is sponsored by Isabela Masonic Lodge No. 60 of Free and Accepted Masons. DeMolay asks members to believe in a Supreme Being and respects every member’s own religion.',
    ],
    actions: [ABOUT_ACTION, CONTACT_ACTION],
    suggestedPrompts: ['What is DeMolay?', 'Who are the chapter advisors?', 'How do I join?', 'Is this good for parents to know?'],
  },
  {
    id: 'advisors',
    title: 'Adult advisors',
    keywords: ['advisor', 'advisors', 'adviser', 'advisory council', 'chapter dad', 'dad', 'adult', 'supervision', 'mentor'],
    paragraphs: [
      'Every DeMolay chapter has an Advisory Council of adult volunteers who guide and supervise the young men. Members call their advisors “Dad,” a tradition from founder Frank “Dad” Land.',
      'The young men run their own meetings and projects, while the advisors mentor them and make sure activities are safe and well organized.',
    ],
    actions: [CONTACT_ACTION, ABOUT_ACTION],
    suggestedPrompts: ['Is this good for parents to know?', 'Who are the officers?', 'How do I join?', 'Where is the lodge?'],
  },
  {
    id: 'sir-knight',
    title: 'Sir Knights and petitioners',
    keywords: ['sir knight', 'sir knights', 'knight', 'knighthood', 'petitioner', 'petitioners', 'member title', 'brother'],
    paragraphs: [
      'In T. De Leon Chapter No. 47, a young man who has sent a petition and been approved is a petitioner. Once he is initiated through the Initiatory and DeMolay Degrees, he becomes a full member and is called a Sir Knight.',
      'DeMolay International also has an Order of Knighthood for older members. Ask the chapter for details on advanced programs.',
    ],
    actions: [JOIN_ACTION, OFFICERS_ACTION],
    suggestedPrompts: ['How do I join?', 'What are the degrees?', 'Who are the officers?', 'What is DeMolay?'],
  },
  {
    id: 'awards-alumni',
    title: 'Awards and famous DeMolays',
    keywords: ['famous demolay', 'famous members', 'famous', 'alumni', 'senior demolay', 'hall of fame', 'walt disney', 'john wayne', 'cronkite', 'chevalier', 'legion of honor', 'award', 'awards'],
    paragraphs: [
      'Well-known DeMolay alumni include Walt Disney, actor John Wayne and news anchor Walter Cronkite. Members who reach adulthood become Senior DeMolays.',
      'DeMolay recognizes service with honors such as the Degree of Chevalier for active members and the Legion of Honor for outstanding adults.',
    ],
    actions: [ABOUT_ACTION],
    suggestedPrompts: ['How did DeMolay begin?', 'What is DeMolay?', 'How do I join?', 'Tell me about the chapter'],
  },
  {
    id: 'website-credit',
    title: 'Who built this website',
    keywords: ['who made', 'who built', 'who created', 'who developed', 'developer', 'website by', 'made this website', 'built this site', 'guillermo', 'mark angelo'],
    paragraphs: [
      'This website and the chapter’s admin system were built and are maintained by Mark Angelo H. Guillermo, a brother of the chapter and its Chapter Systems Developer.',
    ],
    actions: [ABOUT_ACTION, CONTACT_ACTION],
    suggestedPrompts: ['Tell me about the chapter', 'What is DeMolay?', 'How do I join?', 'Who are the officers?'],
  },
  {
    id: 'updates',
    title: 'Staying updated',
    keywords: ['newsletter', 'subscribe', 'updates', 'stay updated', 'milestones', 'email updates'],
    paragraphs: [
      'Chapter announcements are posted on the News page, and meetings, ceremonies and service projects appear on the Events calendar.',
      'For a direct question, the Contact page has the chapter email.',
    ],
    actions: [NEWS_ACTION, EVENTS_ACTION, CONTACT_ACTION],
    suggestedPrompts: ['What events do you have?', 'Do you have news too?', 'How do I contact the chapter?', 'How do I join?'],
  },
];

function normalizeInput(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function keywordScore(question: string, keyword: string): number {
  if (!question.includes(keyword)) return 0;
  return keyword.includes(' ') ? 3 : 1;
}

function dedupeActions(actions: SiteAssistantAction[]): SiteAssistantAction[] {
  const seen = new Set<string>();
  return actions.filter((action) => {
    const key = `${action.kind}:${action.label}:${'href' in action ? action.href : ''}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function dedupePrompts(prompts: string[]): string[] {
  const seen = new Set<string>();
  return prompts.filter((prompt) => {
    const key = prompt.toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/** The guide's public knowledge as plain text, used to ground the AI replies (see lib/siteAssistantAi.ts). */
export function siteAssistantKnowledgeText(): string {
  return KNOWLEDGE_ENTRIES.map((entry) =>
    [`## ${entry.title}`, ...entry.paragraphs, ...(entry.bullets || []).map((bullet) => `- ${bullet}`)].join('\n'),
  ).join('\n\n');
}

export function createWelcomeReply(): SiteAssistantReply {
  return WELCOME_REPLY;
}

export function resolveSiteAssistantReply(input: string): SiteAssistantReply {
  const question = normalizeInput(input);
  if (!question) return WELCOME_REPLY;

  if (['hi', 'hello', 'hey', 'good morning', 'good afternoon', 'good evening'].includes(question)) {
    return WELCOME_REPLY;
  }

  const ranked = KNOWLEDGE_ENTRIES
    .map((entry) => ({
      entry,
      score: entry.keywords.reduce((total, keyword) => total + keywordScore(question, keyword), 0),
    }))
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score);

  if (ranked.length === 0) return FALLBACK_REPLY;

  const primary = ranked[0];
  const related = ranked[1];
  const combineRelated = related && related.score >= 3 && related.score >= primary.score - 1;
  const selected = combineRelated ? [primary.entry, related.entry] : [primary.entry];

  return {
    title: primary.entry.title,
    paragraphs: selected.flatMap((entry) => entry.paragraphs),
    bullets: primary.entry.bullets,
    actions: dedupeActions(selected.flatMap((entry) => entry.actions || [])).slice(0, 3),
    suggestedPrompts: dedupePrompts(selected.flatMap((entry) => entry.suggestedPrompts || [])).slice(0, 4),
  };
}
