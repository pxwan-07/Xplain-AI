"""
Insights Service
Phase 3B: Synthesizes evidence across:
- Data Quality
- Dataset Bias Audit (Phase 2 canonical verdicts)
- Model Predictive Performance
- Model Fairness (Phase 3A held-out test set)
- Dataset vs Model Comparison (Phase 3A)
- Group Removal Experiment (Phase 3A)
- Explainability (SHAP/LIME)

Produces human-readable, non-causal governance conclusions for decision-makers.
"""
import uuid

class InsightsService:

    DISPARATE_IMPACT_LOWER_REVIEW_THRESHOLD = 0.80
    DISPARATE_IMPACT_UPPER_REVIEW_THRESHOLD = 1.25
    DPD_REVIEW_THRESHOLD = 0.10
    PERFORMANCE_WARNING_THRESHOLD = 0.65

    CANONICAL_VERDICTS = [
        "No clear selection difference",
        "Difference largely explained",
        "Potential selection bias detected",
        "Not enough evidence"
    ]

    SAFETY_DISCLAIMER = (
        "Xplain identifies statistical patterns and potential disparities. "
        "It does not establish intent, causation, or legal discrimination."
    )

    @classmethod
    def generate_insights(cls, audit_state):
        if not audit_state or not isinstance(audit_state, dict):
            return {"error": "No audit state provided."}, 400

        insights = []
        sources_available = []

        model_state = audit_state.get('modelState', {}) or {}
        has_model = model_state.get('status') in ('baseline', 'external')

        # 1. Quality
        quality = audit_state.get('quality')
        if quality:
            sources_available.append('quality')
            insights.extend(cls._generate_quality_insights(quality))

        # 2. Dataset Bias & Fairness
        fairness = audit_state.get('fairnessResults')
        dataset_bias_info = cls._extract_dataset_bias_info(fairness)
        if fairness:
            sources_available.append('fairness')
            insights.extend(cls._generate_fairness_insights(fairness, dataset_bias_info))

        # 3. Model Performance
        performance = audit_state.get('modelResults') or model_state.get('data', {}).get('metrics')
        if performance and has_model:
            sources_available.append('performance')
            insights.extend(cls._generate_performance_insights(performance))

        # 4. Model Fairness (Held-out test set)
        model_fairness_info = cls._extract_model_fairness_info(audit_state)
        if model_fairness_info.get('available'):
            sources_available.append('model_fairness')
            insights.extend(cls._generate_model_fairness_card_insights(model_fairness_info))

        # 5. Dataset vs Model
        dataset_vs_model_info = cls._extract_dataset_vs_model_info(audit_state)
        if dataset_vs_model_info.get('available'):
            sources_available.append('dataset_vs_model')
            insights.extend(cls._generate_dataset_vs_model_card_insights(dataset_vs_model_info))

        # 6. Group Removal
        group_removal_info = cls._extract_group_removal_info(audit_state)
        if group_removal_info.get('available'):
            sources_available.append('group_removal')
            insights.extend(cls._generate_group_removal_card_insights(group_removal_info))

        # 7. Explainability (SHAP/LIME)
        shap_res = audit_state.get('shapResults')
        explainability_info = {"available": False, "top_features": [], "summary": ""}
        if shap_res and shap_res.get('available') and has_model:
            sources_available.append('shap')
            insights.extend(cls._generate_shap_insights(shap_res))
            global_imp = shap_res.get('global_importance', [])
            if global_imp:
                explainability_info = {
                    "available": True,
                    "top_features": [f.get('feature') for f in global_imp[:5]],
                    "summary": f"Model predictions are most strongly driven by {global_imp[0].get('feature')}."
                }

        lime_res = audit_state.get('limeResults')
        if lime_res and lime_res.get('available') and has_model:
            sources_available.append('lime')
            insights.extend(cls._generate_lime_insights(lime_res))

        # 8. Cross-analysis
        cross_insights = cls._generate_cross_analysis_insights(quality, fairness, performance, shap_res)
        insights.extend(cross_insights)

        # 9. Synthesize Executive Summary & Limitations
        executive_summary = cls._generate_executive_summary(
            audit_state=audit_state,
            dataset_bias_info=dataset_bias_info,
            model_fairness_info=model_fairness_info,
            dataset_vs_model_info=dataset_vs_model_info,
            group_removal_info=group_removal_info,
            has_model=has_model
        )

        limitations = cls._generate_limitations(
            audit_state=audit_state,
            dataset_bias_info=dataset_bias_info,
            model_fairness_info=model_fairness_info
        )

        counts = {
            "total": len(insights),
            "high": sum(1 for i in insights if i.get("severity") == "high"),
            "review": sum(1 for i in insights if i.get("severity") == "review"),
            "info": sum(1 for i in insights if i.get("severity") == "info")
        }

        severity_order = {"high": 0, "review": 1, "info": 2}
        insights.sort(key=lambda x: severity_order.get(x.get("severity"), 3))

        return {
            "status": "success",
            "sources_available": sources_available,
            "counts": counts,
            "executive_summary": executive_summary,
            "dataset_bias_insights": dataset_bias_info,
            "model_fairness_insights": model_fairness_info,
            "dataset_vs_model_insights": dataset_vs_model_info,
            "group_removal_insights": group_removal_info,
            "explainability_insights": explainability_info,
            "limitations": limitations,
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
    def _extract_dataset_bias_info(cls, fairness):
        if not fairness or not isinstance(fairness, dict):
            return {"available": False, "pools": [], "summary_counts": {}}

        dba = fairness.get('dataset_bias_audit')
        if not dba or not isinstance(dba, dict):
            return {"available": False, "pools": [], "summary_counts": {}}

        multiple_pools = bool(dba.get('multiple_pools', False))
        pool_results = dba.get('pool_results') or []

        # If single pool audit
        if not pool_results and (dba.get('pool_definition') or dba.get('available') or dba.get('verdict')):
            pool_results = [dba]

        pools_output = []
        for p in pool_results:
            groups = p.get('groups') or [p.get('reference_group'), p.get('comparison_group')]
            rates = p.get('selection_rates') or {}

            raw_v = p.get('canonical_verdict') or p.get('verdict_title') or p.get('verdict_label')
            if not raw_v and p.get('verdict'):
                raw_v = p.get('verdict')

            if isinstance(raw_v, dict):
                c_verdict = (
                    raw_v.get('canonical_verdict') or
                    raw_v.get('badge') or
                    raw_v.get('headline') or
                    raw_v.get('key') or
                    "Not enough evidence"
                )
            elif isinstance(raw_v, str) and raw_v.strip():
                c_verdict = raw_v
            else:
                c_verdict = "Not enough evidence"

            raw_label = p.get('verdict_label')
            if isinstance(raw_label, dict):
                v_label = raw_label.get('badge') or raw_label.get('canonical_verdict') or c_verdict
            elif isinstance(raw_label, str) and raw_label.strip():
                v_label = raw_label
            else:
                v_label = c_verdict

            what_means = p.get('what_this_means')
            if isinstance(what_means, dict):
                what_means = what_means.get('explanation') or what_means.get('meaning') or cls._get_verdict_meaning(c_verdict)
            elif not what_means:
                what_means = cls._get_verdict_meaning(c_verdict)

            pools_output.append({
                "pool_definition": p.get('pool_definition', 'Overall Dataset'),
                "pool_size": p.get('pool_size'),
                "groups": groups,
                "selection_rates": rates,
                "overall_gap": p.get('overall_gap') or p.get('overall_selection_difference'),
                "adjusted_gap": p.get('adjusted_gap') or p.get('similar_candidates_selection_difference') or p.get('adjusted_difference'),
                "canonical_verdict": c_verdict,
                "verdict_label": v_label,
                "verdict": p.get('verdict'),
                "what_this_means": what_means,
                "sample_size_message": p.get('sample_size_message', ''),
                "comparison_factors": p.get('control_factors') or p.get('comparison_factors') or [],
                "coverage_pct": p.get('coverage_pct') or p.get('candidates_included_percentage')
            })

        summary_counts = dba.get('summary_counts') or {}
        if not summary_counts and pools_output:
            summary_counts = {}
            for p in pools_output:
                v = p.get('canonical_verdict')
                if v:
                    summary_counts[v] = summary_counts.get(v, 0) + 1

        return {
            "available": True,
            "multiple_pools": multiple_pools,
            "decision_context": dba.get('decision_context', 'Hiring'),
            "group_column": dba.get('group_column'),
            "selected_groups": dba.get('selected_groups') or (pools_output[0].get('groups') if pools_output else []),
            "pools": pools_output,
            "summary_counts": summary_counts
        }

    @classmethod
    def _extract_model_fairness_info(cls, audit_state):
        model_fairness = (
            audit_state.get('modelFairness') or
            audit_state.get('modelState', {}).get('data', {}).get('model_fairness')
        )
        if not model_fairness or not isinstance(model_fairness, dict):
            return {"available": False, "pools": [], "summary_counts": {}}

        pools = model_fairness.get('pools', [])
        summary_counts = model_fairness.get('summary_counts', {})

        return {
            "available": True,
            "model_type": model_fairness.get('model_type', 'Logistic Regression'),
            "evaluation_set": "held_out_test_set",
            "pools": pools,
            "summary_counts": summary_counts
        }

    @classmethod
    def _extract_dataset_vs_model_info(cls, audit_state):
        d_vs_m = (
            audit_state.get('datasetVsModel') or
            audit_state.get('modelState', {}).get('data', {}).get('dataset_vs_model_comparison')
        )
        if not d_vs_m or not isinstance(d_vs_m, list):
            return {"available": False, "comparisons": []}

        return {
            "available": True,
            "comparisons": d_vs_m
        }

    @classmethod
    def _extract_group_removal_info(cls, audit_state):
        gr = (
            audit_state.get('groupRemoval') or
            audit_state.get('modelState', {}).get('data', {}).get('group_removal_experiment')
        )
        if not gr or not isinstance(gr, dict):
            return {"available": False}

        return {
            "available": True,
            "applicable": bool(gr.get('applicable', False)),
            "group_column": gr.get('group_column'),
            "group_description": gr.get('group_description'),
            "original_gap": gr.get('original_gap'),
            "removed_gap": gr.get('removed_gap'),
            "difference": gr.get('difference'),
            "original_accuracy": gr.get('original_accuracy'),
            "removed_accuracy": gr.get('removed_accuracy'),
            "interpretation": gr.get('interpretation', ''),
            "reason": gr.get('reason')
        }

    @classmethod
    def _get_verdict_meaning(cls, verdict_str):
        if verdict_str == "No clear selection difference":
            return "The available data does not show a clear difference in selection rates between these groups after the configured comparison checks."
        elif verdict_str == "Difference largely explained":
            return "A selection difference was observed, but the difference was largely explained by the comparison factors available in the dataset."
        elif verdict_str == "Potential selection bias detected":
            return "Within this decision pool, the selected groups had different selection rates even after comparing candidates with similar observed factors."
        elif verdict_str == "Not enough evidence":
            return "Xplain did not have enough evidence to determine whether a meaningful selection difference exists."
        return "Statistical evaluation completed for this pool."

    @classmethod
    def _generate_executive_summary(cls, audit_state, dataset_bias_info, model_fairness_info, dataset_vs_model_info, group_removal_info, has_model):
        has_dataset_bias = dataset_bias_info.get('available', False)

        if not has_dataset_bias:
            if has_model:
                what_found = (
                    "Xplain evaluated the predictive model on the held-out test set. "
                    "The historical dataset comparison is not available because the Dataset Bias Audit has not been completed."
                )
                dvm_summary = "The historical dataset comparison is not available because the Dataset Bias Audit has not been completed."
                mf_summary = "A predictive model was evaluated on the held-out test set."
            else:
                what_found = "Complete the Dataset Bias Audit or train a model to generate governance insights."
                dvm_summary = None
                mf_summary = "Model fairness and model explainability are not available until a model is trained."

            return {
                "headline": "What Xplain found",
                "what_xplain_found": what_found,
                "overview": what_found,
                "multiple_pools_summary": None,
                "decision_context": "Not specified",
                "pools_reviewed": 0,
                "groups_compared": [],
                "has_model": has_model,
                "has_dataset_bias": False,
                "pool_verdict_counts": {},
                "model_fairness_summary": mf_summary,
                "dataset_vs_model_summary": dvm_summary
            }

        context = dataset_bias_info.get('decision_context', 'Hiring')
        pools = dataset_bias_info.get('pools', [])
        groups = dataset_bias_info.get('selected_groups', [])
        summary_counts = dataset_bias_info.get('summary_counts', {})
        n_pools = len(pools)

        groups_str = f"{groups[0]} and {groups[1]}" if len(groups) >= 2 else "the selected demographic groups"

        # Build what_xplain_found and overview text
        multiple_pools_summary = None
        if n_pools == 1:
            pool0 = pools[0]
            v = pool0.get('canonical_verdict')
            p_name = pool0.get('pool_definition', 'the reviewed pool')
            if v == "No clear selection difference":
                what_found = f"Xplain found no clear selection difference between {groups_str} candidates in the reviewed decision pool ({p_name})."
            elif v == "Difference largely explained":
                what_found = f"Xplain found a selection difference between {groups_str} candidates in {p_name}, but the difference was largely explained by the comparison factors available in the dataset."
            elif v == "Potential selection bias detected":
                what_found = f"Xplain found a potential selection bias pattern in {p_name}. This means the selection rates differed between {groups_str} candidates even after comparing reasonably similar candidates."
            else:
                what_found = f"Xplain did not have enough evidence to determine whether a meaningful selection difference exists between {groups_str} in {p_name}."
            if not has_model:
                what_found += " Xplain has completed the historical dataset review."
        else:
            if summary_counts.get("Potential selection bias detected", 0) > 0:
                what_found = "Xplain found a potential selection bias pattern in one or more decision pools. This means the selection rates differed even after comparing reasonably similar candidates."
            elif summary_counts.get("Difference largely explained", 0) > 0:
                what_found = "Xplain found a selection difference, but the difference was largely explained by the comparison factors available in the dataset."
            elif summary_counts.get("No clear selection difference", 0) > 0:
                what_found = f"Xplain found no clear selection difference between {groups_str} candidates in the reviewed decision pools."
            else:
                what_found = "Xplain did not have enough evidence to determine whether a meaningful selection difference exists."

            if not has_model:
                what_found += " Xplain has completed the historical dataset review."

            multiple_pools_summary = f"Xplain reviewed {n_pools} decision pools separately."
            count_parts = []
            for v_name in [
                "No clear selection difference",
                "Difference largely explained",
                "Potential selection bias detected",
                "Not enough evidence"
            ]:
                c = summary_counts.get(v_name, 0)
                if c > 0:
                    count_parts.append(f"{c} pool{'s' if c > 1 else ''} had {v_name.lower()}")
            if count_parts:
                multiple_pools_summary += " " + "; ".join(count_parts) + "."
            multiple_pools_summary += " Multiple pools were tested; isolated findings should be reviewed carefully."

        # Model fairness synthesis
        model_fairness_summary = None
        if has_model:
            if model_fairness_info.get('available'):
                m_counts = model_fairness_info.get('summary_counts', {})
                suff = m_counts.get('sufficient_test_data', 0)
                insuff = m_counts.get('insufficient_test_data', m_counts.get('not_enough_test_data', 0))
                m_type = model_fairness_info.get('model_type', 'Logistic Regression')
                if suff > 0 and insuff == 0:
                    model_fairness_summary = f"A {m_type} model was evaluated on the held-out test set across all {suff} pools."
                elif suff > 0 and insuff > 0:
                    model_fairness_summary = f"A {m_type} model was evaluated on the held-out test set ({suff} pools with sufficient test data, {insuff} with insufficient data)."
                else:
                    model_fairness_summary = f"A {m_type} model was evaluated, but held-out test data was insufficient for reliable model fairness evaluation."
            else:
                model_fairness_summary = "A predictive model was evaluated for accuracy. Model fairness across demographic groups was not configured."
        else:
            model_fairness_summary = "Model fairness and model explainability are not available until a model is trained."

        # Dataset vs Model synthesis
        dataset_vs_model_summary = None
        if dataset_vs_model_info.get('available') and dataset_vs_model_info.get('comparisons'):
            comps = dataset_vs_model_info.get('comparisons')
            valid_comps = [c for c in comps if c.get('difference') is not None]
            if valid_comps:
                higher_count = sum(1 for c in valid_comps if c.get('difference', 0) > 0.5)
                lower_count = sum(1 for c in valid_comps if c.get('difference', 0) < -0.5)
                if higher_count > 0 and lower_count > 0:
                    dataset_vs_model_summary = "Across the evaluated pools, the model's observed selection gaps were higher in some pools and lower in others compared to historical rates."
                elif higher_count > 0:
                    dataset_vs_model_summary = "Across the evaluated pools, the model's observed selection gaps were higher than the historical dataset gap."
                elif lower_count > 0:
                    dataset_vs_model_summary = "Across the evaluated pools, the model's observed selection gaps were lower than the historical dataset gap."
                else:
                    dataset_vs_model_summary = "Across the evaluated pools, the model's observed selection gaps were approximately equal to historical dataset gaps."
        elif has_model and not has_dataset_bias:
            dataset_vs_model_summary = "The historical dataset comparison is not available because the Dataset Bias Audit has not been completed."

        return {
            "headline": "What Xplain found",
            "what_xplain_found": what_found,
            "overview": what_found,
            "decision_context": context,
            "pools_reviewed": n_pools,
            "groups_compared": groups,
            "has_model": has_model,
            "has_dataset_bias": True,
            "pool_verdict_counts": summary_counts,
            "multiple_pools_summary": multiple_pools_summary,
            "model_fairness_summary": model_fairness_summary,
            "dataset_vs_model_summary": dataset_vs_model_summary
        }

    @classmethod
    def _generate_limitations(cls, audit_state, dataset_bias_info, model_fairness_info):
        limits = [
            "Results depend on the quality and completeness of the uploaded dataset.",
            "Statistical differences describe patterns in the data and do not establish causation or intent.",
            "Historical selection differences may have explanations not captured by the available comparison factors."
        ]

        if dataset_bias_info.get('multiple_pools'):
            limits.append("Multiple pools were tested separately; isolated findings should be reviewed carefully.")

        if model_fairness_info.get('available'):
            limits.append("Model fairness is evaluated strictly on the held-out test set; small test slices may have limited statistical power.")

        if audit_state.get('shapResults', {}).get('available'):
            limits.append("SHAP and LIME explain model behavior but do not prove fairness or discrimination.")

        limits.append(cls.SAFETY_DISCLAIMER)
        return limits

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
    def _generate_fairness_insights(cls, fairness, dataset_bias_info):
        insights = []

        if dataset_bias_info.get('available'):
            for p in dataset_bias_info.get('pools', []):
                pool_name = p.get('pool_definition', 'Overall')
                c_verdict = p.get('canonical_verdict', 'Not enough evidence')
                v_label = p.get('verdict_label') or c_verdict
                groups = p.get('groups') or ['Group A', 'Group B']
                g_str = f"{groups[0]} vs {groups[1]}" if len(groups) >= 2 else "Groups"
                severity = "review" if ("potential" in str(c_verdict).lower() or "potential" in str(v_label).lower()) else "info"

                if not dataset_bias_info.get('multiple_pools') and pool_name in ('Overall Dataset', 'Overall'):
                    title = v_label
                else:
                    title = f"{v_label} ({pool_name})"

                insights.append(cls._create_insight(
                    category="Dataset Bias",
                    severity=severity,
                    title=title,
                    description=f"Dataset bias audit evaluated {g_str} in {pool_name}. {p.get('what_this_means')}",
                    evidence=[{
                        "source": "dataset_bias_audit",
                        "metric": "adjusted_difference",
                        "value": p.get('adjusted_gap', 0.0)
                    }],
                    recommendation="Review the selection pattern and check whether unmeasured qualification factors explain the difference."
                ))

        # Legacy group-level disparities support
        disparities = fairness.get('disparities', [])
        for d in disparities:
            group_name = d.get('metric') or d.get('group') or 'Evaluated Group'
            di_info = d.get('disparate_impact', {})
            di_value = di_info.get('value') if isinstance(di_info, dict) else di_info

            if di_value is not None:
                if di_value < cls.DISPARATE_IMPACT_LOWER_REVIEW_THRESHOLD or di_value > cls.DISPARATE_IMPACT_UPPER_REVIEW_THRESHOLD:
                    insights.append(cls._create_insight(
                        category="Fairness",
                        severity="review",
                        title=f"Disparate Impact in {group_name}",
                        description=f"Observed disparate impact ratio is {di_value:.2f}, which crosses the documented review threshold (0.80 - 1.25).",
                        evidence=[{"source": "fairness", "metric": "disparate_impact", "value": di_value}],
                        recommendation="Investigate group-level outcome differences and evaluate whether additional fairness analysis or mitigation is required."
                    ))

            dpd_info = d.get('demographic_parity_difference', {})
            dpd_value = dpd_info.get('value') if isinstance(dpd_info, dict) else dpd_info
            if dpd_value is not None and abs(dpd_value) > cls.DPD_REVIEW_THRESHOLD:
                insights.append(cls._create_insight(
                    category="Fairness",
                    severity="info",
                    title=f"Demographic Parity Difference in {group_name}",
                    description=f"Observed demographic parity difference is {dpd_value:.2f}. This indicates a potential difference in positive outcome rates between groups.",
                    evidence=[{"source": "fairness", "metric": "demographic_parity_difference", "value": dpd_value}],
                    recommendation="Review the contextual acceptability of this parity difference."
                ))

        return insights

    @classmethod
    def _generate_model_fairness_card_insights(cls, model_fairness_info):
        insights = []
        pools = model_fairness_info.get('pools', [])
        for p in pools:
            pool_name = p.get('pool_definition', 'Overall')
            status = p.get('status')
            gap = p.get('model_gap')
            g0 = p.get('groups', ['A', 'B'])[0]
            g1 = p.get('groups', ['A', 'B'])[1] if len(p.get('groups', [])) > 1 else 'B'

            if status == "sufficient_test_data":
                severity = "review" if gap is not None and abs(gap) > 5.0 else "info"
                insights.append(cls._create_insight(
                    category="Model Fairness",
                    severity=severity,
                    title=f"Model Selection Rate: {pool_name}",
                    description=f"On the held-out test set, the model showed an observed selection gap of {gap:.1f} pp between {g0} and {g1}.",
                    evidence=[{"source": "model_fairness", "metric": "model_gap", "value": gap}],
                    recommendation="Review whether model predictions reflect acceptable domain criteria."
                ))
            else:
                insights.append(cls._create_insight(
                    category="Model Fairness",
                    severity="info",
                    title=f"Insufficient Test Data: {pool_name}",
                    description=p.get('sample_size_message') or f"Not enough test data in {pool_name} to evaluate model fairness.",
                    evidence=[{"source": "model_fairness", "metric": "status", "value": "Not enough test data"}],
                    recommendation="Gather additional test candidates before drawing conclusions about model fairness in this pool."
                ))
        return insights

    @classmethod
    def _generate_dataset_vs_model_card_insights(cls, dataset_vs_model_info):
        insights = []
        for comp in dataset_vs_model_info.get('comparisons', []):
            pool_name = comp.get('pool', 'Overall')
            diff = comp.get('difference')
            if diff is not None:
                severity = "review" if abs(diff) > 5.0 else "info"
                insights.append(cls._create_insight(
                    category="Dataset vs Model",
                    severity=severity,
                    title=f"Historical vs Model Gap: {pool_name}",
                    description=comp.get('interpretation', f"Model gap minus historical gap is {diff:+.1f} pp in {pool_name}."),
                    evidence=[{"source": "dataset_vs_model", "metric": "difference", "value": diff}],
                    recommendation="Examine whether features correlated with historical outcomes explain the observed difference."
                ))
        return insights

    @classmethod
    def _generate_group_removal_card_insights(cls, group_removal_info):
        insights = []
        if group_removal_info.get('applicable'):
            diff = group_removal_info.get('difference')
            desc = group_removal_info.get('group_description', 'feature')
            insights.append(cls._create_insight(
                category="Group Removal",
                severity="info",
                title=f"Group Removal Experiment ({desc})",
                description=group_removal_info.get('interpretation', ''),
                evidence=[{"source": "group_removal", "metric": "gap_difference", "value": diff}],
                recommendation="Check feature correlations to understand how remaining inputs relate to the removed attribute."
            ))
        return insights

    @classmethod
    def _generate_performance_insights(cls, performance):
        insights = []
        metrics = performance.get('metrics', {}) if isinstance(performance, dict) else {}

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
                    description=f"Model performance metric '{metric_name}' is {val:.2f}; this may warrant review depending on application requirements.",
                    evidence=[{"source": "performance", "metric": metric_name, "value": val}],
                    recommendation=f"Determine whether {metric_name} is adequate for domain requirements."
                ))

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
                        recommendation="Investigate false negatives to determine if missed positive cases carry high cost."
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
                description=f"'{top_feature.get('feature')}' is the most influential feature overall according to global SHAP analysis. Note: High feature influence does not prove unfairness.",
                evidence=[{"source": "shap", "metric": "top_feature", "value": top_feature.get('feature')}],
                recommendation="Ensure this feature is appropriate and reliable to heavily influence model decisions."
            ))

            sensitive_terms = ['gender', 'sex', 'race', 'ethnicity', 'age', 'marital']
            top_5 = [f.get('feature', '').lower() for f in global_imp[:5]]

            found_sensitive = [t for t in sensitive_terms if any(t in f for f in top_5)]
            if found_sensitive:
                insights.append(cls._create_insight(
                    category="Explainability",
                    severity="review",
                    title="Sensitive Feature Influence",
                    description=f"Sensitive-related features ({', '.join(found_sensitive)}) appear in the model's top 5 explanations. Review alignment with organizational policy.",
                    evidence=[{"source": "shap", "metric": "sensitive_feature", "value": found_sensitive[0]}],
                    recommendation="Review highly influential sensitive features for alignment with governance requirements."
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
                description=f"For the selected candidate, '{top_local.get('feature')}' provided the strongest local contribution to the model's prediction.",
                evidence=[{"source": "lime", "metric": "top_local_feature", "value": top_local.get('feature')}],
                recommendation="Review if this local prediction behavior matches domain expectations."
            ))

        return insights

    @classmethod
    def _generate_cross_analysis_insights(cls, quality, fairness, performance, shap_res):
        insights = []

        if fairness and shap_res:
            disparities = fairness.get('disparities', [])
            has_disparity = False
            for d in disparities:
                di_info = d.get('disparate_impact', {})
                di_val = di_info.get('value') if isinstance(di_info, dict) else di_info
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
                    description="Outcome disparity is observed across groups while sensitive-related features appear in model explanations. Review how sensitive information enters model predictions.",
                    evidence=[
                        {"source": "fairness", "metric": "disparity_detected", "value": True},
                        {"source": "shap", "metric": "sensitive_influential", "value": True}
                    ],
                    recommendation="Investigate feature correlations and consider excluding sensitive attributes from model training."
                ))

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
                    description=f"An identifier-like feature ({leaked_ids[0]}) was detected in the dataset and also appears influential in model explanations.",
                    evidence=[
                        {"source": "quality", "metric": "identifier_column", "value": leaked_ids[0]},
                        {"source": "shap", "metric": "influential_identifier", "value": True}
                    ],
                    recommendation="Exclude identifier columns from model features and retrain the model."
                ))

        return insights
