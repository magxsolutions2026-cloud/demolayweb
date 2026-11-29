import Eyebrow from '@/components/site/Eyebrow';
import JoinButton from '@/components/site/home/JoinButton';
import { officerPhotoBackgroundStyle } from '@/lib/officerPhoto';
import { sortOfficersByRank } from '@/lib/officerRank';
import { listOfficersOrderedByName, type OfficerRow } from '@/lib/officersDb';
import { listOutstandingOfficers } from '@/lib/termReport';

/** Cached and refreshed in the background at most once a minute, so navigation is instant. */
export const revalidate = 60;

const ELECTED = ['senior councilor', 'junior councilor'];

async function fetchOutstanding() {
  try {
    return await listOutstandingOfficers();
  } catch {
    return [];
  }
}

async function fetchOfficers() {
  try {
    return await listOfficersOrderedByName();
  } catch {
    return [];
  }
}

const isPosition = (officer: OfficerRow, position: string) => officer.position.trim().toLowerCase() === position;

export default async function OfficersPage() {
  const [current, outstanding] = await Promise.all([fetchOfficers(), fetchOutstanding()]);
  const officers = sortOfficersByRank(current);
  const master = officers.find((o) => isPosition(o, 'master councilor'));
  const elected = officers.filter((o) => ELECTED.some((p) => isPosition(o, p)));
  const others = officers.filter((o) => o !== master && !elected.includes(o));

  return (
    <main className="relative overflow-hidden pb-24 pt-28 md:pt-36">
      <div className="pointer-events-none absolute -left-40 top-10 h-96 w-96 rounded-full bg-maroon/30 blur-3xl" aria-hidden />
      <div className="pointer-events-none absolute -right-40 top-[36rem] h-96 w-96 rounded-full bg-gold/10 blur-3xl" aria-hidden />

      <div className="home-container relative">
        <header className="reveal flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
          <div className="max-w-3xl">
            <Eyebrow>Leadership</Eyebrow>
            <h1 className="font-serif mt-4 text-4xl font-bold leading-[1.05] tracking-tight md:text-6xl">Chapter officers</h1>
            <p className="mt-4 text-lg leading-relaxed text-foreground/65">
              The young men elected and appointed to lead T. De Leon Chapter this term.
            </p>
          </div>
          {officers.length > 0 ? (
            <p className="font-mono text-xs uppercase tracking-[0.2em] text-gold/80">
              {officers.length} officer{officers.length === 1 ? '' : 's'}
            </p>
          ) : null}
        </header>

        {officers.length === 0 ? (
          <div className="glass mt-12 rounded-2xl px-6 py-8">
            <p className="font-serif text-2xl">No officers available yet.</p>
            <p className="mt-2 max-w-xl text-foreground/65">Check back soon. The officer list is updated from the chapter dashboard.</p>
          </div>
        ) : null}

        {master ? (
          <section className="reveal glass mt-14 overflow-hidden rounded-3xl" aria-label="Master Councilor">
            <div className="grid md:grid-cols-[minmax(0,22rem)_1fr]">
              <div
                className="aspect-[4/5] w-full md:aspect-auto md:min-h-[26rem]"
                style={officerPhotoBackgroundStyle(master)}
                role="img"
                aria-label={master.name}
              />
              <div className="flex flex-col justify-center gap-4 p-8 md:p-12">
                <Eyebrow>{master.position}</Eyebrow>
                <h2 className="font-serif text-3xl font-bold leading-tight md:text-5xl">{master.name}</h2>
                <span className="mt-2 h-px w-24 bg-gradient-to-r from-gold to-transparent" aria-hidden />
              </div>
            </div>
          </section>
        ) : null}

        {elected.length > 0 ? (
          <section className="mt-10" aria-label="Elected officers">
            <ul className="grid gap-5 sm:grid-cols-2">
              {elected.map((officer) => (
                <OfficerCard key={officer.id} officer={officer} large />
              ))}
            </ul>
          </section>
        ) : null}

        {others.length > 0 ? (
          <section className="mt-5" aria-label="Officers">
            <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
              {others.map((officer) => (
                <OfficerCard key={officer.id} officer={officer} />
              ))}
            </ul>
          </section>
        ) : null}

        {outstanding.length > 0 ? (
          <section className="mt-24" aria-labelledby="outstanding-heading">
            <div className="reveal">
              <Eyebrow>Hall of honor</Eyebrow>
              <h2 id="outstanding-heading" className="font-serif mt-4 text-3xl font-bold leading-tight md:text-5xl">
                Outstanding officers
              </h2>
              <p className="mt-3 max-w-2xl text-foreground/60">Recognized at the close of each term for exceptional service to the chapter.</p>
            </div>
            <ul className="mt-10 grid gap-5 md:grid-cols-2 xl:grid-cols-3">
              {outstanding.map((o) => (
                <li key={`${o.term}-${o.name}-${o.position}`} className="reveal glass flex gap-4 rounded-3xl p-5">
                  <div
                    className="h-20 w-20 shrink-0 rounded-2xl border border-gold/40"
                    style={officerPhotoBackgroundStyle({ photo_url: o.photo_url })}
                    role="img"
                    aria-label={o.name}
                  />
                  <div className="min-w-0">
                    <p className="font-mono text-[0.62rem] uppercase tracking-[0.2em] text-gold">
                      ★ {o.term} · {o.position}
                    </p>
                    <p className="font-serif mt-1 text-lg font-bold leading-tight">{o.name}</p>
                    {o.citation ? <p className="mt-2 text-sm leading-relaxed text-foreground/65">{o.citation}</p> : null}
                  </div>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        <section className="reveal mt-24 rounded-3xl border border-gold/25 bg-gradient-to-br from-maroon/60 via-[rgba(10,10,10,0.9)] to-[rgba(10,10,10,0.9)] px-8 py-12 text-center md:px-12 md:py-14">
          <h2 className="font-serif text-3xl font-bold md:text-4xl">Want to serve the chapter?</h2>
          <p className="mx-auto mt-4 max-w-lg text-foreground/70">
            Every officer started as a petitioner. Join the chapter and take your place.
          </p>
          <div className="mt-8 flex justify-center">
            <JoinButton />
          </div>
        </section>
      </div>
    </main>
  );
}

function OfficerCard({ officer, large = false }: { officer: OfficerRow; large?: boolean }) {
  return (
    <li className="reveal group">
      <div className="overflow-hidden rounded-[var(--frame-radius)] border border-gold/20 bg-[rgba(10,10,10,0.7)] shadow-[0_18px_40px_rgba(0,0,0,0.45)] transition duration-300 group-hover:-translate-y-1 group-hover:border-gold/60 group-hover:shadow-[0_24px_48px_rgba(0,0,0,0.55),0_0_24px_rgba(212,175,55,0.18)]">
        <div className={`relative w-full overflow-hidden ${large ? 'aspect-[5/4]' : 'aspect-[4/5]'}`}>
          <div
            className="absolute inset-0 transition duration-500 group-hover:scale-[1.04]"
            style={officerPhotoBackgroundStyle(officer)}
            role="img"
            aria-label={officer.name}
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent" />
        </div>
        <div className={large ? 'p-6' : 'p-4'}>
          <p className="font-mono text-[0.62rem] uppercase tracking-[0.2em] text-gold md:text-[0.68rem]">{officer.position}</p>
          <p className={`font-serif mt-1 font-bold leading-tight text-white ${large ? 'text-2xl' : 'text-lg'}`}>{officer.name}</p>
        </div>
      </div>
    </li>
  );
}
