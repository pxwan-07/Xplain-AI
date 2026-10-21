# Xplain AI — User-Friendly UX Simplification Pass

## 1. UX Problems Identified
During user testing with non-technical business and faculty stakeholders, several critical usability barriers were identified:
- **Excessive Data Science Jargon**: Technical terminology such as *stratification*, *disparity*, *weighted adjusted gap*, *control factors*, *protected attributes*, *cardinality*, and mathematical formulas like `(TP + TN) / Total` dominated the primary UI, creating confusion.
- **Alarming & Premature Sensitivity Warnings**: Flags such as *"Potential Sensitive Attribute"* caused anxiety and gave false impressions of accusations or legal liability before any analysis had occurred.
- **Form Fatigue & Unclear Choices**: The setup process felt like configuring a complex ML pipeline rather than confirming AI findings. Users were forced to choose between raw column names and data types (e.g., `float64`, `object`) without clear reasons.
- **Developer-Centric Performance & Explainability**: Model Performance presented raw confusion matrix calculations, SHAP displayed "Global Feature Importance", and LIME asked users to choose an "Instance Index" with contribution probabilities.
- **Unclear Narrative Hierarchy**: Pages presented numerous visually equal cards without a dominating conclusion answering *"What did Xplain find?"* in simple English.

---

## 2. Product Philosophy: "AI Discovers & Explains, User Confirms & Decides"
Xplain does not require the user to understand data science, statistics, or the internal schema of their dataset. Instead:
1. Xplain automatically analyzes the uploaded dataset.
2. Xplain explains its discoveries in plain, human English.
3. The user confirms or easily alters the recommendation.
4. Xplain performs the audit and presents plain-English findings with responsible non-causal guardrails.
5. All technical metrics, formulas, and confidence intervals remain available inside collapsible **"Technical details"** drawers for expert review.

---

## 3. Pages Changed & Key Enhancements

### A. Fairness Configuration (`frontend/src/pages/FairnessConfig.jsx`)
- **Step 1: "1. What is this data about?"**: Replaced "Decision Context" with clear plain-English choices (Hiring, Scholarship, Loan approval, Promotion, Admission, Other) and an intuitive example ("For example, choose Hiring if the rows represent people who applied for jobs").
- **Step 2: "2. What decision are we checking?"**: Shows AI recommendation badge (*"Xplain recommends: hired"* with reason *"This column appears to contain the final hiring decision"*), clear dropdown (*"Which column contains the final decision?"*), and human-friendly positive label prompt (*"Which value means the person was selected? (e.g. 1 or Yes = Selected)"*).
- **Step 3: "3. Which groups should we compare?"**: AI-first recommendation hero (*"Xplain recommends: Education"* with reason *"Your data contains groups such as CSE and MCA. Xplain can check whether these groups were selected at different rates."*). Features one-click confirmation (*"Use Education"*) alongside an optional toggle (*"Choose another group"*), avoiding alarming sensitivity warnings.
- **Step 4: "4. What should we compare people on?"**: AI automatically recommends up to 3 measurable qualifications (e.g., Test Score, Experience) with clear rationale (*"People with similar test scores can be compared"*). Group, decision, and ID columns are automatically excluded with plain explanations. Raw `float64`/`object` badges removed from primary view.
- **Step 5: "5. Are these people being considered for different roles?"**: Plain-English role detection (*"Xplain found a Role column: job_role. People applying for different roles may have different requirements..."*) with binary choices (*"Yes, compare separately by role"* vs *"No, compare everyone together"*).
- **Step 6: "6. Is anything important missing from this data?"**: Plain options (*"Nothing important is missing"*, *"Yes, something may be missing"*, *"I'm not sure"*), with explicit reassurance that *"Not sure is completely okay"*.
- **Step 7: "Advanced settings"**: Collapsed technical parameters (minimum candidate threshold and baseline reference group).
- **Confirmation & Action**: Clean summary card showing what Xplain will check before running, followed by the action button: **[ Check for Selection Bias ]**.

### B. Fairness Audit (`frontend/src/pages/FairnessAudit.jsx`)
- **Primary Hero**: Prominently titled **"WHAT DID XPLAIN FIND?"** with one of the 4 plain verdicts.
- **"What Xplain compared" Card**: Immediate visual summary of groups compared, decision outcome checked, and comparison factors used.
- **"What does this mean?" & "What does this NOT mean?"**: Plain-English educational callouts explicitly clarifying that statistical correlation is not proof of discrimination.
- **Metric Badges**:
  - *"Overall selection difference"* (instead of raw disparity)
  - *"Selection difference among similar candidates"* (instead of weighted adjusted gap)
  - *"Candidates included in the comparison"* (instead of comparable coverage)
  - *"How reliable is this finding?"* (instead of evidence strength)
- **Comparison Table**: Re-titled to **"How similar candidates were selected"** with human-friendly columns and status badges.
- **Collapsed Technical Details**: Multi-run robustness checks, 95% confidence intervals, and margins of error moved to collapsible progressive disclosure.

### C. Data Health (`frontend/src/pages/DataHealth.jsx`)
- Column cards answer: **"What is in this column?"**, **"How it helps"**, and **"Model impact"** in plain English.
- Identifiers clearly labeled: *"Many different unique values • Likely an identifier • Excluded from fair comparisons."*
- Numerical scores clearly labeled: *"Numeric score • Useful for comparing candidates with similar scores."*
- Groups clearly labeled: *"Contains groups such as ... • Can be used to compare selection rates."*
- Raw mathematical stats, variance, and outlier charts placed under **"Technical details"**.

### D. Data Preprocessing (`frontend/src/pages/Preprocessing.jsx`)
- Title: **"What Xplain Did With Your Data"**.
- 3 Clear Summary Cards:
  - *"Missing values — How they are handled"* (median imputation or omission)
  - *"Unusable columns — Excluded from decisions"* (identifier columns removed to prevent distortion)
  - *"Text categories — Grouped for comparison"* (clean grouping for comparisons)
- Technical sklearn transformers remain accessible inside collapsible sections.

### E. Model Performance (`frontend/src/pages/ModelPerformance.jsx`)
- Title: **"How well did the model perform?"**.
- Subtitle: *"Xplain trained a model using your dataset and evaluated its predictions on held-out test records."*
- **What the model got right vs wrong**: High-level card showing total correct vs misclassified candidates in plain numbers.
- **Performance Measures Table**:
  - *Overall Accuracy*: "Overall percentage of predictions the model got right."
  - *When Predicting Selection (Precision)*: "When the model predicts someone will be selected, how often is it correct?"
  - *Finding Actual Selections (Recall)*: "How many of the people who were actually selected did the model identify?"
  - *Balanced Score (F1)*: "Balanced score considering both positive prediction accuracy and missed cases."
- Developer dashboard formulas `(TP + TN) / Total` and raw confusion matrices moved strictly inside collapsed **"Technical details"**.

### F. SHAP Analysis (`frontend/src/pages/SHAPAnalysis.jsx`)
- Title: **"What information influenced the model most?"**.
- Subtitle: *"This shows which columns the model relied on most when making its predictions."*
- Finding Headline: *"The model relied heavily on [Factor]."* (with explicit notice that statistical reliance does not prove real-world causation).
- Chart re-titled to: **"Most influential information"**.

### G. LIME Analysis (`frontend/src/pages/LIMEAnalysis.jsx`)
- Title: **"Why did the model make this prediction?"**.
- Selector: *"Which candidate do you want to examine?"* with chips for *"Candidate #1"*, *"Candidate #2"*, etc.
- Chart Title: **"What pushed the prediction higher or lower?"**.
- Legend: *"Pushed prediction higher (+)"* vs *"Pushed prediction lower (-)"*.

### H. Synthesis / Insights (`frontend/src/pages/Insights.jsx`)
- Title: **"What Xplain Found"**.
- 4 Clear Story Cards:
  1. *Dataset Bias* (raw vs comparable difference in plain numbers)
  2. *Model Performance* (accuracy on unseen records)
  3. *Model Decision Factors* (top factors the model relied on)
  4. *Fairness Review* (actionable review advisory)
- Actionable Section: **"What Should You Review?"** checklist.
- Technical catalog with diagnostic counts preserved in collapsed progressive disclosure.

### I. Audit Report (`frontend/src/pages/Report.jsx`)
- Title: **"Xplain AI — Audit Summary"**.
- Executive Summary at top:
  - *Dataset Selection Bias* finding
  - *Model Fairness* status
  - *Model Decision Factors* status
  - *Main Finding*
  - *What Should Be Reviewed?*
  - *Important Limitation* (unmeasured qualifications disclaimer)

---

## 4. Terminology Transformation Dictionary

| Old / Technical Term | Approved User-Friendly Term | Where Applied |
| :--- | :--- | :--- |
| Decision Context | "What is this data about?" | FairnessConfig |
| Outcome Column | "What decision are we checking?" / "Which column contains the final decision?" | FairnessConfig |
| Favorable Outcome Value | "Which value means the person was selected?" | FairnessConfig |
| Group Being Checked / Sensitive Attribute | "Which groups should we compare?" (Polite note: "May be relevant to fairness review") | FairnessConfig |
| Control Factors / Confounders | "What should we compare people on?" / "Factors considered for a fair comparison" | FairnessConfig, FairnessAudit |
| Role / Context Split | "Are these people being considered for different roles?" | FairnessConfig |
| Missing Decision Factors | "Is anything important missing from this data?" | FairnessConfig |
| Run Dataset Bias Audit | "Check for Selection Bias" | FairnessConfig |
| Raw Disparity | "Overall selection difference" | FairnessAudit, Report |
| Weighted Adjusted Gap | "Selection difference among similar candidates" | FairnessAudit, Report |
| Comparable Coverage | "Candidates included in the comparison" | FairnessAudit |
| Evidence Strength | "How reliable is this finding?" | FairnessAudit, Insights |
| Comparison of Similar Candidates (Strata) | "How similar candidates were selected" | FairnessAudit |
| Global Feature Importance | "What information influenced the model most?" | SHAPAnalysis |
| Instance Index / Local Contribution | "Candidate to examine" / "What pushed the prediction higher or lower?" | LIMEAnalysis |
| Audit Insight Engine | "What Xplain Found" | Insights |
| Technical equations: (TP+TN)/Total | "Overall Accuracy — Overall percentage of predictions the model got right" | ModelPerformance |

---

## 5. What Remains Technically Available (Progressive Disclosure)
None of the underlying analytical or statistical capabilities have been removed:
- Exact harmonic sample weighting for comparable candidate strata.
- 95% confidence intervals and standard errors.
- 3-way binning robustness analysis (direction & spread $\le 5$ percentage points).
- Automatic evidence strength degradation when missing factors are reported.
- Confusion matrix true positives, false alarms, and misses.
- SHAP Tree/Kernel beeswarm data and numerical attribution scores.
- LIME local linear coefficients and prediction probabilities.
- Diagnostic logs and issue severity counts.

All of these are cleanly housed under collapsible **"Technical details"** sections across all pages.

---

## 6. Manual Testing Checklist
1. **Upload Dataset** (`/upload`):
   - Upload sample CSV (e.g., student admission or candidate hiring data).
2. **Data Health** (`/data-health`):
   - Verify columns explain "What is in this column?" and "How it helps".
   - Verify IDs and numerical scores are clearly distinguished.
3. **Preprocessing** (`/preprocessing`):
   - Verify header says *"What Xplain Did With Your Data"*.
   - Verify 3 action cards explain missing values, unusable columns, and text categories.
4. **Fairness Setup** (`/fairness-config`):
   - Step 1: Confirm data context (e.g., "Hiring").
   - Step 2: Confirm decision column recommendation and positive label ("Yes = Selected").
   - Step 3: Check that AI recommends the primary comparison group (e.g., "Education") with explanation.
   - Step 4: Check that AI recommends comparison factors (e.g., "Test Score", "Experience") without raw `float64` tags.
   - Step 5: Check role recommendation ("Yes, compare separately by role" vs "No, compare everyone together").
   - Step 6: Select missing factors answer.
   - Review pre-run summary card and click **"Check for Selection Bias"**.
5. **Fairness Audit** (`/fairness-audit`):
   - Verify hero displays **"WHAT DID XPLAIN FIND?"** with plain-English verdict.
   - Verify the 4 metric pills (*Overall selection difference*, *Selection difference among similar candidates*, *Candidates included in the comparison*, *How reliable is this finding?*).
   - Verify table is titled *"How similar candidates were selected"*.
   - Verify technical details remain collapsed.
6. **Model Performance** (`/model-performance`):
   - Verify title is *"How well did the model perform?"*.
   - Verify "What the model got right" vs "What the model got wrong" summary.
   - Verify Measure / Result / Simple Meaning table.
7. **SHAP & LIME** (`/shap`, `/lime`):
   - Verify SHAP shows *"What information influenced the model most?"* and *"Most influential information"*.
   - Verify LIME shows *"Why did the model make this prediction?"* and *"What pushed the prediction higher or lower?"*.
8. **Insights & Report** (`/insights`, `/report`):
   - Verify Insights shows *"What Xplain Found"* (4 clean cards) and *"What Should You Review?"*.
   - Verify Report displays *"Xplain AI — Audit Summary"* at top with plain findings and download button.
