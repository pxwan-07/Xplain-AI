/**
 * Interpretation Utility
 * Grounded, factual interpretation service that generates human-readable
 * structured explanations from real computed results without hardcoding or fabricating AI outputs.
 */

/**
 * Categorize a column type for user-friendly display
 */
export function getFriendlyDataType(dtype, columnName = '') {
  const dt = String(dtype).toLowerCase();
  const name = String(columnName).toLowerCase();

  // Identifier heuristics
  if (
    name.endsWith('_id') || 
    name === 'id' || 
    name.includes('uuid') || 
    name.includes('guid') || 
    name.includes('ssn') ||
    name.includes('ticket') ||
    name.includes('passengerid')
  ) {
    return {
      type: 'Identifier',
      meaning: 'Unique record identifier',
      isId: true,
      badgeColor: 'var(--orange)'
    };
  }

  if (dt.includes('int') || dt.includes('float') || dt.includes('number')) {
    return {
      type: 'Number',
      meaning: 'Numerical quantitative value',
      isNumber: true,
      badgeColor: 'var(--blue)'
    };
  }

  if (dt.includes('bool')) {
    return {
      type: 'Yes/No',
      meaning: 'Binary true/false value',
      isBoolean: true,
      badgeColor: 'var(--teal)'
    };
  }

  if (dt.includes('date') || dt.includes('time')) {
    return {
      type: 'Date / Time',
      meaning: 'Temporal timestamp or date',
      isDate: true,
      badgeColor: 'var(--purple)'
    };
  }

  return {
    type: 'Category',
    meaning: 'Group or text label',
    isCategory: true,
    badgeColor: 'var(--indigo)'
  };
}

/**
 * Classify a candidate attribute for fairness selection
 */
export function getFairnessAttributeGuidance(columnName, profile = null, qualificationColumns = []) {
  const name = String(columnName).toLowerCase().trim();
  const dtype = profile?.data_type ? String(profile.data_type).toLowerCase() : '';
  const uniqueCount = profile?.unique_count;
  const uniquePct = profile?.unique_percentage;

  // 1. Definite identifiers
  if (
    name.endsWith('_id') ||
    name === 'id' ||
    name.includes('uuid') ||
    name.includes('guid') ||
    name.includes('ticket') ||
    name.includes('passengerid') ||
    name.includes('account_number') ||
    name.includes('candidate_no') ||
    name.includes('employee_no') ||
    name.includes('ssn') ||
    (uniquePct && uniquePct > 70 && uniqueCount > 30)
  ) {
    return {
      status: 'warning',
      badge: 'NOT RECOMMENDED',
      recommendation: 'Identifier Column',
      description: 'Looks like an identifier. It does not represent a meaningful comparison group.',
      isRecommended: false,
      isId: true
    };
  }

  // 1b. Model prediction / downstream probability columns
  if (
    name.includes('prediction') ||
    name.includes('probability') ||
    name.includes('predicted') ||
    name.includes('proba') ||
    name.includes('y_pred') ||
    name.includes('y_hat') ||
    name.includes('propensity')
  ) {
    return {
      status: 'warning',
      badge: 'MODEL OUTPUT',
      recommendation: 'Downstream Output',
      description: 'Appears to be a model prediction or probability. Not recommended as a pre-decision comparison factor.',
      isRecommended: false,
      isPrediction: true
    };
  }

  // 2. Discovered qualification or performance columns (e.g. score, skills, experience, gpa, salary)
  const qualificationKeywords = [
    'score', 'skill', 'skills', 'experience', 'interview', 'gpa', 'cgpa',
    'exam', 'test', 'rating', 'grade', 'income', 'salary', 'credit_score',
    'performance', 'assessment', 'marks', 'tenure'
  ];
  const isQualCol = (Array.isArray(qualificationColumns) && qualificationColumns.some(q => (q.column || q) === columnName)) ||
                    qualificationKeywords.some(k => name.includes(k));

  if (isQualCol) {
    return {
      status: 'info',
      badge: 'USE AS QUALIFICATION',
      recommendation: 'Controlled Variable',
      description: 'Useful for comparing candidates with similar performance or observed qualifications.',
      isRecommended: false,
      isQualification: true
    };
  }

  // 3. High-priority demographic / protected attributes
  const demographicKeywords = [
    'gender', 'sex', 'race', 'ethnicity', 'department', 'dept', 
    'region', 'country', 'state', 'location', 'age', 'age_group', 
    'marital', 'education', 'degree', 'religion', 'disability', 'campus'
  ];

  if (demographicKeywords.some(k => name.includes(k))) {
    return {
      status: 'success',
      badge: 'RECOMMENDED',
      recommendation: 'Candidate Group',
      description: `Contains groups (such as ${name}) that can be compared for outcome or selection differences.`,
      isRecommended: true
    };
  }

  // 4. Numerical variables
  if (dtype.includes('float') || dtype.includes('int')) {
    return {
      status: 'info',
      badge: 'NUMERICAL VARIABLE',
      recommendation: 'Select with intent',
      description: 'Continuous numerical variable; select only if you intentionally compare binned groups.',
      isRecommended: false
    };
  }

  // 5. General categorical columns with moderate cardinality
  if (uniqueCount && uniqueCount <= 20) {
    return {
      status: 'success',
      badge: 'RECOMMENDED',
      recommendation: 'Categorical Group',
      description: `${uniqueCount} distinct groups available for selection disparity comparison.`,
      isRecommended: true
    };
  }

  return {
    status: 'neutral',
    badge: 'OPTIONAL GROUP',
    recommendation: 'Verify suitability',
    description: 'Ensure this column represents demographic, educational, or cohort groups before auditing.',
    isRecommended: false
  };
}

/**
 * Interpret Dataset Overview
 */
export function getDatasetOverviewInterpretation(dataset, quality = null) {
  if (!dataset) return null;

  const rows = dataset.num_rows || dataset.rows || 0;
  const cols = dataset.num_columns || dataset.columns?.length || 0;
  const types = dataset.data_types || {};

  let numCount = 0;
  let catCount = 0;
  let idCount = 0;

  Object.entries(types).forEach(([col, dt]) => {
    const f = getFriendlyDataType(dt, col);
    if (f.isId) idCount++;
    else if (f.isNumber) numCount++;
    else catCount++;
  });

  const missingCells = quality?.summary?.missing_cells || 0;
  const missingCols = quality?.missing_analysis?.filter(m => m.missing_count > 0)?.length || 0;

  let glanceSummary = `Your dataset contains ${rows.toLocaleString()} records across ${cols} columns. `;
  if (numCount > 0 && catCount > 0) {
    glanceSummary += `We identified ${numCount} numerical attributes, ${catCount} categorical groups${idCount > 0 ? `, and ${idCount} likely identifier columns` : ''}. `;
  }

  let preparationNote = '';
  if (missingCells > 0) {
    preparationNote = `${missingCols} column${missingCols > 1 ? 's' : ''} contain missing values (${missingCells.toLocaleString()} empty cells). The preprocessing pipeline can handle missing values and encode categories before training.`;
  } else {
    preparationNote = 'No missing values were detected. Preprocessing may still encode categorical variables and scale numerical features.';
  }

  return {
    what_is_this: 'Dataset Overview provides an initial structural inventory of your uploaded data, identifying columns, formats, and ready-to-audit records.',
    headline: `${rows.toLocaleString()} Records & ${cols} Columns Cataloged`,
    summary: glanceSummary,
    why_it_matters: 'Validating data scale and column semantics early ensures you select meaningful attributes for fairness checks and avoid accidental data leakage.',
    preparation_note: preparationNote,
    bottom_line: missingCells > 0 
      ? 'Your dataset is loaded and ready for quality inspection. Missing values were detected and will be addressed in preprocessing.'
      : 'Your dataset is structurally complete with zero missing cells. You can proceed directly to data health and fairness configuration.'
  };
}

/**
 * Interpret Data Health
 */
export function getDataHealthInterpretation(quality, rowCount = 0) {
  if (!quality || !quality.summary) return null;

  const { status, missing_cells, missing_percentage, duplicate_rows, duplicate_percentage } = quality.summary;
  const isHealthy = status === 'Healthy' && missing_percentage < 5.0;

  let headline = isHealthy ? 'Dataset Health is Strong' : 'Data Preparation Recommended';
  let summary = '';

  if (missing_cells === 0 && duplicate_rows === 0) {
    summary = `All records are complete and unique across all columns. No data corruption or missing records were found.`;
  } else {
    const parts = [];
    if (missing_cells > 0) {
      parts.push(`${missing_cells.toLocaleString()} missing cells (${missing_percentage.toFixed(1)}% of total)`);
    }
    if (duplicate_rows > 0) {
      parts.push(`${duplicate_rows.toLocaleString()} duplicate rows (${duplicate_percentage.toFixed(1)}%)`);
    }
    summary = `Identified ${parts.join(' and ')}. These can be resolved in the preprocessing step before model training.`;
  }

  return {
    what_is_this: 'Data Health evaluates the completeness, uniqueness, and distribution of your records. It identifies missing cells, duplicates, and column variation.',
    headline,
    status: isHealthy ? 'pass' : 'warning',
    summary,
    why_it_matters: 'Raw data flaws lead to biased models or training failures. Machine learning algorithms do not clean data on their own—the preprocessing pipeline prepares the data.',
    bottom_line: isHealthy
      ? 'Your dataset is in healthy condition. Supported columns can be seamlessly processed and passed to model training.'
      : 'Your dataset requires preprocessing. Missing values and duplicates should be cleaned or imputed before training to ensure model reliability.'
  };
}

/**
 * Interpret a specific categorical column
 */
export function interpretCategoricalColumn(cat, totalRows) {
  const colName = cat.column;
  const count = cat.category_count;
  const mostFreq = cat.most_frequent;
  const pct = cat.most_frequent_percentage;
  const lowerName = colName.toLowerCase();

  const isIdentifier = (totalRows > 30 && count / totalRows > 0.6) || 
                       lowerName.endsWith('_id') || 
                       lowerName === 'id' || 
                       lowerName.includes('ticket') ||
                       lowerName.includes('passenger') ||
                       lowerName.includes('uuid') ||
                       lowerName.includes('candidate_no') ||
                       lowerName.includes('employee_no');

  if (isIdentifier) {
    return {
      isIdentifier: true,
      title: `${colName} (Likely Identifier)`,
      badge: 'Likely Identifier',
      badgeColor: 'var(--orange)',
      whatContains: 'Unique candidate identifiers or reference numbers.',
      whatNoticed: `${count} different values were found. Most values appear only once.`,
      whatMeans: 'Xplain considers this likely to be an identifier rather than a useful prediction feature.',
      modelImpact: 'Identifier-like columns can cause a model to memorize individual records instead of learning useful patterns.',
      interpretation: `${colName} contains unique values for almost every record. It identifies records rather than describing candidate qualifications.`,
      recommendation: 'Excluded from model features and fair candidate comparisons.'
    };
  }

  return {
    isIdentifier: false,
    title: colName,
    badge: `${count} Categories`,
    badgeColor: 'var(--indigo)',
    whatContains: `Contains candidate category values (e.g. "${mostFreq}").`,
    whatNoticed: `${count} distinct categories were found across all candidates.`,
    whatMeans: 'Represents demographic, educational, or organizational candidate groups.',
    modelImpact: 'Can be evaluated to check if different candidate groups experience different outcomes.',
    interpretation: `${count} distinct categories found. The most common category is "${mostFreq}", representing ${pct.toFixed(1)}% of all records.`,
    recommendation: 'Suitable for selection rate comparisons and fairness review.'
  };
}

/**
 * Generate bottom-line takeaway for Data Health
 */
export function getDataHealthTakeaway(quality, dataset) {
  if (!quality || !quality.summary) return '';
  const totalRows = dataset?.num_rows || dataset?.rows || 100;
  const idCols = quality.categorical_analysis?.filter(c => {
    const interp = interpretCategoricalColumn(c, totalRows);
    return interp.isIdentifier;
  }).map(c => c.column) || [];
  
  const hasMissing = quality.summary.missing_cells > 0;
  const hasDuplicates = quality.summary.duplicate_rows > 0;
  
  if (idCols.length > 0 && hasMissing) {
    return `Your dataset is usable for further analysis, but ${idCols.join(', ')} contains many unique values and should be treated as an identifier. Preprocessing will handle missing values and exclude identifiers from predictive modeling.`;
  } else if (idCols.length > 0) {
    return `Your dataset is usable for further analysis, but ${idCols.join(', ')} contains many unique values and should be treated as an identifier rather than a candidate qualification feature.`;
  } else if (hasMissing) {
    return `Your dataset is usable, but some values are missing across columns. Preprocessing will prepare these fields before model training.`;
  } else if (hasDuplicates) {
    return `Your dataset is usable for further analysis. A small number of duplicate records were found and can be reviewed in preprocessing.`;
  }
  return `Your dataset is in excellent condition with zero missing values or duplicate records. It is ready for preprocessing and model analysis.`;
}


/**
 * Interpret a numerical column's distribution
 */
export function interpretNumericalColumn(col) {
  const { column, mean, median, min, max } = col;

  if (mean == null || median == null) {
    return {
      title: column,
      summary: `Numeric score or measurement for each candidate.`,
      skewNote: 'Useful for comparing candidates with similar scores.',
      whatContains: 'Numeric measurement for each candidate.',
      whatMeans: 'Quantitative factor (such as test score, marks, or years of experience).',
      modelImpact: 'Useful for comparing candidates with similar scores.'
    };
  }

  return {
    title: column,
    summary: `Numeric score ranging from ${min} to ${max} (typical value: ${median.toFixed(1)}).`,
    skewNote: 'Useful for comparing candidates with similar scores to see if selection was fair.',
    whatContains: `Numeric scores ranging from ${min} to ${max}.`,
    whatMeans: 'Quantitative factor (such as test score, marks, or years of experience).',
    modelImpact: 'Useful for comparing candidates with similar scores to see if selection was fair.'
  };
}

/**
 * Interpret Fairness & Bias Audit Results
 */
export function getFairnessInterpretation(fairnessResults) {
  if (!fairnessResults) return null;

  const { status, sensitive_column, reference_group, target_column, positive_label, group_stats = [], disparities = [] } = fairnessResults;

  const isPass = status === 'no_major_disparity_detected';
  const hasInsufficient = group_stats.some(g => g.insufficient_data);

  let headline = '';
  let summary = '';
  let bottomLine = '';

  if (isPass) {
    headline = 'No Significant Bias Detected';
    summary = `Across evaluated groups in "${sensitive_column}", positive outcome rates for "${target_column} = ${positive_label}" remain within standard fairness tolerances compared to "${reference_group}".`;
    bottomLine = hasInsufficient
      ? 'No significant disparity was detected between sufficiently sized groups. However, some smaller groups contain too few records for a conclusive verdict.'
      : 'No significant difference detected between the evaluated groups based on the configured thresholds.';
  } else {
    headline = 'Potential Outcome Disparity Detected';
    // Find the most impacted group
    const warningGroups = group_stats.filter(g => {
      const d = disparities.find(x => x.group === g.group);
      return d && d.disparate_impact?.status === 'WARNING';
    });
    
    if (warningGroups.length > 0) {
      const gNames = warningGroups.map(g => g.group).join(', ');
      summary = `The historical positive outcome rate differs noticeably between groups. Specifically, ${gNames} received favorable outcomes at a rate outside standard fairness bounds when compared to ${reference_group}.`;
    } else {
      summary = `Outcome distribution differences were detected between evaluated groups when compared against "${reference_group}".`;
    }

    bottomLine = 'Outcome differences were detected between the evaluated groups. Review these disparities to ensure historical decisions align with organizational and legal fairness standards.';
  }

  return {
    what_is_this: 'Fairness Audit checks whether historical outcomes (Dataset Fairness) or model predictions (Model Fairness) differ substantially between demographic or organizational groups.',
    headline,
    status: isPass ? 'pass' : 'warning',
    summary,
    why_it_matters: 'Substantial differences in favorable outcome rates can propagate systemic bias, harm underrepresented groups, and violate regulatory guidelines (e.g. the 80% rule).',
    bottom_line: bottomLine,
    target_clarification: `The audit defines a favorable/successful result as: "${target_column}" = "${positive_label}".`,
    comparison_clarification: `Other groups are compared against "${reference_group}" (the comparison baseline group) to quantify disparities.`
  };
}

/**
 * Interpret Model Performance Metrics
 */
export function getModelPerformanceInterpretation(metrics, targetCol = '', posLabel = '') {
  if (!metrics) return null;

  const acc = metrics.accuracy != null ? metrics.accuracy * 100 : null;
  const prec = metrics.precision != null ? metrics.precision * 100 : null;
  const rec = metrics.recall != null ? metrics.recall * 100 : null;
  const f1 = metrics.f1 != null ? metrics.f1 * 100 : null;
  const roc = metrics.roc_auc != null ? metrics.roc_auc : null;

  let headline = 'Model Performance Evaluated';
  let status = 'info';
  let summary = '';
  let bottomLine = '';

  if (acc !== null) {
    if (acc >= 80) {
      headline = `Strong Accuracy (${acc.toFixed(1)}%) on Unseen Test Data`;
      status = 'pass';
    } else if (acc >= 65) {
      headline = `Moderate Accuracy (${acc.toFixed(1)}%) on Test Data`;
      status = 'info';
    } else {
      headline = `Lower Accuracy (${acc.toFixed(1)}%) on Test Data`;
      status = 'warning';
    }

    const precStr = prec !== null ? `${prec.toFixed(0)}%` : 'N/A';
    const recStr = rec !== null ? `${rec.toFixed(0)}%` : 'N/A';

    summary = `The model correctly predicts outcomes for approximately ${acc.toFixed(1)}% of held-out test records. Precision is ${precStr} (accuracy of positive calls) and recall is ${recStr} (share of actual positive cases found).`;

    if (rec !== null && prec !== null && rec < 60 && prec >= 70) {
      bottomLine = 'The model is conservative: when it predicts a positive outcome it is often correct, but it misses a notable portion of actual positive cases.';
    } else if (rec !== null && prec !== null && prec < 60 && rec >= 70) {
      bottomLine = 'The model captures most positive cases, but produces a higher rate of false alarms (lower precision).';
    } else {
      bottomLine = `The baseline model achieves solid predictive utility on unseen test records (${acc.toFixed(1)}% accuracy), providing a reliable foundation for explainability auditing.`;
    }
  }

  let plainMeaning = 'The model shows good overall predictive performance, but performance should be considered together with the fairness results.';
  if (acc !== null) {
    if (acc >= 75) {
      plainMeaning = 'The model performs well on the held-out test data. The next step is to check whether it treats different groups fairly.';
    } else if (acc >= 60) {
      plainMeaning = 'The model shows moderate predictive performance. It provides a reasonable baseline, but its predictions and fairness results should be considered together.';
    } else {
      plainMeaning = 'The model has limited predictive performance. Its fairness and explainability results should therefore be interpreted with caution.';
    }
  }

  return {
    what_is_this: 'Model Performance measures how accurately the model predicts outcomes on a held-out test dataset that the model never saw during training.',
    headline,
    status,
    summary,
    plainMeaning,
    why_it_matters: 'High accuracy alone does not guarantee fairness or reliability. Balancing precision and recall ensures that positive opportunities are neither falsely withheld nor mistakenly granted.',
    bottom_line: bottomLine
  };
}

/**
 * Interpret Dataset Bias Audit (The 4-Question Hero Framework)
 */
export function getDatasetBiasAuditSummary(fairnessResults) {
  if (!fairnessResults) return null;

  const {
    status,
    sensitive_column,
    protected_columns,
    reference_group,
    target_column,
    positive_label,
    group_stats = [],
    disparities = [],
    conditional_disparity
  } = fairnessResults;

  const checkedGroupLabel = protected_columns?.length > 1 
    ? protected_columns.join(' × ') 
    : (sensitive_column || 'Selected Groups');

  // Check if Dataset Bias Audit 2.0 payload is available
  const dba = fairnessResults.dataset_bias_audit;
  if (dba) {
    const vKey = dba.verdict?.key || 'not_enough_evidence';
    let badgeTone = 'pass';
    if (vKey === 'potential_bias') badgeTone = 'warning';
    else if (vKey === 'not_enough_evidence') badgeTone = 'neutral';
    else if (vKey === 'difference_explained') badgeTone = 'pass';

    const topShareGroups = [...group_stats].sort((a, b) => b.count - a.count);
    const q1_representation = {
      title: '1. Who is in the dataset?',
      groups: topShareGroups.map(g => ({
        name: g.group,
        count: g.count,
        percentage: g.percentage,
        isRef: g.group === dba.reference_group
      })),
      summary: 'Describes who is represented in this dataset. Representation differences alone do not prove bias.'
    };

    const q2_selection = {
      title: '2. Were groups selected at different rates?',
      topGroup: { name: dba.reference_group, rate: (group_stats.find(g => String(g.group) === String(dba.reference_group))?.positive_rate || 0).toFixed(1) },
      bottomGroup: { name: dba.comparison_group, rate: (group_stats.find(g => String(g.group) === String(dba.comparison_group))?.positive_rate || 0).toFixed(1) },
      diffPoints: (dba.overall_selection_difference || 0).toFixed(1),
      summary: `${dba.reference_group} candidates had an overall selection rate of ${(group_stats.find(g => String(g.group) === String(dba.reference_group))?.positive_rate || 0).toFixed(1)}%, compared to ${(group_stats.find(g => String(g.group) === String(dba.comparison_group))?.positive_rate || 0).toFixed(1)}% for ${dba.comparison_group}. Overall difference: ${(dba.overall_selection_difference || 0).toFixed(1)} percentage points.`
    };

    const q3_similar = {
      title: '3. What happens when comparing similar candidates?',
      status: vKey,
      badge: dba.verdict?.badge,
      summary: dba.verdict?.explanation,
      qualFeatures: dba.control_factors || [],
      similarDiff: dba.similar_candidates_selection_difference,
      coveragePct: dba.candidates_included_percentage,
      strata: dba.strata_details || []
    };

    const q4_model_risk = {
      title: '4. Why does this matter?',
      headline: 'A predictive machine learning model may learn and carry forward this historical selection pattern.',
      riskNote: vKey === 'potential_bias'
        ? `Because ${dba.reference_group} candidates were selected more often even after considering similar available factors, a model trained on this historical data could learn an unfair association.`
        : vKey === 'difference_explained'
        ? `Because the historical difference becomes much smaller after considering decision-relevant factors, model training risks can be mitigated by ensuring features are balanced.`
        : 'Observational dataset patterns inform training risks before deployment.'
    };

    return {
      isV2: true,
      dba,
      verdict: vKey,
      statusBadge: dba.verdict?.badge || 'Dataset Bias Audit',
      badgeTone,
      checkedGroupLabel,
      reference_group: dba.reference_group,
      comparison_group: dba.comparison_group,
      target_column,
      positive_label,
      q1_representation,
      q2_selection,
      q3_similar,
      q4_model_risk,
      finalFinding: dba.verdict?.finding,
      bottomLine: dba.verdict?.explanation,
      safe_disclaimer: dba.verdict?.safe_disclaimer,
      evidence_strength: dba.evidence_strength,
      confidence: dba.confidence,
      robustness: dba.robustness,
      missing_factors: dba.missing_factors,
      safe_attribute_note: dba.safe_attribute_note,
      dataset_limitation_note: dba.dataset_limitation_note
    };
  }

  // Fallback for legacy results
  // Valid groups
  const validGroups = group_stats.filter(g => !g.insufficient_data);
  const allInsufficient = validGroups.length < 2 && group_stats.length > 0;

  // Sort groups by positive rate descending
  const sortedByRate = [...validGroups].sort((a, b) => (b.positive_rate || 0) - (a.positive_rate || 0));
  const topGroup = sortedByRate[0] || group_stats[0];
  const bottomGroup = sortedByRate.length > 1 ? sortedByRate[sortedByRate.length - 1] : group_stats[group_stats.length - 1];

  // Differences
  const rateDiff = (topGroup && bottomGroup && topGroup !== bottomGroup) 
    ? Math.max(0, topGroup.positive_rate - bottomGroup.positive_rate) 
    : 0;

  // Disparity warning flag from disparities array
  const hasWarning = disparities.some(d => 
    d.disparate_impact?.status === 'WARNING' || 
    d.demographic_parity_difference?.status === 'WARNING'
  );

  // Controlled comparison details
  const condAvail = conditional_disparity?.available;
  const condPersists = conditional_disparity?.disparity_persists_in_strata;
  const qualFeatures = conditional_disparity?.qualification_features || [];

  // Determine overall verdict
  let verdict = 'no_clear_bias';
  let statusBadge = 'No Clear Selection Bias Detected';
  let badgeTone = 'pass';

  if (allInsufficient) {
    verdict = 'insufficient_data';
    statusBadge = 'Not Enough Data to Conclude';
    badgeTone = 'neutral';
  } else if (hasWarning || (rateDiff >= 15 && topGroup && bottomGroup && topGroup !== bottomGroup)) {
    verdict = 'potential_bias';
    statusBadge = 'Potential Selection Bias Detected';
    badgeTone = 'warning';
  }

  // Q1: Representation
  const topShareGroups = [...group_stats].sort((a, b) => b.count - a.count);
  const q1_representation = {
    title: '1. Who is in the dataset?',
    groups: topShareGroups.map(g => ({
      name: g.group,
      count: g.count,
      percentage: g.percentage,
      isRef: g.group === reference_group
    })),
    summary: 'This describes who is represented in the dataset. Representation alone does not prove bias.'
  };

  // Q2: Selection Outcome
  let q2_selection = {
    title: '2. Were groups selected at different rates?',
    topGroup: topGroup ? { name: topGroup.group, rate: topGroup.positive_rate.toFixed(1) } : null,
    bottomGroup: (bottomGroup && bottomGroup !== topGroup) ? { name: bottomGroup.group, rate: bottomGroup.positive_rate.toFixed(1) } : null,
    diffPoints: rateDiff.toFixed(1),
    summary: ''
  };

  if (topGroup && bottomGroup && topGroup.group !== bottomGroup.group) {
    if (rateDiff >= 5) {
      q2_selection.summary = `${topGroup.group} candidates were selected more often (${topGroup.positive_rate.toFixed(1)}%) than ${bottomGroup.group} candidates (${bottomGroup.positive_rate.toFixed(1)}%). Difference: ${rateDiff.toFixed(1)} percentage points.`;
    } else {
      q2_selection.summary = `Selection rates are closely aligned across evaluated groups (${topGroup.positive_rate.toFixed(1)}% vs ${bottomGroup.positive_rate.toFixed(1)}%).`;
    }
  } else {
    q2_selection.summary = 'Outcomes are distributed evenly across evaluated groups.';
  }

  // Q3: Similar candidate check
  let q3_similar = {
    title: '3. What happens when candidates are similar?',
    status: 'unavailable',
    badge: 'Unavailable',
    summary: '',
    qualFeatures,
    strata: conditional_disparity?.strata || []
  };

  if (condAvail && condPersists) {
    q3_similar.status = 'persists';
    q3_similar.badge = 'Potential bias remains';
    q3_similar.summary = `Among candidates with similar qualifications (controlled for observed indicators: ${qualFeatures.join(', ')}), ${topGroup?.group || 'higher-rated'} candidates were still selected more often.`;
  } else if (condAvail && !condPersists) {
    q3_similar.status = 'reduced';
    q3_similar.badge = 'Disparity explained or reduced';
    q3_similar.summary = `When comparing candidates with similar qualifications (controlled for observed indicators: ${qualFeatures.join(', ')}), the selection difference was substantially reduced or explained by qualification indicators.`;
  } else {
    q3_similar.status = 'not_available';
    q3_similar.badge = 'Not enough data for matching';
    q3_similar.summary = conditional_disparity?.reason || 'Not enough numerical qualification indicators or stratified data to perform a controlled comparison.';
  }

  // Q4: Model Risk
  const q4_model_risk = {
    title: '4. Why does this matter?',
    headline: 'Machine-learning models learn patterns from historical data.',
    riskNote: verdict === 'potential_bias'
      ? `Because ${topGroup?.group || 'certain'} candidates were historically selected more often, a model trained on this dataset may learn that ${checkedGroupLabel} is associated with positive selection and could carry this historical pattern forward.`
      : `If historical selection rates are balanced, a model is less likely to pick up an artificial preference based on ${checkedGroupLabel}.`
  };

  // One final finding
  let finalFinding = '';
  if (allInsufficient) {
    finalFinding = 'Xplain could not reliably determine whether selection bias exists because some groups have too few records.';
  } else if (verdict === 'potential_bias') {
    if (condAvail && condPersists) {
      finalFinding = `Potential selection bias detected: ${topGroup?.group} candidates were selected more often than ${bottomGroup?.group} candidates, and the difference remained among candidates with similar qualifications.`;
    } else if (condAvail && !condPersists) {
      finalFinding = `Potential selection imbalance observed: ${topGroup?.group} candidates had higher overall selection rates, but the difference was substantially reduced when comparing candidates with similar qualifications.`;
    } else {
      finalFinding = `Potential selection imbalance detected: ${topGroup?.group} candidates were selected more often than ${bottomGroup?.group} candidates in the historical dataset.`;
    }
  } else {
    finalFinding = 'No clear selection bias was detected in the available data based on configured thresholds.';
  }

  // Bottom line
  let bottomLine = '';
  if (verdict === 'potential_bias') {
    bottomLine = `Review historical selection patterns across ${checkedGroupLabel} before model training. An unaddressed selection disparity may be learned and perpetuated by future predictive models.`;
  } else if (allInsufficient) {
    bottomLine = 'Collect more representative records before using this dataset for high-impact decision models.';
  } else {
    bottomLine = `No significant selection disparity was detected across ${checkedGroupLabel} groups. You may proceed to baseline model training.`;
  }

  return {
    verdict,
    statusBadge,
    badgeTone,
    checkedGroupLabel,
    reference_group,
    target_column,
    positive_label,
    q1_representation,
    q2_selection,
    q3_similar,
    q4_model_risk,
    finalFinding,
    bottomLine
  };
}

/**
 * Interpret SHAP Global Feature Importance
 */
export function getShapInterpretation(shapResults) {
  if (!shapResults || !shapResults.available) return null;

  const globalImp = shapResults.summary?.global_importance || [];
  if (globalImp.length === 0) return null;

  const top1 = globalImp[0]?.feature || 'Unknown';
  const top2 = globalImp[1]?.feature;
  const top3 = globalImp[2]?.feature;

  let topSummary = `"${top1}" was the strongest driver of model decisions across the dataset.`;
  if (top2 && top3) {
    topSummary = `"${top1}" and "${top2}" were the primary drivers of model decisions, followed by "${top3}".`;
  } else if (top2) {
    topSummary = `"${top1}" and "${top2}" had the strongest influence on model predictions.`;
  }

  return {
    what_is_this: 'SHAP explains which columns influenced the model most when making predictions across the dataset.',
    headline: `Which columns influenced the model most?`,
    top_driver: top1,
    status: 'pass',
    summary: topSummary,
    causation_note: 'Influence indicates predictive importance for the model algorithm; it does not prove real-world causation.',
    why_it_matters: 'Understanding overall feature influence ensures the model relies on justifiable, relevant criteria rather than inappropriate proxies or noise.',
    bottom_line: `Predictions across the dataset are primarily guided by ${top1}${top2 ? ` and ${top2}` : ''}. Verify that these high-leverage features align with domain ethics.`
  };
}

/**
 * Interpret LIME Local Explanation
 */
export function getLimeInterpretation(limeResults, activeSample) {
  if (!activeSample || !activeSample.explanations) return null;

  const exps = activeSample.explanations || [];
  const posFactors = exps.filter(e => (e.weight || e.lime_weight || 0) > 0).map(e => e.feature);
  const negFactors = exps.filter(e => (e.weight || e.lime_weight || 0) < 0).map(e => e.feature);

  const predLabel = activeSample.prediction !== undefined ? String(activeSample.prediction) : 'Predicted';
  const conf = activeSample.probability !== undefined ? `${(activeSample.probability * 100).toFixed(0)}%` : null;

  let summary = `For this individual record (Row #${activeSample.row_index + 1}), the model predicted "${predLabel}"${conf ? ` with ${conf} confidence` : ''}. `;
  if (posFactors.length > 0) {
    summary += `Factors that pushed the prediction higher included ${posFactors.slice(0, 2).join(' and ')}. `;
  }
  if (negFactors.length > 0) {
    summary += `Factors that pushed the prediction lower included ${negFactors.slice(0, 2).join(' and ')}.`;
  }

  return {
    what_is_this: 'Why did the model make this prediction? LIME explains the model’s reasoning for this one specific record.',
    headline: `Record #${activeSample.row_index + 1} Prediction: ${predLabel}`,
    confidence: conf,
    status: 'info',
    summary,
    pos_factors: posFactors,
    neg_factors: negFactors,
    causation_note: 'This explains the model’s internal reasoning for this specific record; it does not prove that the feature caused the real-world outcome.',
    why_it_matters: 'Local explanations allow stakeholders and candidates to understand specific outcomes, supporting transparency and the right to explanation.',
    bottom_line: `This prediction was influenced mainly by ${posFactors.slice(0, 2).join(' and ') || 'the observed feature values'}.`
  };
}

/**
 * Executive Summary for Audit Report
 */
export function getExecutiveAuditSummary(auditState) {
  const { fairnessResults, modelResults, shapResults, limeResults, dataset } = auditState || {};

  const datasetBias = getDatasetBiasAuditSummary(fairnessResults);

  // Model status
  const modelStatus = modelResults?.metrics
    ? `Available (${((modelResults.metrics.accuracy || 0) * 100).toFixed(1)}% test accuracy)`
    : 'Not Yet Evaluated';

  // Explainability status
  const expStatus = (shapResults?.available || limeResults?.available)
    ? 'Available (SHAP / LIME computed)'
    : 'Not Yet Evaluated';

  let mainFinding = datasetBias?.finalFinding || 'Audit underway. Upload and configure dataset to generate findings.';
  let risk = datasetBias?.q4_model_risk?.riskNote || 'Machine learning models can learn and propagate historical dataset disparities if uncorrected.';
  let nextStep = datasetBias?.bottomLine || 'Review dataset health and proceed through the audit stages.';

  return {
    datasetBiasVerdict: datasetBias?.statusBadge || 'Not Yet Evaluated',
    datasetBiasTone: datasetBias?.badgeTone || 'neutral',
    modelFairnessStatus: modelStatus,
    explainabilityStatus: expStatus,
    mainFinding,
    risk,
    nextStep,
    totalRecords: dataset?.num_rows || dataset?.rows || 'N/A',
    checkedAttribute: datasetBias?.checkedGroupLabel || 'N/A'
  };
}

/**
 * Convert technical/preprocessed feature names into human-readable labels
 * Examples:
 * - 'num__test_score' -> 'Test Score'
 * - 'num__experience_years' -> 'Experience'
 * - 'cat__education_Bachelor' -> 'Education: Bachelor'
 * - 'cat__department_Engineering' -> 'Department: Engineering'
 */
export function formatFeatureName(rawName) {
  if (!rawName || typeof rawName !== 'string') return rawName || '';
  
  let clean = rawName.trim();
  
  // Remove num__ and cat__ prefixes
  if (clean.startsWith('num__')) clean = clean.slice(5);
  else if (clean.startsWith('cat__')) clean = clean.slice(5);
  
  // Handle column_category patterns
  const parts = clean.split('_');
  if (parts.length >= 2) {
    const firstWord = parts[0];
    const rest = parts.slice(1).join(' ');
    const knownCats = ['education', 'department', 'gender', 'role', 'position', 'city', 'region', 'state', 'country', 'school', 'degree', 'race', 'status'];
    if (knownCats.includes(firstWord.toLowerCase())) {
      const capFirst = firstWord.charAt(0).toUpperCase() + firstWord.slice(1);
      const capRest = rest.split(' ').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
      return `${capFirst}: ${capRest}`;
    }
  }

  // Handle common column abbreviations/synonyms
  if (clean.toLowerCase() === 'experience_years' || clean.toLowerCase() === 'exp_years') return 'Experience';
  if (clean.toLowerCase() === 'test_score') return 'Test Score';
  if (clean.toLowerCase() === 'interview_score') return 'Interview Score';

  // General formatting: replace underscores with spaces and capitalize words
  return clean
    .split('_')
    .map(w => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

/**
 * Format LIME rule into a user-friendly factor description
 */
export function formatLimeRuleLabel(ruleStr) {
  if (!ruleStr || typeof ruleStr !== 'string') return ruleStr || '';
  
  let s = ruleStr.replace(/num__/g, '').replace(/cat__/g, '').trim();

  // Extract variable name from inequality expressions
  const tokens = s.split(/\s*(?:<=|>=|<|>|=)\s*/);
  const varToken = tokens.find(t => /[a-zA-Z]/.test(t));
  
  if (varToken) {
    const rawVar = varToken.trim();
    const isNegativeCheck = s.includes('<= 0.00') || s.includes('<= 0');
    const formatted = formatFeatureName(rawVar);
    if (isNegativeCheck && formatted.includes(':')) {
      const [col, val] = formatted.split(':').map(x => x.trim());
      return `${col}: Other than ${val}`;
    }
    return formatted;
  }
  
  return formatFeatureName(s);
}

/**
 * Get human-readable outcome label (e.g. "Selected" instead of 1)
 */
export function getOutcomeLabel(rawClass, positiveLabel = 'Selected', negativeLabel = 'Not Selected') {
  if (rawClass === null || rawClass === undefined) return 'Unknown';
  const str = String(rawClass).trim();
  const pos = positiveLabel || 'Selected';
  const neg = negativeLabel || 'Not Selected';
  if (str === '1' || str.toLowerCase() === 'true' || str.toLowerCase() === pos.toLowerCase()) {
    return pos;
  }
  if (str === '0' || str.toLowerCase() === 'false' || str.toLowerCase() === neg.toLowerCase()) {
    return neg;
  }
  return str;
}

/**
 * Format candidate stratum profile into clean, human-readable labels
 * Example: 'test_score: Lower | experience_years: Lower' -> 'Test Score: Lower • Experience: Lower'
 */
export function formatStratumLabel(stratum) {
  if (!stratum || typeof stratum !== 'string') return stratum || 'General';
  const segments = stratum.split('|').map(s => s.trim()).filter(Boolean);
  if (segments.length === 0) return stratum;

  return segments.map(seg => {
    if (seg.includes(':')) {
      const [col, val] = seg.split(':').map(x => x.trim());
      const cleanCol = formatFeatureName(col);
      return `${cleanCol}: ${val}`;
    }
    return formatFeatureName(seg);
  }).join(' • ');
}

/**
 * Friendly, user-first column description for non-technical users
 */
export function getColumnSimpleDescription(columnName, dtype = '') {
  if (!columnName) return '';
  const name = String(columnName).toLowerCase().trim();
  const dt = String(dtype).toLowerCase();

  if (name.endsWith('_id') || name === 'id' || name.includes('uuid') || name.includes('ssn') || name.includes('candidate_no') || name.includes('ticket')) {
    return 'Unique identifier for each candidate. Excluded from prediction to prevent memorization.';
  }
  if (name.includes('prediction') || name.includes('probability') || name.includes('predicted') || name.includes('proba') || name.includes('y_pred') || name.includes('y_hat')) {
    return 'Model prediction or probability output. Excluded from pre-decision historical fairness comparisons.';
  }
  if (name === 'hired' || name === 'target' || name === 'outcome' || name === 'selected' || name === 'label' || name === 'decision') {
    return 'The historical decision outcome being audited and predicted.';
  }
  if (name.includes('score') || name.includes('test') || name.includes('exam') || name.includes('gpa') || name.includes('rating')) {
    return 'Quantitative candidate performance or qualification measure.';
  }
  if (name.includes('exp') || name.includes('year') || name.includes('tenure')) {
    return 'Prior experience or tenure recorded for the candidate.';
  }
  if (name.includes('dept') || name.includes('department')) {
    return 'Candidate department or field of study (e.g. CSE, MCA, IT).';
  }
  if (name.includes('role') || name.includes('job') || name.includes('position')) {
    return 'Specific role or applied position context.';
  }
  if (name.includes('gender') || name.includes('sex')) {
    return 'Candidate demographic group attribute.';
  }
  if (name.includes('edu') || name.includes('degree') || name.includes('qualification')) {
    return 'Candidate educational background or highest degree.';
  }
  if (name.includes('age') || name.includes('salary') || name.includes('income')) {
    return 'Quantitative demographic or economic metric.';
  }
  if (dt.includes('int') || dt.includes('float') || dt.includes('number')) {
    return 'Numerical measurement or quantitative factor.';
  }
  if (dt.includes('bool')) {
    return 'Binary indicator factor.';
  }
  return 'Categorical grouping or descriptive characteristic.';
}

