import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { framedBackgroundStyle, parseFramedImage } from '@/lib/imageFraming';
import { ConclaveRegisterButton } from '@/components/site/conclave/ConclaveRegisterButton';
import { isRegistrationOpen, LEVEL_LABEL, loadConclave, onlineDeadlinePassed, registerTarget } from '@/lib/conclaves';

export const dynamic = 'force-dynamic';

type Props = { params: Promise<{ slug: string }>; searchParams?: Promise<Record<string, string | string[] | undefined>> };

async function load(slug: string) {
  try {
    return await loadConclave({ slug });
  } catch (error) {
    console.error('[conclave] load failed:', error);
    return null;
  }
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const conclave = await load((await params).slug);
  if (!conclave) return { title: 'Conclave registration' };
  return { title: `${conclave.name} · Registration`, description: `Register your chapter's delegates for the ${conclave.name}.` };
}

const longDay = (ymd: string) =>
  new Date(`${ymd.slice(0, 10)}T00:00:00`).toLocaleDateString('en-PH', { month: 'long', day: 'numeric', year: 'numeric' });

export default async function ConclavePage({ params, searchParams }: Props) {
  const conclave = await load((await params).slug);
  const autoOpen = (await searchParams)?.register === '1';
  if (!conclave) notFound();

  const open = isRegistrationOpen(conclave);
  // Online sign-up is the early bird; after its date only walk-in at the venue remains.
  const onlineOver = onlineDeadlinePassed(conclave);
  const dates = conclave.end_date !== conclave.start_date ? `${longDay(conclave.start_date)} – ${longDay(conclave.end_date)}` : longDay(conclave.start_date);

  return (
    <main className="relative overflow-hidden pb-20 pt-28 md:pt-36">
      <div className="pointer-events-none absolute -left-40 top-10 h-96 w-96 rounded-full bg-maroon/30 blur-3xl" aria-hidden />
      <div className="home-container relative mx-auto max-w-3xl">
        <p className="font-mono text-[0.65rem] uppercase tracking-[0.24em] text-gold/80">{LEVEL_LABEL[conclave.level]} · Hosted by T. De Leon Chapter No. 47</p>
        <h1 className="mt-3 font-serif text-3xl font-bold leading-tight md:text-5xl">{conclave.name}</h1>
        <p className="mt-3 text-foreground/70">
          {dates}
          {conclave.venue ? ` · ${conclave.venue}` : ''}
        </p>

        <div className="mt-6 grid gap-3 sm:grid-cols-2">
          <div className={`glass rounded-2xl p-4 ${onlineOver ? 'opacity-60' : 'ring-1 ring-gold/60'}`}>
            <p className="font-mono text-[0.65rem] uppercase tracking-[0.2em] text-gold/80">Early bird · online sign-up</p>
            <p className={`mt-1 text-2xl font-bold ${onlineOver ? 'line-through decoration-gold/60' : ''}`}>₱{conclave.early_bird_fee.toLocaleString('en-PH')}</p>
            <p className="text-xs text-foreground/60">
              per delegate
              {conclave.early_bird_until ? (onlineOver ? `, ended ${longDay(conclave.early_bird_until)}` : `, until ${longDay(conclave.early_bird_until)}`) : ''}
            </p>
          </div>
          <div className={`glass rounded-2xl p-4 ${onlineOver ? 'ring-1 ring-gold/60' : 'opacity-80'}`}>
            <p className="font-mono text-[0.65rem] uppercase tracking-[0.2em] text-gold/80">Walk-in · at the venue</p>
            <p className="mt-1 text-2xl font-bold">₱{conclave.walk_in_fee.toLocaleString('en-PH')}</p>
            <p className="text-xs text-foreground/60">per delegate, register and pay on the day</p>
          </div>
        </div>

        {conclave.image_urls.length ? (
          <div className="mt-8 grid gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element -- admin-uploaded poster from storage */}
            <img src={parseFramedImage(conclave.image_urls[0]).src} alt={`${conclave.name} poster`} className="w-full rounded-3xl object-cover ring-1 ring-gold/25" />
            {conclave.image_urls.length > 1 ? (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {conclave.image_urls.slice(1).map((url, i) => (
                  <a
                    key={url}
                    href={parseFramedImage(url).src}
                    target="_blank"
                    rel="noreferrer"
                    aria-label={`${conclave.name} photo ${i + 2}`}
                    className="block aspect-[4/3] overflow-hidden rounded-2xl bg-black/40 bg-cover bg-center ring-1 ring-white/10"
                    style={framedBackgroundStyle(url)}
                  />
                ))}
              </div>
            ) : null}
          </div>
        ) : null}

        {conclave.notes ? <p className="mt-6 whitespace-pre-line text-sm text-foreground/75">{conclave.notes}</p> : null}

        {open ? (
          <div className="glass mt-8 flex flex-col items-start gap-4 rounded-3xl p-6 sm:flex-row sm:items-center sm:justify-between md:p-8">
            <div>
              <p className="font-serif text-2xl font-bold">Online registration is open.</p>
              <p className="mt-1 text-sm text-foreground/60">
                Register your whole chapter or just yourself at the early bird rate
                {conclave.early_bird_until ? `, until ${longDay(conclave.early_bird_until)}` : ''}.
              </p>
            </div>
            <ConclaveRegisterButton target={registerTarget(conclave)} autoOpen={autoOpen} />
          </div>
        ) : (
          <div className="glass mt-8 rounded-3xl px-6 py-12 text-center">
            <p className="font-serif text-2xl font-bold">Online registration is closed.</p>
            <p className="mt-2 text-foreground/60">Walk-in delegates can still register at the venue.</p>
          </div>
        )}
      </div>
    </main>
  );
}
