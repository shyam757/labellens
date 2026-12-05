# Scientific Integrity & Evidence Policy

**Status:** Non-Negotiable Engineering & Content Standard  
**Applies To:** All data records, backend logic, UI copy, API responses, tests, and Phase 4+ AI prompts.

---

## 1. The Nine Non-Negotiable Rules

1. **Hazard ≠ Risk:**
   - *Hazard* is a substance's intrinsic potential to cause harm under specified conditions.
   - *Risk* is the likelihood and severity of harm under *actual exposure conditions* (route, dose, duration, formulation).
   - LabelLens must store and display hazard information and exposure-specific risk considerations as **separate fields**.
2. **Strict Route-of-Exposure Separation:**
   - Always tag evidence with its route: `topical`, `oral`, `inhalation`, `ocular`, or `systemic`.
   - Dietary/oral studies or aerosol inhalation hazards (e.g., Titanium Dioxide powder inhalation) must **never** be presented as proof of dermal risk in a cream or lotion.
3. **Do Not Infer Missing Context:**
   - Concentration, pH, encapsulation/particle size (nano vs. non-nano), frequency, leave-on vs. rinse-off use, and user skin barrier status all affect applicability.
   - **Never** estimate percentages, SPF, or finished-product safety from ingredient list order.
4. **Evidence Strength ≠ Risk Severity:**
   - Strong evidence of a mild/rare effect is different from weak/in vitro evidence of a severe hazard.
   - Assess source quality, relevance, consistency, and limitations independently from the nature of the concern.
5. **Zero Fabricated Citations or Facts:**
   - Never invent papers, DOIs, URLs, CIR/SCCS opinion numbers, regulatory concentration limits, quotes, or scientific conclusions.
   - Every factual claim displayed to users must link to a verified `EvidenceSource` ID.
6. **No Aggregate Product Safety Scores or Verdicts:**
   - Never declare a product "Safe", "Clean", "Toxic", "Unsafe", or assign a composite numerical/color-coded safety grade (e.g., `8/10`, red/green danger traffic lights) based solely on its ingredient list.
   - Never invent toxicity scores, disease predictions, or personal risk probabilities.
7. **No Medical Advice or Diagnosis:**
   - LabelLens provides educational information only — no medical diagnosis, treatment recommendations, or guarantees of allergy prevention.
8. **Separate Science, Regulation, and User Preference:**
   - Scientific evidence, legal regulatory status (EU/US/India), and a user's personal avoidance preferences are three distinct layers. Regulatory permission is not proof of universal safety for every individual; personal avoidance is not proof of toxicity.
9. **Explicit Uncertainty & Transparency:**
   - If evidence is absent, outdated, conflicting, or not applicable to topical cosmetic use, state that explicitly.
   - *Absence of evidence is not evidence of absence.*

---

## 2. Evidence Strength Rubric

Every reviewed scientific claim (other than pure chemical identity where `not_applicable` is appropriate) must carry one of four explicit grades plus a written `evidence_rationale`:

| Grade | Meaning | Typical Qualifying Sources |
| :--- | :--- | :--- |
| **`strong`** | Consistent, high-quality human topical/clinical evidence and/or authoritative comprehensive safety assessments (e.g., SCCS, CIR, FDA monograph) directly applicable to cosmetic exposure. | Multiple well-designed human clinical/patch studies, authoritative SCCS/CIR/FDA consensus assessments for the matching route. |
| **`moderate`** | Credible supporting studies or authoritative assessments exist, with minor gaps, mixed secondary endpoints, or specific concentration/formulation caveats. | Limited human trials, consistent observational/dermal data, or older regulatory assessments with noted conditions. |
| **`limited`** | Preliminary, small-sample, indirect, *in vitro*, animal, or non-matching route studies where real-world topical cosmetic relevance remains uncertain. | Single small study, *in vitro* mechanistic paper, or animal/oral data clearly flagged as indirect. |
| **`insufficient`** | Available evidence is conflicting, outdated, methodologically weak, or absent for the cosmetic exposure context. | Conflicting findings without consensus, or lack of topical human data. |

**Rule:** Never assign an evidence strength grade to an unreviewed or automatically imported draft record.

---

## 3. Code-Enforced Scientific Safeguards

Scientific integrity in LabelLens is not just prose — it is enforced in automated tests (`pytest`) and UI design:
- **Schema Gate:** `Claim` model requires a non-empty `source_id`, `exposure_route`, `evidence_strength`, and `limitations`.
- **Referential Integrity Gate:** Test suite fails if any claim references a missing `source_id` or exposes a `"draft"` record in the verified API response.
- **No-Score Policy Gate:** API response schema intentionally omits any `safety_score`, `toxicity_rating`, or `verdict` field.
- **Unknown Visibility Gate:** Parser/resolver tests verify that unknown and ambiguous tokens are never dropped and always return empty claims + explicit uncertainty notes.
- **Citation Verifier Gate (Phase 4):** Any LLM-generated explanation referencing a `source_id` not present in the retrieved evidence bundle is rejected/stripped before reaching the user.
