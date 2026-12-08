import type { EvidenceStrength, ExposureRoute } from '../types/api';

const FUNCTION_LABELS: Record<string, string> = {
  solvent: 'Solvent',
  humectant: 'Humectant',
  skin_conditioning: 'Skin Conditioning',
  emulsifier: 'Emulsifier',
  surfactant: 'Surfactant',
  preservative: 'Preservative',
  antioxidant: 'Antioxidant',
  uv_filter: 'UV Filter',
  colorant: 'Colorant / Pigment',
  emollient: 'Emollient',
  skin_protectant: 'Skin Protectant',
  viscosity_controlling: 'Viscosity Control',
  buffering: 'pH Buffering',
  chelating: 'Chelating Agent',
  exfoliant: 'Exfoliant',
  fragrance: 'Fragrance',
};

export function formatFunctionLabel(fn: string): string {
  return FUNCTION_LABELS[fn] ?? fn.replace(/_/g, ' ');
}

export function formatRouteLabel(route: ExposureRoute): string {
  switch (route) {
    case 'topical':
      return 'Topical (dermal)';
    case 'inhalation':
      return 'Inhalation (airborne/spray)';
    case 'oral':
      return 'Oral (dietary/ingestion)';
    case 'ocular':
      return 'Ocular (eye contact)';
    case 'systemic':
      return 'Systemic';
    case 'not_applicable':
      return 'General / Definitional';
  }
}

export function formatEvidenceStrength(strength: EvidenceStrength): {
  label: string;
  badgeClass: string;
} {
  switch (strength) {
    case 'strong':
      return {
        label: 'Evidence: Strong',
        badgeClass: 'bg-brand-50 text-brand-800 ring-brand-200',
      };
    case 'moderate':
      return {
        label: 'Evidence: Moderate',
        badgeClass: 'bg-sky-50 text-sky-800 ring-sky-200',
      };
    case 'limited':
      return {
        label: 'Evidence: Limited',
        badgeClass: 'bg-amber-50 text-amber-800 ring-amber-200',
      };
    case 'insufficient':
      return {
        label: 'Evidence: Insufficient',
        badgeClass: 'bg-slate-100 text-slate-700 ring-slate-300',
      };
    case 'not_applicable':
      return {
        label: 'Identity / Function',
        badgeClass: 'bg-slate-100 text-slate-700 ring-slate-200',
      };
  }
}

export function resolveSourceHref(urlOrDoi: string): string {
  if (urlOrDoi.startsWith('https://')) {
    return urlOrDoi;
  }
  if (urlOrDoi.startsWith('10.')) {
    return `https://doi.org/${urlOrDoi}`;
  }
  return '#';
}

export function shortSourceCitation(org: string, publishedDate: string): string {
  const year = publishedDate.slice(0, 4);
  if (org.includes('SCCS')) return `EU SCCS (${year})`;
  if (org.includes('CIR')) return `CIR Panel (${year})`;
  if (org.includes('PubChem')) return `PubChem (${year})`;
  if (org.includes('FDA')) return `US FDA (${year})`;
  if (org.includes('European Parliament')) return `EU Reg (${year})`;
  const firstAuthor = org.split(',')[0]?.trim() ?? org;
  const compact = firstAuthor.length > 22 ? `${firstAuthor.slice(0, 20)}…` : firstAuthor;
  return `${compact} (${year})`;
}
