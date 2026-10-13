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
export function getFairnessAttributeGuidance(columnName, profile = null) {
  const name = String(columnName).toLowerCase();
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
    name.includes('ssn') ||
    (uniquePct && uniquePct > 80 && uniqueCount > 50)
  ) {
    return {
      status: 'warning',
      badge: 'Likely Identifier',
      recommendation: 'Usually not suitable',
      description: 'Identifies individual records rather than meaningful demographic groups.',
      isRecommended: false
    };
  }

  // 2. High-priority demographic / protected attributes
  const demographicKeywords = [
    'gender', 'sex', 'race', 'ethnicity', 'department', 'dept', 
    'region', 'country', 'state', 'location', 'age', 'age_group', 
    'marital', 'education', 'religion', 'disability', 'tier'
  ];

  if (demographicKeywords.some(k => name.includes(k))) {
    return {
      status: 'success',
      badge: 'Recommended',
      recommendation: 'High-leverage group',
      description: 'Standard demographic or organizational attribute commonly audited for fair treatment.',
      isRecommended: true
    };
  }

  // 3. Numerical variables
  if (dtype.includes('float') || dtype.includes('int')) {
    return {
      status: 'info',
      badge: 'Numerical',
      recommendation: 'Select with intent',
      description: 'Continuous numerical variable; select only if you intentionally compare binned groups.',
      isRecommended: false
    };
  }

  // 4. General categorical columns
  if (uniqueCount && uniqueCount <= 20) {
    return {
      status: 'success',
      badge: 'Categorical Group',
      recommendation: 'Suitable group',
      description: `${uniqueCount} distinct groups available for outcome comparison.`,
      isRecommended: true
    };
  }

  return {
    status: 'neutral',
    badge: 'Categorical',
    recommendation: 'Verify suitability',
    description: 'Ensure this column represents demographic or cohort groups before auditing.',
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
                       lowerName.includes('passenger');

  if (isIdentifier) {
    return {
      isIdentifier: true,
      title: `${colName} (Likely Identifier)`,
      badge: 'Identifier Column',
      badgeColor: 'var(--orange)',
      interpretation: `${colName} contains ${count} distinct values across ${totalRows} records (${((count / totalRows) * 100).toFixed(0)}% unique). Almost every row has a unique value, meaning it identifies records rather than describing a meaningful group.`,
      recommendation: 'Exclude from model features and avoid using as a fairness protected attribute.'
    };
  }

  return {
    isIdentifier: false,
    title: colName,
    badge: `${count} Categories`,
    badgeColor: 'var(--indigo)',
    interpretation: `${count} distinct categories found. The most common category is "${mostFreq}", representing ${pct.toFixed(1)}% of all records.`,
    recommendation: count > 30 
      ? 'High cardinality group; consider grouping rare categories during preprocessing.'
      : 'Well-formed categorical variable suitable for subgroup fairness auditing.'
  };
}

/**
 * Interpret a numerical column's distribution
 */
export function interpretNumericalColumn(col) {
  const { column, mean, median, min, max, potential_outlier_count } = col;

  if (mean == null || median == null) {
    return {
      title: column,
      summary: `Numerical values range between ${min ?? 'N/A'} and ${max ?? 'N/A'}.`,
      skewNote: 'Sufficient numerical data.'
    };
  }

  const diffPct = Math.abs(mean - median) / (Math.abs(mean) || 1);
  let skewNote = 'Mean and median are well-aligned, indicating a balanced distribution.';
  if (diffPct > 0.15) {
    if (mean > median) {
      skewNote = `The average (${mean.toFixed(1)}) is higher than the median (${median.toFixed(1)}), suggesting higher values are pulling the average upward.`;
    } else {
      skewNote = `The average (${mean.toFixed(1)}) is lower than the median (${median.toFixed(1)}), suggesting lower values are pulling the average downward.`;
    }
  }

  let outlierNote = '';
  if (potential_outlier_count > 0) {
    outlierNote = ` Contains ${potential_outlier_count} potential outlier values outside 1.5× IQR.`;
  }

  return {
    title: column,
    summary: `Values range from ${min} to ${max}. Median is ${median.toFixed(1)}, while average is ${mean.toFixed(1)}.`,
    skewNote: `${skewNote}${outlierNote}`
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

  return {
    what_is_this: 'Model Performance measures how accurately the model predicts outcomes on a held-out test dataset that the model never saw during training.',
    headline,
    status,
    summary,
    why_it_matters: 'High accuracy alone does not guarantee fairness or reliability. Balancing precision and recall ensures that positive opportunities are neither falsely withheld nor mistakenly granted.',
    bottom_line: bottomLine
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
    what_is_this: 'SHAP (SHapley Additive exPlanations) quantifies how much each input feature influences model predictions across the entire dataset.',
    headline: `Top Driver: ${top1}`,
    status: 'pass',
    summary: topSummary,
    why_it_matters: 'Understanding overall feature influence ensures the model relies on legally sound, justifiable business criteria rather than inappropriate proxies or noise.',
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
    summary += `The decision was pushed in favor of this outcome primarily by ${posFactors.slice(0, 2).join(' and ')}. `;
  }
  if (negFactors.length > 0) {
    summary += `Factors pulling against this prediction included ${negFactors.slice(0, 2).join(' and ')}.`;
  }

  return {
    what_is_this: 'LIME (Local Interpretable Model-agnostic Explanations) explains why the model made a specific prediction for this single individual record.',
    headline: `Individual Record #${activeSample.row_index + 1}: ${predLabel}`,
    status: 'info',
    summary,
    why_it_matters: 'Local explanations allow stakeholders and affected individuals to understand specific decisions, supporting transparency and the right to explanation.',
    bottom_line: `This particular prediction was driven mainly by ${posFactors.slice(0, 2).join(' and ') || 'the observed feature values'}.`
  };
}
