Xplain AI — Bias Test Datasets

These datasets are synthetic and intentionally created for testing Xplain's
dataset-bias audit.

1. 01_biased_hiring_cse_vs_mca.csv
   - CSE vs MCA hiring dataset.
   - Selection probability intentionally favors CSE.
   - Contains score, skills, experience and projects for controlled comparison.

2. 02_biased_hiring_gender.csv
   - Male vs Female selection dataset.
   - Historical selection probability intentionally favors Male.

3. 03_biased_hiring_region.csv
   - North/South/East/West selection dataset.
   - Historical selection probability intentionally favors North.

4. 04_biased_hiring_education.csv
   - MCA/BTech/BSc/MTech selection dataset.
   - Historical selection probability favors BTech/MTech.

5. 05_strong_controlled_cse_vs_mca_bias.csv
   - Strongest test for Xplain's controlled comparison.
   - Both CSE and MCA have the same score/skills/experience/project distributions.
   - Hiring probability is intentionally much higher for CSE.
   - This should be the primary dataset for testing:
     "difference remains among candidates with similar qualifications."

Important:
These are synthetic test datasets. They do not represent real-world hiring data.
