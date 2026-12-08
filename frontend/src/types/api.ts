export interface HealthResponse {
  status: 'ok';
  service: string;
  version: string;
  environment: 'development' | 'test' | 'production';
  knowledge_base_version: string;
  reviewed_ingredient_count: number;
}

export interface VoiceTranscript {
  transcript: string;
  uncertain_words: string[];
  quiet_audio: boolean;
}

export type ProductCategory = 'sunscreen' | 'skincare';
export type ExposureMode = 'leave_on' | 'rinse_off';
export type InputMode = 'text' | 'photo' | 'voice' | 'product';
export type ProductForm =
  | 'cream'
  | 'lotion'
  | 'gel'
  | 'serum'
  | 'cleanser'
  | 'spray'
  | 'stick'
  | 'powder';

export interface ProductContextDraft {
  category: ProductCategory;
  exposureMode: ExposureMode;
  productForm: ProductForm;
  concentrations?: Array<{ name: string; percent: string }>;
}

export interface ProductContextPayload {
  category: ProductCategory;
  leave_on: boolean;
  product_form: ProductForm;
  known_concentrations?: Record<string, number>;
}

export interface AnalyzeRequest {
  ingredients_text: string;
  product_context: ProductContextPayload;
  confirmed_resolutions?: Record<string, string>;
}

export interface ExplainRequest {
  analysis: AnalyzeRequest;
  knowledge_base_version: string;
  question?: string;
  ingredient_id?: string;
}

export interface ExplainResponse {
  mode: 'curated' | 'ai' | 'insufficient' | 'abstained';
  message: string;
  bullets: Array<{
    claim_id: string;
    text: string;
    exposure_context?: string;
    source_ids: string[];
    limitations: string;
  }>;
}

export type MatchStatus = 'exact_match' | 'synonym_match' | 'ambiguous' | 'unknown';

export type ClaimCategory =
  | 'function'
  | 'benefit'
  | 'hazard'
  | 'exposure_risk_context'
  | 'conflicting_finding'
  | 'uncertainty';

export type ExposureRoute =
  | 'topical'
  | 'oral'
  | 'inhalation'
  | 'ocular'
  | 'systemic'
  | 'not_applicable';

export type EvidenceStrength =
  | 'strong'
  | 'moderate'
  | 'limited'
  | 'insufficient'
  | 'not_applicable';

export interface ChemicalIdentifiers {
  cas_number: string | null;
  ec_number: string | null;
  pubchem_cid: string | null;
  cosing_note: string | null;
}

export interface ResolvedIngredientSummary {
  id: string;
  canonical_inci: string;
  synonyms: string[];
  identifiers: ChemicalIdentifiers;
  functions: string[];
  plain_summary: string;
  version: string;
}

export interface AmbiguousCandidate {
  ingredient_id: string | null;
  canonical_inci: string;
  reason: string;
}

export interface AnalyzedClaim {
  id: string;
  source_id: string;
  claim_category: ClaimCategory;
  statement: string;
  supporting_passage: string;
  exposure_route: ExposureRoute;
  exposure_context: string;
  evidence_strength: EvidenceStrength;
  evidence_rationale: string;
  limitations: string;
  applies_directly_to_context: boolean;
  context_status?: 'matching_context' | 'general' | 'different_route' | 'different_application'
    | 'different_form' | 'different_category' | 'in_vitro';
}

export interface AnalyzedEntry {
  position: number;
  original_text: string;
  normalized_text: string;
  detected_nano_qualifier: boolean;
  is_duplicate: boolean;
  first_occurrence_position: number | null;
  match_status: MatchStatus;
  matched_via: string | null;
  user_confirmed: boolean;
  canonical_ingredient: ResolvedIngredientSummary | null;
  ambiguous_candidates: AmbiguousCandidate[];
  clarification_note: string | null;
  claims: AnalyzedClaim[];
  uncertainty_notes: string[];
}

export interface EvidenceSource {
  id: string;
  title: string;
  authors_or_org: string;
  source_type: string;
  url_or_doi: string;
  published_date: string;
  accessed_date: string;
  license_or_usage_rights: string;
}

export interface CoverageSummary {
  total_entries: number;
  unique_entries: number;
  recognized_entries: number;
  exact_matches: number;
  synonym_matches: number;
  ambiguous_matches: number;
  unknown_entries: number;
  duplicates_detected: number;
}

export interface AnalyzeResponse {
  analysis_id: string;
  knowledge_base_version: string;
  reviewed_ingredient_count: number;
  product_context: ProductContextPayload;
  coverage_summary: CoverageSummary;
  global_limitations: string[];
  entries: AnalyzedEntry[];
  sources: Record<string, EvidenceSource>;
}

export interface ApiErrorEnvelope {
  error: {
    code: string;
    message: string;
    details: Array<{ field: string | null; issue: string }>;
  };
}

export interface OcrLineItem {
  text: string;
  confidence: number;
}

export interface OcrTokenPreview {
  original_text: string;
  confidence: number;
  low_confidence: boolean;
  suggestion?: string | null;
  known_name?: boolean;
}

export interface OcrExtractResponse {
  detected_format: 'jpeg' | 'png' | 'webp';
  image_width: number;
  image_height: number;
  raw_transcription: string;
  extracted_ingredients_text: string;
  mean_confidence: number;
  low_confidence_count: number;
  lines: OcrLineItem[];
  tokens: OcrTokenPreview[];
  requires_user_confirmation: true;
  privacy_note: string;
}
