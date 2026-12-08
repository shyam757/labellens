import { BookOpenCheck, Scale, ShieldAlert } from 'lucide-react';

const PRINCIPLES = [
  {
    icon: Scale,
    title: 'Context matters',
    description:
      'A cream, a rinse-off cleanser, and a spray involve different kinds of exposure. The results keep those distinctions visible.',
  },
  {
    icon: BookOpenCheck,
    title: 'Follow the evidence',
    description:
      'Open a citation to see the source, the strength of the evidence, and the limits of what it supports.',
  },
  {
    icon: ShieldAlert,
    title: 'See what’s uncertain',
    description:
      'An ingredient list alone cannot reveal concentrations, pH, or SPF. Unmatched names stay visible and the app gives no overall safety score.',
  },
];

export function ScientificPrinciplesStrip() {
  return (
    <section id="method" aria-labelledby="method-heading" className="method-section">
      <h2 id="method-heading" className="editorial-section-title">How LabelLens reads a label</h2>
      <div className="method-grid">
        {PRINCIPLES.map((item) => {
          const Icon = item.icon;
          return (
            <article key={item.title} className="method-card">
              <Icon size={22} aria-hidden="true" />
              <h3>{item.title}</h3>
              <p>{item.description}</p>
            </article>
          );
        })}
      </div>

      <footer className="method-footer">
        LabelLens
        provides educational cosmetic ingredient information only. It is not a medical diagnosis tool,
        allergy predictor, or finished-product safety certification. Consult a qualified healthcare
        professional or dermatologist for medical advice.
      </footer>
    </section>
  );
}
