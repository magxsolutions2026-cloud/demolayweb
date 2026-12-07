import EmblemParticles from './EmblemParticles';
import SectionHeading from './SectionHeading';

/** Landing section: the DeMolay emblem as interactive particles, beside a short line about the chapter. */
export default function HomeEmblem() {
  return (
    <section className="home-section relative overflow-hidden" aria-labelledby="emblem-heading">
      <div className="pointer-events-none absolute left-1/2 top-1/2 h-[36rem] w-[36rem] -translate-x-1/2 -translate-y-1/2 rounded-full bg-maroon/20 blur-3xl" aria-hidden />
      <div className="home-container relative grid items-center gap-10 lg:grid-cols-[1fr_1.1fr]">
        <div className="reveal">
          <SectionHeading
            id="emblem-heading"
            eyebrow="Our emblem"
            title={
              <>
                Timeless Devotion,
                <br />
                Lasting Camaraderie.
              </>
            }
            subtitle="Since 1989, T. De Leon Chapter No. 47 has shaped young men of Ilagan City through leadership, service and brotherhood."
          />
          <p className="mt-6 font-mono text-[0.65rem] uppercase tracking-[0.22em] text-foreground/40">
            <span className="hidden md:inline">Move your cursor across the emblem</span>
            <span className="md:hidden">Touch and drag across the emblem</span>
          </p>
        </div>
        <div className="relative mx-auto w-full max-w-[440px]">
          {/* Dark backdrop so the particles read clearly over the hero video. */}
          <div
            className="pointer-events-none absolute -inset-16 rounded-full bg-[radial-gradient(circle,rgba(5,3,4,0.92)_38%,rgba(5,3,4,0.6)_55%,transparent_72%)]"
            aria-hidden
          />
          <EmblemParticles src="/images/demolay-emblem.png" className="aspect-[371/465] w-full" />
        </div>
      </div>
    </section>
  );
}
