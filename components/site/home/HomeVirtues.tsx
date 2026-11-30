import SectionHeading from './SectionHeading';

const VIRTUES = [
  'Filial Love',
  'Reverence for Sacred Things',
  'Courtesy',
  'Comradeship',
  'Fidelity',
  'Cleanness',
  'Patriotism',
] as const;

/** Seven Cardinal Virtues as numbered metal plates in an endless marquee (pauses on hover). */
export default function HomeVirtues() {
  return (
    <section id="virtues" className="home-section" aria-labelledby="virtues-heading">
      <div className="home-container">
        <div className="reveal">
          <SectionHeading
            id="virtues-heading"
            eyebrow="Seven Cardinal Virtues"
            title="The principles we live by."
            subtitle="Lived in thought, word and deed, in the chapter and beyond."
          />
        </div>
      </div>

      {/* Two copies of the row scroll left forever; the second copy is hidden from screen readers. */}
      <div className="virtue-marquee reveal mt-12" role="region" aria-label="The seven cardinal virtues">
        <div className="virtue-track">
          {[0, 1].map((copy) => (
            <ol key={copy} className="virtue-row" aria-hidden={copy === 1 || undefined}>
              {VIRTUES.map((name, index) => (
                <li key={name} className="virtue-plate virtue-plate-compact">
                  <span className="font-mono text-xs tracking-[0.2em] text-gold/70">{String(index + 1).padStart(2, '0')}</span>
                  <h3 className="font-serif mt-auto text-lg font-bold leading-snug text-white">{name}</h3>
                </li>
              ))}
            </ol>
          ))}
        </div>
      </div>
    </section>
  );
}
