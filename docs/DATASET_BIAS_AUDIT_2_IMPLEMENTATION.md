# Dataset Bias Audit 2.0

## 1. Objective
Dataset Bias Audit 2.0 reframes Xplain AI's core evaluation question from a naive demographic selection rate parity:
> *"Do two groups have different selection rates?"*

to the meaningful, defensible decision question:
> *"Are people with similar decision-relevant factors being selected differently based on their group?"*

A raw difference in selection rates (e.g., CSE 80% vs MCA 50%) is merely an initial signal. If candidates differ in decision-relevant qualifications (e.g., marks, experience, interview scores), raw disparity alone does not indicate bias. Dataset Bias Audit 2.0 compares candidates across similar decision-relevant profiles using stratification/banding, calculates weighted adjusted selection differences with confidence intervals, tests robustness across multiple groupings, adjusts evidence strength for missing factors, and outputs clear, non-causal plain-English verdicts with responsible disclaimers.

---

## 2. Final Architecture
```
   Dataset Upload & Profile
              │
              ▼
   Fairness Configuration (AI Suggests ➔ User Confirms)
   ├── Step 1: Decision Context (Hiring, Scholarship, Loan approval, Promotion, Admission, Other)
   ├── Step 2: Outcome / Decision Column (Positive label)
   ├── Step 3: Group Being Checked (Excludes ID/outcome; flags sensitive attributes safely)
   ├── Step 4: Control Factors for Fair Comparison (Max 3, auto-excludes group & IDs)
   ├── Step 5: Role / Context Split (Optional within-job comparison)
   ├── Step 6: Missing Decision Factors (Known missing, yes, not sure)
   └── Step 7: Advanced / Sample Size Settings (Default: 30 candidates/band)
              │
              ▼
   Backend Fairness Service (`/fairness/audit`)
   ├── 1. Raw Selection Rate Difference
   ├── 2. Control Factor Stratification (Coarse binning avoiding cell explosion)
   ├── 3. Stratified Weighted Adjusted Gap & 95% Confidence Interval (SE, variance)
   ├── 4. 3-Way Robustness Check (Stability: same direction & spread ≤ 5 percentage points)
   ├── 5. Evidence Strength Scoring (Strong / Moderate / Weak downgraded if missing factors)
   ├── 6. Verdict Assignment (4 primary verdicts)
   └── 7. Role/Context Slice Breakdown (if role column confirmed)
              │
              ▼
   Fairness Audit UI & PDF Report
   ├── Primary View: "WHAT XPLAIN FOUND" Hero Card (Plain-English verdict, narrative, 4 key metrics)
   ├── Plain-English Explanations ("What does this mean?" / "What does this NOT mean?")
   ├── Comparison of Similar Candidates (Strata breakdown table)
   ├── Role/Context Breakdown (if applicable)
   ├── Dataset Limitation & Missing Factors Callout
   └── Progressive Disclosure: "View technical details" drawer
              │
              ▼
   Seamless Navigation to Model Performance ➔ Model Fairness ➔ SHAP ➔ LIME ➔ Insights ➔ Report
```

---

## 3. Backend Changes
- **`backend/services/fairness_service.py`**:
  - `get_config_options`: Provides decision contexts, candidate group columns with safe flags for sensitive columns, suggested target outcomes, role context candidates, identifier exclusions, and non-identifier numerical/ordinal control factor suggestions.
  - `_band_factors`: Partitions 1–3 selected control factors into coarse percentile/median bins avoiding cell explosion (1 factor: 3 bins, 2 factors: 4 cells, 3 factors: 8 cells).
  - `_calculate_stratified_gap`: Computes strata where both groups meet the minimum comparable sample size ($N \ge 30$ default), weighted selection gap, candidate coverage %, variance, standard error, and 95% confidence interval.
  - `_run_robustness_check`: Re-evaluates comparable gaps across 3 distinct groupings (3-bin, 2-bin median, 4-bin quartile) to test direction consistency and spread ($\le 5$ percentage points).
  - `_evaluate_evidence_and_verdict`: Determines certainty level (High/Moderate/Low), evidence strength (Strong/Moderate/Weak downgraded if user reports missing factors), and selects one of the 4 standard verdicts.
  - `audit()`: Executes dataset bias audit 2.0 payload under `dataset_bias_audit` while preserving 100% backward compatibility for all legacy fields (`group_stats`, `disparities`, `conditional_disparity`, `status`).
- **`backend/services/report_service.py`**:
  - Section 3 of PDF generation renders Dataset Bias Audit 2.0 executive table (Verdict, Decision Context, Group Checked, Overall Selection Difference, Difference among Similar Candidates, Candidates Compared %, Finding Reliability, Factors Considered), plain-English narrative finding, missing-factors caution, and the dataset limitation disclaimer.
- **`backend/tests/test_dataset_bias_audit_2.py`**:
  - Added 19 targeted unit tests covering all audit 2.0 requirements.

---

## 4. Frontend Changes
- **`frontend/src/pages/FairnessConfig.jsx`**:
  - Replaced legacy configuration with 7-step wizard:
    1. Decision Context Selector (Hiring, Scholarship, Loan Approval, Promotion, Admission, Other).
    2. Outcome Column & Positive Decision Label confirmation.
    3. Group Being Checked (shows AI recommendation, warns if sensitive attribute using safe non-causal wording).
    4. Factors Considered for a Fair Comparison (max 3 selection badges; group column, outcome column, and identifiers are strictly excluded).
    5. Role / Position Context Split (optional within-job analysis).
    6. Missing Decision Factors survey question ("No known missing factors", "Yes", "Not sure").
    7. Review & Run Audit (with expandable technical parameters for minimum sample size).
- **`frontend/src/pages/FairnessAudit.jsx`**:
  - Implemented plain-English "WHAT XPLAIN FOUND" Hero Card at the top.
  - 4 clean top-level metric badges:
    - *Difference in selection rates* (Overall raw gap)
    - *Selection difference after considering similar candidates* (Adjusted gap)
    - *Candidates included in comparison* (%)
    - *How reliable is this finding?* (Strong / Moderate / Weak)
  - Clear plain-English verdict narrative and safe wording note.
  - "What does this mean?" / "What does this NOT mean?" educational callouts.
  - Comparison of Similar Candidates table showing groups, sample size, and selection rates across candidate profiles.
  - Role-level breakdown section when role context is active.
  - Non-causal Dataset Limitation disclaimer banner.
  - Progressive disclosure: all statistical details (variance, SE, CI, z-score, robustness details) placed inside collapsible "Technical details" drawer.
- **`frontend/src/utils/interpretation.js`**:
  - Updated `getDatasetBiasAuditSummary` and `getExecutiveAuditSummary` to consume `fairnessResults.dataset_bias_audit` with full fallback for legacy audits.

---

## 5. Decision Logic
1. **Group & Control Separation**:
   - The selected group column is strictly filtered out of available control factors (`factor != group_column`).
   - Outcome columns, ID/identifier columns, and technical metadata columns are also excluded.
2. **Control Factor Selection**:
   - Limited to maximum 3 confirmed numeric/ordinal attributes.
3. **Minimum Sample Size**:
   - Default: 30 candidates per group per comparison stratum (configurable).
   - Strata with $< 30$ candidates in either group are not used to drive the adjusted difference.
   - Candidates participating in valid strata are summed to compute *Candidates included in comparison: X%*.
4. **Weighted Comparable Selection Difference**:
   - Let stratum $s$ have sizes $n_{A,s}, n_{B,s}$ and selection rates $p_{A,s}, p_{B,s}$.
   - Weight $W_s = \frac{n_{A,s} \cdot n_{B,s}}{n_{A,s} + n_{B,s}}$ (harmonic sample weight).
   - Weighted Adjusted Gap: $\Delta_{adj} = \frac{\sum_s W_s (p_{A,s} - p_{B,s})}{\sum_s W_s}$.
   - Never a simple arithmetic average of stratum gaps.
5. **Confidence & Uncertainty**:
   - Stratum variance: $\text{Var}_s = \frac{p_{A,s}(1 - p_{A,s})}{n_{A,s}} + \frac{p_{B,s}(1 - p_{B,s})}{n_{B,s}}$.
   - Stratified variance: $\text{Var}(\Delta_{adj}) = \frac{\sum_s W_s^2 \text{Var}_s}{(\sum_s W_s)^2}$.
   - Margin of Error: $ME = 1.96 \times \sqrt{\text{Var}(\Delta_{adj})}$.
   - 95% Confidence Interval: $[\Delta_{adj} - ME, \Delta_{adj} + ME]$.
   - Certainty level:
     - `High`: coverage $\ge 50\%$, $N_{comp} \ge 100$, and $ME \le 0.10$.
     - `Moderate`: coverage $\ge 30\%$, $N_{comp} \ge 40$, and $ME \le 0.20$.
     - `Low`: otherwise.
6. **Robustness Check**:
   - Compares 3 distinct binning configurations (e.g. 3-bin equal-freq, 2-bin median, 4-bin quartile).
   - Stable if all 3 runs produce the same sign direction AND maximum difference between resulting gaps is $\le 5$ percentage points ($0.05$).
   - If unstable, finding reliability is capped at `Weak` or flagged as insufficient evidence.
7. **Missing Factors Adjustment**:
   - User response: `no_known_missing`, `yes`, or `not_sure`.
   - If `yes` or `not_sure`, evidence strength is automatically downgraded (Strong $\to$ Moderate, Moderate $\to$ Weak).
8. **Evidence Strength**:
   - Combines sample size, coverage %, confidence interval width, factor count, robustness stability, and missing factor response into: `Strong`, `Moderate`, or `Weak`.

---

## 6. User-Facing Language

| Technical Term (Avoid in Primary UI) | Approved User-Facing Replacement |
| :--- | :--- |
| Stratification / Stratified analysis | "Compare similar candidates" / "Comparison of similar candidates" |
| Weighted adjusted gap / Stratified gap | "Selection difference after considering similar candidates" |
| Raw disparity / Disparate impact ratio | "Difference in selection rates" |
| Minimum group threshold | "Minimum number of candidates needed" |
| Protected attribute / Sensitive column | "Group being checked" |
| Confounders / Control variables | "Factors considered for a fair comparison" |
| Sensitivity analysis / Bin stability | "Result consistency" |
| Confidence interval / Standard error | "How certain is this result?" (High / Moderate / Low) |
| Statistical evidence score | "How reliable is this finding?" (Strong / Moderate / Weak) |

---

## 7. Verdict Rules

| Verdict ID | Title | Condition Rules | User-Facing Summary |
| :--- | :--- | :--- | :--- |
| `no_clear_bias` | **No Clear Selection Bias Detected** | Usable comparable data exists; adjusted gap $< 5$ percentage points; evidence is Moderate or Strong. | *"No clear selection difference was found among candidates with similar decision-relevant factors."* |
| `difference_explained` | **Difference Largely Explained** | Overall raw gap $\ge 10$ percentage points; adjusted gap drops by $\ge 50\%$ or is $< 5$ percentage points; evidence is Moderate or Strong. | *"Selection rates were different overall, but the difference became much smaller after considering the available decision-relevant factors."* |
| `potential_bias` | **Potential Selection Bias Detected** | Adjusted gap $\ge 5$ percentage points; confidence interval does not cross 0 (or direction is consistent); evidence is Moderate or Strong; robustness is stable. | *"Potential selection bias detected: [Group A] candidates were selected more often than [Group B] candidates, and the difference remained after considering the available decision-relevant factors."* |
| `not_enough_evidence` | **Not Enough Evidence** | Insufficient sample size ($< 30$ per group); comparable candidate coverage $< 20\%$; robustness unstable ($> 5$ pp spread); or high uncertainty. | *"Not enough evidence to make a reliable conclusion."* |

---

## 8. Sensitive Attribute Handling
When the user selects a sensitive attribute (e.g., Gender, Religion, Race, Caste, Ethnicity, Disability, Sexual orientation):
- The system **never** outputs: *"Discrimination detected"* or causal assertions.
- The system displays:
  > *"Potential difference detected between groups."*
  > *"This is a statistical finding, not a claim of discrimination. Human review is recommended."*
- Safe wording is persisted in the audit results, displayed in the audit hero card, and embedded in the PDF governance report.

---

## 9. Limitations
1. **Available Factors Only**: Xplain can only compare factors explicitly recorded in the dataset. Unmeasured qualifications (e.g., interview demeanor, portfolios, recommendations) cannot be controlled.
2. **Observational, Not Causal**: Statistical differences among similar candidates reflect historical correlation in data; they do not establish causal intent or legal discrimination.
3. **V1 Grouping Strategy**: V1 uses numeric/ordinal stratification rather than high-dimensional matching or propensity score weighting. Free-form text fields are excluded from control factors in V1.

---

## 10. Tests
- **Backend Test Suite**:
  - `backend/tests/test_dataset_bias_audit_2.py`: 19 targeted unit tests:
    1. Group cannot be a control factor.
    2. ID columns excluded from control factors.
    3. Outcome column excluded from control factors.
    4. Maximum 3 control factors enforced.
    5. Minimum sample size per band respected.
    6. Comparable candidate coverage calculated accurately.
    7. Weighted comparable selection difference computed correctly.
    8. Confidence interval calculated without formula exposure.
    9. Stable robustness across 3 binning configurations.
    10. Unstable robustness handled gracefully.
    11. Missing factor response downgrades evidence strength.
    12. `no_clear_bias` verdict selected when adjusted difference is small.
    13. `difference_explained` verdict selected when raw gap diminishes after controls.
    14. `potential_bias` verdict selected when difference persists after controls.
    15. `not_enough_evidence` verdict selected when sample size is insufficient.
    16. Sensitive attribute safe wording applied.
    17. Role/context split calculated.
    18. No false "same qualifications" claim in output text.
    19. Coarse grouping/banding acknowledged without exact matching claims.
  - Full suite status: **180 passed, 0 failures, 5 warnings** (`pytest`).
- **Frontend Validation**:
  - `npm run lint`: **0 errors, 75 warnings** (clean lint).
  - `npm run build`: **0 errors** (production Vite bundle built successfully in 400ms).

---

## 11. Manual E2E Test Workflow
Follow these steps to manually test the complete feature:

1. **Start application** (both frontend on `http://localhost:5173` and backend on `http://localhost:5001` are already running).
2. **Upload Dataset**:
   - Navigate to `/upload`.
   - Upload a test CSV (e.g., student admission or candidate hiring data).
3. **Configure Dataset Bias Audit**:
   - Navigate to `/fairness-config`.
   - **Step 1**: Select Decision Context (e.g., `Hiring`).
   - **Step 2**: Confirm Outcome Column & Positive Decision Label (e.g., `Selected = 1`).
   - **Step 3**: Confirm Group Being Checked (e.g., `Education` or `Gender`). Verify safe flag note appears if sensitive.
   - **Step 4**: Verify that the selected group, outcome, and ID columns are **NOT** available in control factors. Select up to 3 factors (e.g., `Marks`, `Experience`). Verify selection caps at 3.
   - **Step 5**: Select Role / Context column (or leave as "Analyze entire dataset together").
   - **Step 6**: Answer Missing Decision Factors (e.g., select "Yes" or "No known missing factors").
   - **Step 7**: Click "Run Dataset Bias Audit".
4. **Inspect Fairness Audit Page (`/fairness`)**:
   - Verify top card displays **"WHAT XPLAIN FOUND"** with one of the 4 plain-English verdicts.
   - Verify the 4 clean metric pills appear (*Difference in selection rates*, *Selection difference after considering similar candidates*, *Candidates included in comparison*, *How reliable is this finding?*).
   - Verify jargon (e.g., "stratification", "weighted adjusted gap", "p-value") is **NOT** present in primary view.
   - Review *"What does this mean?"* and *"What does this NOT mean?"* callouts.
   - Inspect *"Comparison of Similar Candidates"* breakdown table.
   - Click *"View technical details"* to verify expandable drawer shows statistical parameters (sample sizes, standard error, 95% confidence interval, robustness check).
5. **Continue Workflow**:
   - Click *"Proceed to Model Performance"* $\to$ train or evaluate model.
   - Navigate to *Model Fairness* $\to$ verify separate evaluation of model predictions.
   - Navigate to *SHAP* and *LIME* $\to$ verify feature attribution works seamlessly.
   - Navigate to *Report* $\to$ generate report and verify Section 3 includes the executive summary of Dataset Bias Audit 2.0.

---

## 12. Manual Verification Checklist
- [ ] Confusing technical terms ("stratification", "disparity", "weighted adjusted gap") do not appear in primary UI cards.
- [ ] Group column cannot be selected as a control factor.
- [ ] ID columns and outcome column cannot be selected as control factors.
- [ ] Max 3 control factors constraint is enforced.
- [ ] Minimum sample size ($N < 30$) displays clear user-friendly explanation ("Some groups were not included because there were too few candidates to make a reliable comparison").
- [ ] Candidates included in comparison percentage is reported clearly.
- [ ] Missing factor response ("Yes" / "Not sure") visibly reduces evidence strength.
- [ ] Sensitive attribute warning uses safe, non-causal language (no "discrimination" claim).
- [ ] Dataset limitation notice is visible on both UI and PDF report.
- [ ] Navigation through Model Performance, Model Fairness, SHAP, LIME, Insights, and Report is fully operational.
