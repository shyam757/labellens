# Data Source & Curation Strategy

**Version:** 1.0 (Phase 0 Baseline)  
**Core Rule:** Candidate source websites are **starting points for verification**, never pre-verified citations. Every single record must be verified against an exact document before entering `"reviewed"` status.

---

## 1. Approved Candidate Primary Sources

| Source | URL | Best Used For | Licensing / Ingestion Caution |
| :--- | :--- | :--- | :--- |
| **PubChem (NCBI)** | https://pubchem.ncbi.nlm.nih.gov/ | Chemical identity, CAS numbers, IUPAC/INCI synonyms, molecular properties | US Gov public domain (note third-party annotations retain original licenses) |
| **EU CosIng** | https://single-market-economy.ec.europa.eu/sectors/cosmetics/cosing_en | Official INCI names, EU cosmetic functions, Annex references | Verify exact Annex entry & currency; EU reuse notices apply |
| **EU SCCS Opinions** | https://health.ec.europa.eu/ | Authoritative topical safety opinions, margins of safety, route-specific limits (e.g., spray vs. cream) | Cite specific Opinion number (e.g., SCCS/1489/12) and date; distinguish revisions |
| **Cosmetic Ingredient Review (CIR)** | https://www.cir-safety.org/ | Cosmetic safety assessments & use concentration data | Copyrighted publications — link to official publication/DOI and write concise original summaries (do not bulk-copy full text) |
| **PubMed (NCBI)** | https://pubmed.ncbi.nlm.nih.gov/ | Peer-reviewed dermatology/toxicology literature discovery | Must evaluate study design (human topical vs. in vitro vs. oral animal); never cite abstract title alone without checking route & limitations |
| **US FDA Cosmetics** | https://www.fda.gov/cosmetics | US OTC sunscreen monograph active ingredients (e.g., Zinc Oxide, Titanium Dioxide), color additives, prohibitions | Scope is US-specific; distinguish OTC drug monograph vs. general cosmetics |
| **ECHA** | https://echa.europa.eu/ | Hazard classifications (CLP/REACH) | **Critical:** ECHA CLP describes *intrinsic hazard*, not cosmetic finished-product risk — always tag accordingly |
| **CDSCO (India)** | https://cdsco.gov.in/ | Indian Cosmetics Rules 2020 / BIS standards (Phase 8) | Verify exact gazette/BIS standard version & effective date |

---

## 2. Staged Curation Roadmap

### Stage A — First Vertical Slice: 10 Verified Starter Ingredients (Phase 2A)
Validate the entire schema, provenance pipeline, and UI using the 10 representative skincare/sunscreen ingredients specified in the master brief:
1. `Aqua` (Solvent — tests common synonyms `Water`, `Eau`)
2. `Glycerin` (Humectant — tests well-established topical safety + synonyms `Glycerol`)
3. `Niacinamide` (Skin conditioning — tests documented topical benefits + evidence strength + synonym `Vitamin B3`, `Nicotinamide`)
4. `Polysorbate 80` (Emulsifier/surfactant — tests common formulation role + route/context distinction)
5. `Phenoxyethanol` (Preservative — tests concentration-dependent context & EU/CIR assessment nuances)
6. `Tocopherol` (Antioxidant — tests synonym `Vitamin E` vs. distinct ester `Tocopheryl Acetate` ambiguity!)
7. `Zinc Oxide` (Mineral UV filter — tests sunscreen context, nano vs. non-nano, and inhalation/spray vs. topical cream distinction!)
8. `Titanium Dioxide` (Mineral UV filter / colorant — tests **crucial hazard vs. exposure-route separation**: inhalation hazard vs. dermal non-penetration in lotions, plus `CI 77891` synonym)
9. `Sodium Hyaluronate` (Humectant — tests distinction from `Hyaluronic Acid` without conflating identity)
10. `Dimethicone` (Emollient / skin protectant — tests calm science-based debunking of common internet myths using actual evidence)

> Notice how these 10 ingredients stress-test *every single differentiator* of LabelLens: synonyms, nano/inhalation route separation (`Zinc Oxide`, `Titanium Dioxide`), concentration-dependent preservatives (`Phenoxyethanol`), ambiguity (`Vitamin E` / `Tocopherol`), and evidence-backed benefits (`Niacinamide`).

### Stage B — Full MVP Expansion: ~50 Verified Cosmetic Ingredients (Phase 2B / Phase 3 Gate)
Expand to ~50 high-frequency sunscreen and skincare ingredients across balanced functional categories:
- **Solvents & Humectants:** Butylene Glycol, Propanediol, Propylene Glycol, Panthenol, Sorbitol, Urea, Pentylene Glycol, 1,2-Hexanediol
- **UV Filters (Chemical & Mineral):** Avobenzone (Butyl Methoxydibenzoylmethane), Homosalate, Octocrylene, Ethylhexyl Methoxycinnamate, Ethylhexyl Salicylate, Bemotrizinol (Bis-Ethylhexyloxyphenol Methoxyphenyl Triazine), Methylene Bis-Benzotriazolyl Tetramethylbutylphenol
- **Emollients, Occlusives & Silicones:** Caprylic/Capric Triglyceride, Squalane, Petrolatum, Cetearyl Alcohol, Cetyl Alcohol, Stearic Acid, Shea Butter (Butyrospermum Parkii Butter), Cyclopentasiloxane
- **Emulsifiers & Surfactants:** Glyceryl Stearate, PEG-100 Stearate, Ceteareth-20, Sodium Laureth Sulfate, Cocamidopropyl Betaine
- **Preservatives & Chelators:** Ethylhexylglycerin, Sodium Benzoate, Potassium Sorbate, Disodium EDTA, Caprylyl Glycol, Chlorphenesin
- **Actives & Exfoliants:** Salicylic Acid, Glycolic Acid, Lactic Acid, Ascorbic Acid, Retinol, Ceramide NP, Allantoin, Centella Asiatica Extract, Azelaic Acid
- **Fragrance / Sensitizer Transparency Examples:** Parfum (Fragrance), Limonene, Linalool, Citric Acid, Carbomer, Xanthan Gum

---

## 3. Mandatory Curation & Review Workflow

1. **Draft Creation:** Any automated or initial entry starts with `"record_status": "draft"` and `"review_status": "draft"`.
2. **Primary Source Verification:** Open and verify the exact primary source URL/DOI, publication/assessment date, route of exposure, and exact wording/finding.
3. **Provenance Binding:** Attach `source_id`, `supporting_passage` (faithful summary or permitted short excerpt + section reference), `exposure_route`, `evidence_strength`, `evidence_rationale`, and `limitations`.
4. **Scientific Integrity Checklist:** Confirm no oral-to-topical leap, no hazard-to-risk conflation, and no unverified concentration claims.
5. **Automated Schema Gate:** Run `pytest` integrity suite checking JSON schema validity, zero dangling `source_id`s, zero duplicate aliases across distinct ingredients (unless explicitly modeled as ambiguous), and zero unreviewed claims exposed as verified.
6. **Promotion to `"reviewed"`:** Only after steps 2–5 pass is the record marked `"reviewed"` with `last_reviewed_at` dated and committed in Git.
