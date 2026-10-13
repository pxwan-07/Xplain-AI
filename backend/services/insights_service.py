"""
Insights Service
Phase 9: Evaluates results from all previous phases to generate human-readable,
evidence-based interpretation insights.
"""
import uuid
import numpy as np

class InsightsService:

    # Configuration Thresholds (documented and explicit)
    DISPARATE_IMPACT_LOWER_REVIEW_THRESHOLD = 0.80
    DISPARATE_IMPACT_UPPER_REVIEW_THRESHOLD = 1.25
    DPD_REVIEW_THRESHOLD = 0.10
    
    PERFORMANCE_WARNING_THRESHOLD = 0.65

    @classmethod
    def generate_insights(cls, audit_state):
        """
        Takes the current audit_state (JSON dict from frontend) and generates insights.
        """
        if not audit_state:
            return {"error": "No audit state provided."}, 400
            
        insights = []
        sources_available = []

        # 1. DATA QUALITY INSIGHTS
        model_state = audit_state.get('modelState', {})
        has_model = model_state.get('status') == 'baseline' or model_state.get('status') == 'external'

        quality = audit_state.get('quality')
        if quality:
            sources_available.append('quality')
            insights.extend(cls._generate_quality_insights(quality))
            
        # 2. FAIRNESS / DATASET BIAS INSIGHTS
        fairness = audit_state.get('fairnessResults')
        if fairness:
            sources_available.append('fairness')
            insights.extend(cls._generate_fairness_insights(fairness))
            
        # 3. MODEL PERFORMANCE INSIGHTS
        performance = audit_state.get('modelResults')
        if performance and has_model:
            sources_available.append('performance')
            insights.extend(cls._generate_performance_insights(performance))
            
        # 4. EXPLAINABILITY INSIGHTS (SHAP)
        shap_res = audit_state.get('shapResults')
        if shap_res and shap_res.get('available') and has_model:
            sources_available.append('shap')
            insights.extend(cls._generate_shap_insights(shap_res))
            
        # 5. EXPLAINABILITY INSIGHTS (LIME)
        lime_res = audit_state.get('limeResults')
        if lime_res and lime_res.get('available') and has_model:
            sources_available.append('lime')
            insights.extend(cls._generate_lime_insights(lime_res))
            
        # 6. CROSS-ANALYSIS INSIGHTS
        # Add high-value cross-analysis combinations
        cross_insights = cls._generate_cross_analysis_insights(quality, fairness, performance, shap_res)
        insights.extend(cross_insights)

        # Calculate counts
        counts = {
            "total": len(insights),
            "high": sum(1 for i in insights if i["severity"] == "high"),
            "review": sum(1 for i in insights if i["severity"] == "review"),
            "info": sum(1 for i in insights if i["severity"] == "info")
        }
        
        # Sort insights by severity
        severity_order = {"high": 0, "review": 1, "info": 2}
        insights.sort(key=lambda x: severity_order.get(x["severity"], 3))

        return {
            "status": "success",
            "sources_available": sources_available,
            "counts": counts,
            "insights": insights
        }, 200

    @classmethod
    def _create_insight(cls, category, severity, title, description, evidence, recommendation):
        return {
            "id": str(uuid.uuid4()),
            "category": category,
            "severity": severity,
            "title": title,
            "description": description,
            "evidence": evidence,
            "recommendation": recommendation,
            "confidence": "evidence_based"
        }

    @classmethod
    def _generate_quality_insights(cls, quality):
        insights = []
        summary = quality.get('summary', {})
        
        missing_pct = summary.get('missing_percentage', 0)
        if missing_pct > 0:
            severity = "review" if missing_pct > 5 else "info"
            insights.append(cls._create_insight(
                category="Data Quality",
                severity=severity,
                title="Missing Values Detected",
                description=f"The dataset contains missing values ({missing_pct:.2f}% of total cells). Missing data may affect downstream preprocessing and model reliability.",
                evidence=[{"source": "quality", "metric": "missing_percentage", "value": missing_pct}],
                recommendation="Review missing-value handling (e.g., imputation or removal) before model deployment."
            ))
            
        dup_pct = summary.get('duplicate_percentage', 0)
        if dup_pct > 0:
            insights.append(cls._create_insight(
                category="Data Quality",
                severity="info",
                title="Duplicate Rows Detected",
                description=f"The dataset contains duplicate rows ({dup_pct:.2f}%).",
                evidence=[{"source": "quality", "metric": "duplicate_percentage", "value": dup_pct}],
                recommendation="Review if duplicate rows are expected in this domain or if they represent data collection errors."
            ))

        # Check for identifiers (usually flagged in issues)
        issues = quality.get('issues', [])
        for issue in issues:
            if "identifier" in issue.get('type', '').lower():
                insights.append(cls._create_insight(
                    category="Data Quality",
                    severity="review",
                    title="Identifier Column Detected",
                    description=f"Column '{issue.get('column')}' appears to be an identifier. Using identifiers in predictive models can cause data leakage.",
                    evidence=[{"source": "quality", "metric": "identifier_column", "value": issue.get('column')}],
                    recommendation="Consider excluding identifier-like columns from model features."
                ))

        return insights

    @classmethod
    def _generate_fairness_insights(cls, fairness):
        insights = []
        disparities = fairness.get('disparities', [])
        
        for d in disparities:
            metric_name = d.get('metric', 'Unknown')
            di_info = d.get('disparate_impact', {})
            di_value = di_info.get('value')
            
            if di_value is not None:
                if di_value < cls.DISPARATE_IMPACT_LOWER_REVIEW_THRESHOLD or di_value > cls.DISPARATE_IMPACT_UPPER_REVIEW_THRESHOLD:
                    insights.append(cls._create_insight(
                        category="Fairness",
                        severity="review",
                        title=f"Disparate Impact in {metric_name}",
                        description=f"Observed disparate impact ratio is {di_value:.2f}, which crosses the documented review threshold (0.80 - 1.25).",
                        evidence=[{"source": "fairness", "metric": "disparate_impact", "value": di_value}],
                        recommendation="Investigate group-level outcome differences and evaluate whether additional fairness analysis or mitigation is required."
                    ))
                    
            dpd_info = d.get('demographic_parity_difference', {})
            dpd_value = dpd_info.get('value')
            if dpd_value is not None and abs(dpd_value) > cls.DPD_REVIEW_THRESHOLD:
                insights.append(cls._create_insight(
                    category="Fairness",
                    severity="info",
                    title=f"Demographic Parity Difference in {metric_name}",
                    description=f"Observed demographic parity difference is {dpd_value:.2f}. This indicates a potential difference in positive outcome rates between groups.",
                    evidence=[{"source": "fairness", "metric": "demographic_parity_difference", "value": dpd_value}],
                    recommendation="Review the contextual acceptability of this parity difference."
                ))
                
        return insights

    @classmethod
    def _generate_performance_insights(cls, performance):
        insights = []
        metrics = performance.get('metrics', {})
        
        # Check standard metrics (support both lower_case and Title Case keys)
        metric_checks = [
            ("Accuracy", metrics.get("Accuracy", metrics.get("accuracy"))),
            ("Precision", metrics.get("Precision", metrics.get("precision"))),
            ("Recall", metrics.get("Recall", metrics.get("recall"))),
            ("F1 Score", metrics.get("F1 Score", metrics.get("f1")))
        ]
        for metric_name, val in metric_checks:
            if val is not None and val < cls.PERFORMANCE_WARNING_THRESHOLD:
                insights.append(cls._create_insight(
                    category="Model Performance",
                    severity="review",
                    title=f"Low {metric_name}",
                    description=f"Model performance metric '{metric_name}' is {val:.2f}; this may warrant review depending on the application's requirements.",
                    evidence=[{"source": "performance", "metric": metric_name, "value": val}],
                    recommendation=f"Determine whether {metric_name} is adequate for the application's business requirements."
                ))
                
        # Check false negatives specifically for high impact
        confusion = performance.get('confusion_matrix', {})
        if confusion and isinstance(confusion, dict):
            fn = confusion.get('false_negatives', confusion.get('false_negative', 0))
            tp = confusion.get('true_positives', confusion.get('true_positive', 0))
            if (fn + tp) > 0:
                fn_rate = fn / (fn + tp)
                if fn_rate > 0.3:
                    insights.append(cls._create_insight(
                        category="Model Performance",
                        severity="review",
                        title="High False Negative Rate",
                        description=f"The model produces a relatively high number of false negatives ({fn} FN out of {fn+tp} actual positives).",
                        evidence=[{"source": "performance", "metric": "false_negative_rate", "value": fn_rate}],
                        recommendation="Investigate false negatives and determine whether this missing positive case rate carries significant business cost."
                    ))

        return insights

    @classmethod
    def _generate_shap_insights(cls, shap_res):
        insights = []
        global_imp = shap_res.get('global_importance', [])
        
        if global_imp and len(global_imp) > 0:
            top_feature = global_imp[0]
            insights.append(cls._create_insight(
                category="Explainability",
                severity="info",
                title="Top Global Feature",
                description=f"'{top_feature.get('feature')}' is the most influential feature overall according to global SHAP analysis.",
                evidence=[{"source": "shap", "metric": "top_feature", "value": top_feature.get('feature')}],
                recommendation="Ensure this feature is appropriate and reliable to heavily influence model decisions."
            ))
            
            # Check for sensitive-sounding features in top 5
            sensitive_terms = ['gender', 'sex', 'race', 'ethnicity', 'age', 'marital']
            top_5 = [f.get('feature', '').lower() for f in global_imp[:5]]
            
            found_sensitive = [t for t in sensitive_terms if any(t in f for f in top_5)]
            if found_sensitive:
                insights.append(cls._create_insight(
                    category="Explainability",
                    severity="review",
                    title="Sensitive Feature Influence",
                    description=f"Sensitive-related features ({', '.join(found_sensitive)}) appear in the model's top 5 explanations. This should be reviewed for potential fairness implications.",
                    evidence=[{"source": "shap", "metric": "sensitive_feature", "value": found_sensitive[0]}],
                    recommendation="Review highly influential sensitive features for alignment with policy and regulatory requirements."
                ))

        return insights

    @classmethod
    def _generate_lime_insights(cls, lime_res):
        insights = []
        local_expl = lime_res.get('local_explanation', [])
        
        if local_expl and len(local_expl) > 0:
            top_local = local_expl[0]
            insights.append(cls._create_insight(
                category="Explainability",
                severity="info",
                title="Strong Local Contribution",
                description=f"For the selected row, the condition '{top_local.get('feature')}' provided the strongest local contribution to the prediction.",
                evidence=[{"source": "lime", "metric": "top_local_feature", "value": top_local.get('feature')}],
                recommendation="Review if this local behavior matches domain expectations."
            ))
            
        return insights

    @classmethod
    def _generate_cross_analysis_insights(cls, quality, fairness, performance, shap_res):
        insights = []
        
        # 1. Fairness + Explainability
        if fairness and shap_res:
            disparities = fairness.get('disparities', [])
            has_disparity = False
            for d in disparities:
                di_info = d.get('disparate_impact', {})
                di_val = di_info.get('value') if isinstance(di_info, dict) else None
                if di_val is not None:
                    if di_val < cls.DISPARATE_IMPACT_LOWER_REVIEW_THRESHOLD or di_val > cls.DISPARATE_IMPACT_UPPER_REVIEW_THRESHOLD:
                        has_disparity = True
                        break
            
            sensitive_col = str(fairness.get('sensitive_column', '')).lower()
            
            global_imp = shap_res.get('global_importance', [])
            top_features = [str(f.get('feature', '')).lower() for f in global_imp[:10]]
            
            sensitive_is_influential = any(sensitive_col in f for f in top_features if sensitive_col)
            
            if has_disparity and sensitive_is_influential:
                insights.append(cls._create_insight(
                    category="Fairness + Explainability",
                    severity="high",
                    title="Fairness Disparity & Sensitive Influence",
                    description="Fairness disparity is observed across groups, while sensitive-related features also appear in model explanations. This combination warrants further review of how sensitive information enters the model.",
                    evidence=[
                        {"source": "fairness", "metric": "disparity_detected", "value": True},
                        {"source": "shap", "metric": "sensitive_influential", "value": True}
                    ],
                    recommendation="Investigate the causal path of sensitive attributes in the model and consider mitigation strategies."
                ))
                
        # 2. Data Health + Explainability (Identifier leakage)
        if quality and shap_res:
            issues = quality.get('issues', [])
            identifier_cols = [iss.get('column', '').lower() for iss in issues if "identifier" in iss.get('type', '').lower()]
            
            global_imp = shap_res.get('global_importance', [])
            top_features = [f.get('feature', '').lower() for f in global_imp[:10]]
            
            leaked_ids = [col for col in identifier_cols if any(col in f for f in top_features)]
            
            if leaked_ids:
                insights.append(cls._create_insight(
                    category="Data Quality + Explainability",
                    severity="high",
                    title="Identifier Feature Leakage",
                    description=f"An identifier-like feature ({leaked_ids[0]}) is detected in the dataset and also appears highly influential in SHAP analysis.",
                    evidence=[
                        {"source": "quality", "metric": "identifier_column", "value": leaked_ids[0]},
                        {"source": "shap", "metric": "influential_identifier", "value": True}
                    ],
                    recommendation="Review whether this feature should be excluded from model inputs. Consider excluding identifier-like columns from model features and retraining the external model after validation."
                ))
                
        return insights
