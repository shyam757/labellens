import type { AnalyzeRequest } from './api';

export type Jurisdiction = 'EU' | 'US' | 'IN';

export type UnverifiedReason =
  | 'no_record' | 'unresolved' | 'outside_scope' | 'stale' | 'not_effective';

export interface RegulatoryRequest {
  jurisdiction: Jurisdiction;
  analysis: AnalyzeRequest;
  knowledge_base_version: string;
}

export interface RegulatorySource {
  title: string;
  source_url: string;
  reference: string;
  effective_date: string;
  last_checked_date: string;
  conditions: string;
}

export interface RegulatoryResponse {
  jurisdiction: Jurisdiction;
  catalog_version: string;
  as_of: string;
  framework: RegulatorySource | null;
  entries: {
    position: number;
    original_text: string;
    ingredient_name: string;
    state: 'verified_reference' | 'unverified';
    match_basis: 'resolved_ingredient' | 'exact_regulatory_name' | null;
    reason: UnverifiedReason | null;
    rules: (RegulatorySource & {
      rule_id: string;
      max_concentration_pct: number | null;
      concentration_basis: string | null;
    })[];
  }[];
}
