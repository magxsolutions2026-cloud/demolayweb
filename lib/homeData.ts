import { loadOpenConclaves, withRegisterUrls, type OpenConclaveLink } from '@/lib/conclaves';
import { loadActiveCampaigns, type PublicCampaign } from '@/lib/campaigns';
import { query } from '@/lib/db';
import { parseEventImages } from '@/lib/eventImages';
import { formatSqlDate } from '@/lib/formatDb';

export type HomeEvent = {
  id: number;
  title: string;
  event_date: string;
  event_time: string;
  location: string;
  description?: string;
  category?: string;
  image_urls: string[];
  /** Set when the event is a conclave taking online sign-ups. */
  register_url?: string;
};

export type HomeData = { events: HomeEvent[]; campaigns: PublicCampaign[]; conclaves: OpenConclaveLink[] };

/** Real chapter data for the landing page; each part is empty when the database is unavailable. */
export async function loadHomeData(): Promise<HomeData> {
  const [events, campaigns, openConclaves] = await Promise.all([
    query<Omit<HomeEvent, 'image_urls'> & { image_urls: unknown }>(
      'SELECT id, title, event_date, event_time, location, description, category, image_urls FROM events WHERE event_date >= CURRENT_DATE ORDER BY event_date ASC, id ASC LIMIT 4',
    )
      .then((rows) => rows.map((e) => ({ ...e, event_date: formatSqlDate(e.event_date), image_urls: parseEventImages(e.image_urls) })))
      .catch(() => []),
    loadActiveCampaigns(),
    loadOpenConclaves(),
  ]);
  return { events: withRegisterUrls(events, openConclaves), campaigns, conclaves: openConclaves };
}
