import { ArrowDown, ArrowUpRight } from 'lucide-react';
import skincarePhoto from '../assets/labellens-skincare.webp';

export function EditorialHero() {
  return (
    <section aria-labelledby="hero-heading" className="editorial-hero">
      <div className="editorial-hero-copy">
        <p className="editorial-kicker">Skincare &amp; sunscreen</p>
        <h1 id="hero-heading" className="editorial-title">
          Read the label.<br />
          <em>Know what’s inside.</em>
        </h1>
        <p className="editorial-intro">
          Scan, paste, or dictate an ingredient list. See what each ingredient does, where
          the evidence comes from, and what the label can’t tell you.
        </p>
        <div className="editorial-actions">
          <a href="#analyzer" className="editorial-primary">
            Analyze a label <ArrowDown size={17} aria-hidden="true" />
          </a>
          <a href="#method" className="editorial-secondary">
            How it works <ArrowUpRight size={15} aria-hidden="true" />
          </a>
        </div>
      </div>
      <div className="editorial-hero-media">
        <img
          src={skincarePhoto}
          alt="Sunscreen tube, serum dropper, and a sample of moisturizer on a lilac surface"
          width={1280}
          height={853}
        />
      </div>
    </section>
  );
}
