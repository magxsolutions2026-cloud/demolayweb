import EmblemParticles from './EmblemParticles';

/** Landing section: the sponsoring lodge's seal as interactive particles, packed tight so its lettering stays readable. */
export default function HomeEmblem() {
  return (
    <section className="home-section relative overflow-hidden" aria-labelledby="sponsor-heading">
      <div className="home-container relative flex flex-col items-center text-center">
        <div className="relative w-full max-w-[420px]">
          {/* Dark backdrop so the particles read clearly over the hero video. */}
          <div
            className="pointer-events-none absolute -inset-14 rounded-full bg-[radial-gradient(circle,rgba(5,3,4,0.92)_45%,rgba(5,3,4,0.6)_60%,transparent_74%)]"
            aria-hidden
          />
          <EmblemParticles
            src="/images/isabela-lodge-60-seal.png"
            palette="lodge"
            fine
            label="Seal of Isabela Masonic Lodge No. 60, Grand Lodge of the Philippines"
            className="aspect-[480/467] w-full"
          />
        </div>
        {/* Solid panel keeps the caption readable over the hero video's lettering on wide screens. */}
        <div className="relative mt-10 rounded-2xl border border-gold/20 bg-[rgba(5,3,4,0.82)] px-6 py-4 shadow-[0_10px_40px_rgba(0,0,0,0.6)] backdrop-blur-md md:px-10 md:py-5">
          <p className="font-mono text-[0.65rem] uppercase tracking-[0.22em] text-gold/80">Sponsored by</p>
          <h2 id="sponsor-heading" className="mt-2 font-serif text-2xl font-bold leading-snug text-foreground md:text-3xl">
            Isabela Masonic Lodge No. 60
          </h2>
          <p className="mt-1 text-sm text-foreground/70">Free and Accepted Masons · Grand Lodge of the Philippines</p>
        </div>
      </div>
    </section>
  );
}
