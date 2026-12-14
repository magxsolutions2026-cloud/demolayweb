import { cleanImageUrls, parseImageUrls } from '@/lib/imageUrls';

/** Most photos one event can carry (same as conclaves). */
export const MAX_EVENT_IMAGES = 6;

/** Image URLs from an admin request: uploaded http(s) links only. */
export const cleanEventImages = (value: unknown) =>
  cleanImageUrls(value, MAX_EVENT_IMAGES).filter((u) => /^https?:\/\//i.test(u));

/** Image URLs from the events.image_urls JSONB column. */
export const parseEventImages = (value: unknown) => parseImageUrls(value, MAX_EVENT_IMAGES);
