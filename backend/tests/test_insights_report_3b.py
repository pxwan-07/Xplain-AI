import os
import pytest
from services.insights_service import InsightsService
from services.report_service import ReportService
from config import Config

CANONICAL_VERDICTS = [
    "No clear selection difference",
    "Difference largely explained",
    "Potential selection bias detected",
    "Not enough evidence"
]

def test_1_insights_with_no_model():
    """Insights must work with historical dataset review alone; no fake model results."""
    audit_state = {
        "modelState": {"status": "none"},
        "fairnessResults": {
            "sensitive_column": "education",
            "dataset_bias_audit": {
                "available": True,
                "multiple_pools": False,
                "decision_context": "Hiring",
                "pool_results": [
                    {
                        "pool_definition": "Engineering",
                        "groups": ["Bachelor", "Master"],
                        "selection_rates": {"Bachelor": 40.0, "Master": 42.0},
                        "canonical_verdict": "No clear selection difference",
                        "what_this_means": "No clear difference in selection rates.",
                        "coverage_pct": 95.0
                    }
                ]
            }
        }
    }
    res, status = InsightsService.generate_insights(audit_state)
    assert status == 200
    assert res["status"] == "success"
    assert res["dataset_bias_insights"]["available"] is True
    assert res["model_fairness_insights"]["available"] is False
    assert res["dataset_vs_model_insights"]["available"] is False
    
    # Executive summary mentions historical review and model requirement
    exec_summary = res["executive_summary"]
    assert "historical" in exec_summary["what_xplain_found"].lower()
    assert "not available until a model is trained" in exec_summary["model_fairness_summary"]


def test_2_insights_with_dataset_audit_and_model(tmpdir):
    """Insights and Report synthesize both historical audit and model evaluation."""
    Config.REPORTS_FOLDER = str(tmpdir)
    audit_state = {
        "auditId": "audit-3b-test",
        "dataset": {"filename": "candidates.csv", "num_rows": 500, "num_columns": 10},
        "modelState": {
            "status": "baseline",
            "data": {
                "model_name": "Logistic Regression Baseline",
                "model_type": "Logistic Regression",
                "training_rows": 400,
                "test_rows": 100
            }
        },
        "modelResults": {
            "metrics": {"accuracy": 0.85, "precision": 0.82, "recall": 0.80, "f1": 0.81, "roc_auc": 0.89}
        },
        "fairnessResults": {
            "sensitive_column": "gender",
            "dataset_bias_audit": {
                "available": True,
                "multiple_pools": False,
                "pool_results": [
                    {
                        "pool_definition": "Overall",
                        "groups": ["Male", "Female"],
                        "selection_rates": {"Male": 55.0, "Female": 45.0},
                        "overall_gap": 10.0,
                        "adjusted_gap": 2.0,
                        "canonical_verdict": "Difference largely explained",
                        "what_this_means": "Difference largely explained by comparison factors."
                    }
                ]
            }
        },
        "modelFairness": {
            "model_type": "Logistic Regression",
            "pools": [
                {
                    "pool_definition": "Overall",
                    "groups": ["Male", "Female"],
                    "sample_sizes": {"Male": 50, "Female": 50},
                    "positive_rates": {"Male": 60.0, "Female": 50.0},
                    "model_gap": 10.0,
                    "status": "sufficient_test_data"
                }
            ],
            "summary_counts": {"sufficient_test_data": 1}
        },
        "datasetVsModel": [
            {
                "pool": "Overall",
                "historical_gap": 10.0,
                "model_gap": 10.0,
                "difference": 0.0,
                "interpretation": "The model's observed gap was approximately equal to the historical dataset gap."
            }
        ]
    }
    insights_res, status = InsightsService.generate_insights(audit_state)
    assert status == 200
    assert insights_res["dataset_bias_insights"]["available"] is True
    assert insights_res["model_fairness_insights"]["available"] is True
    assert insights_res["dataset_vs_model_insights"]["available"] is True
    
    # Generate PDF report
    report_res, r_status = ReportService.generate_report(audit_state)
    assert r_status == 200
    assert report_res["available"] is True
    filepath, err = ReportService.get_report_path(report_res["report_id"])
    assert err is None
    assert os.path.exists(filepath)


def test_3_multiple_pools_no_aggregate_fairness_verdict():
    """Multiple decision pools must be evaluated independently without a single aggregate fairness verdict."""
    audit_state = {
        "modelState": {"status": "none"},
        "fairnessResults": {
            "sensitive_column": "education",
            "dataset_bias_audit": {
                "available": True,
                "multiple_pools": True,
                "pool_results": [
                    {
                        "pool_definition": "Engineering",
                        "groups": ["Bachelor", "Master"],
                        "canonical_verdict": "No clear selection difference",
                        "what_this_means": "No clear difference."
                    },
                    {
                        "pool_definition": "Marketing",
                        "groups": ["Bachelor", "Master"],
                        "canonical_verdict": "Difference largely explained",
                        "what_this_means": "Difference explained."
                    },
                    {
                        "pool_definition": "HR",
                        "groups": ["Bachelor", "Master"],
                        "canonical_verdict": "Potential selection bias detected",
                        "what_this_means": "Potential selection bias."
                    }
                ],
                "summary_counts": {
                    "No clear selection difference": 1,
                    "Difference largely explained": 1,
                    "Potential selection bias detected": 1
                }
            }
        }
    }
    res, status = InsightsService.generate_insights(audit_state)
    assert status == 200
    dba = res["dataset_bias_insights"]
    assert dba["multiple_pools"] is True
    assert len(dba["pools"]) == 3
    
    # There must be summary counts, NOT an aggregate score or single verdict
    assert "summary_counts" in dba
    assert dba["summary_counts"].get("Potential selection bias detected") == 1
    assert dba["summary_counts"].get("No clear selection difference") == 1
    
    exec_summary = res["executive_summary"]
    assert "Xplain reviewed 3 decision pools separately." in exec_summary["multiple_pools_summary"]
    assert "Multiple pools were tested; isolated findings should be reviewed carefully." in exec_summary["multiple_pools_summary"]


def test_4_dataset_verdict_propagation():
    """All 4 canonical verdicts must propagate accurately."""
    for verdict in CANONICAL_VERDICTS:
        audit_state = {
            "fairnessResults": {
                "dataset_bias_audit": {
                    "available": True,
                    "pool_results": [
                        {
                            "pool_definition": "Finance",
                            "groups": ["A", "B"],
                            "canonical_verdict": verdict,
                            "what_this_means": "Meaning of verdict"
                        }
                    ]
                }
            }
        }
        res, status = InsightsService.generate_insights(audit_state)
        assert status == 200
        pool_card = res["dataset_bias_insights"]["pools"][0]
        assert pool_card["canonical_verdict"] == verdict


def test_5_model_fairness_propagation_held_out_test_set():
    """Model fairness metrics must explicitly originate from held-out test set."""
    audit_state = {
        "modelState": {"status": "baseline"},
        "modelFairness": {
            "model_type": "Logistic Regression",
            "pools": [
                {
                    "pool_definition": "Engineering",
                    "groups": ["Group A", "Group B"],
                    "sample_sizes": {"Group A": 45, "Group B": 40},
                    "positive_rates": {"Group A": 50.0, "Group B": 45.0},
                    "model_gap": 5.0,
                    "status": "sufficient_test_data"
                }
            ]
        }
    }
    res, status = InsightsService.generate_insights(audit_state)
    assert status == 200
    mf = res["model_fairness_insights"]
    assert mf["available"] is True
    assert mf["evaluation_set"] == "held_out_test_set"
    assert mf["pools"][0]["model_gap"] == 5.0


def test_6_dataset_vs_model_propagation():
    """Difference must equal Model Gap - Dataset Gap with non-causal explanation."""
    audit_state = {
        "datasetVsModel": [
            {
                "pool": "Engineering",
                "historical_gap": 2.0,
                "model_gap": 4.5,
                "difference": 2.5,
                "interpretation": "The model's observed gap was 2.5 percentage points higher than the historical dataset gap."
            }
        ]
    }
    res, status = InsightsService.generate_insights(audit_state)
    assert status == 200
    dvm = res["dataset_vs_model_insights"]
    assert dvm["available"] is True
    comp = dvm["comparisons"][0]
    assert comp["difference"] == 2.5
    assert "higher than the historical dataset gap" in comp["interpretation"]
    # Check non-causal language: does not say caused bias or learned discrimination
    assert "caused" not in comp["interpretation"].lower()
    assert "learned discrimination" not in comp["interpretation"].lower()


def test_7_group_removal_propagation():
    """Group removal experiment must distinguish sensitive attribute vs feature and provide interpretation."""
    audit_state = {
        "groupRemoval": {
            "available": True,
            "applicable": True,
            "selected_group": "education",
            "is_sensitive": False,
            "group_description": "feature",
            "baseline_accuracy": 0.85,
            "removed_accuracy": 0.84,
            "baseline_gap": 6.0,
            "removed_gap": 5.5,
            "difference": -0.5,
            "interpretation": "The observed difference remained after removing the selected group from the model inputs. Other features may contain information correlated with that attribute."
        }
    }
    res, status = InsightsService.generate_insights(audit_state)
    assert status == 200
    gr = res["group_removal_insights"]
    assert gr["available"] is True
    assert gr["applicable"] is True
    assert gr["group_description"] == "feature"
    assert "correlated" in gr["interpretation"]
    assert "proxy bias detected" not in gr["interpretation"].lower()


def test_8_insufficient_model_test_data():
    """Insufficient test set samples must produce 'Not enough test data' without fabricating numbers."""
    audit_state = {
        "modelState": {"status": "baseline"},
        "modelFairness": {
            "pools": [
                {
                    "pool_definition": "Executive",
                    "groups": ["A", "B"],
                    "sample_sizes": {"A": 5, "B": 4},
                    "status": "insufficient_test_data",
                    "sample_size_message": "Not enough test data in Executive to reliably evaluate model fairness."
                }
            ]
        }
    }
    res, status = InsightsService.generate_insights(audit_state)
    assert status == 200
    pool = res["model_fairness_insights"]["pools"][0]
    assert pool["status"] == "insufficient_test_data"
    assert "Not enough test data" in pool["sample_size_message"]


def test_9_no_dataset_audit():
    """If dataset audit was not completed, model findings appear separately without invented historical baseline."""
    audit_state = {
        "modelState": {"status": "baseline"},
        "modelResults": {"metrics": {"accuracy": 0.88}},
        "modelFairness": {
            "pools": [
                {
                    "pool_definition": "Overall",
                    "groups": ["X", "Y"],
                    "status": "sufficient_test_data",
                    "model_gap": 3.0
                }
            ]
        }
    }
    res, status = InsightsService.generate_insights(audit_state)
    assert status == 200
    assert res["dataset_bias_insights"]["available"] is False
    assert res["model_fairness_insights"]["available"] is True
    assert "has not been completed" in res["executive_summary"]["dataset_vs_model_summary"].lower()


def test_10_no_fake_model_results():
    """If no model exists, model fairness and dataset-vs-model must NOT be manufactured."""
    audit_state = {
        "modelState": {"status": "none"},
        "fairnessResults": {"sensitive_column": "dept"}
    }
    res, status = InsightsService.generate_insights(audit_state)
    assert status == 200
    assert res["model_fairness_insights"]["available"] is False
    assert res["dataset_vs_model_insights"]["available"] is False
    assert "model fairness and model explainability are not available until a model is trained" in res["executive_summary"]["model_fairness_summary"].lower()


def test_11_executive_summary_generation():
    """Executive summary must start with plain-English 'What did Xplain find?' without technical jargon."""
    audit_state = {
        "fairnessResults": {
            "dataset_bias_audit": {
                "available": True,
                "pool_results": [
                    {
                        "pool_definition": "Engineering",
                        "groups": ["A", "B"],
                        "canonical_verdict": "Potential selection bias detected",
                        "what_this_means": "Selection rates differed among comparable candidates."
                    }
                ]
            }
        }
    }
    res, status = InsightsService.generate_insights(audit_state)
    assert status == 200
    exec_summary = res["executive_summary"]
    assert "what_xplain_found" in exec_summary
    assert "potential selection bias pattern" in exec_summary["what_xplain_found"].lower()
    # Check that technical formulas/symbols are not in the top summary
    assert "P(" not in exec_summary["what_xplain_found"]
    assert "ROC-AUC" not in exec_summary["what_xplain_found"]


def test_12_canonical_verdict_wording_safety():
    """Must never state 'No bias exists', 'No discrimination exists', or 'Bias was proven'."""
    audit_state = {
        "fairnessResults": {
            "dataset_bias_audit": {
                "available": True,
                "pool_results": [
                    {
                        "pool_definition": "Overall",
                        "groups": ["A", "B"],
                        "canonical_verdict": "No clear selection difference",
                        "what_this_means": "The available data does not show a clear difference in selection rates."
                    }
                ]
            }
        }
    }
    res, status = InsightsService.generate_insights(audit_state)
    assert status == 200
    summary_text = str(res["executive_summary"]).lower()
    assert "no bias exists" not in summary_text
    assert "no discrimination exists" not in summary_text
    assert "bias was proven" not in summary_text


def test_13_no_aggregate_fairness_verdict_structure():
    """Verify that multi-pool responses maintain isolated pool cards and do not provide an aggregate verdict."""
    audit_state = {
        "fairnessResults": {
            "dataset_bias_audit": {
                "available": True,
                "multiple_pools": True,
                "pool_results": [
                    {"pool_definition": "Pool1", "canonical_verdict": "No clear selection difference"},
                    {"pool_definition": "Pool2", "canonical_verdict": "Potential selection bias detected"}
                ],
                "summary_counts": {
                    "No clear selection difference": 1,
                    "Potential selection bias detected": 1
                }
            }
        }
    }
    res, status = InsightsService.generate_insights(audit_state)
    assert status == 200
    dba = res["dataset_bias_insights"]
    assert "aggregate_verdict" not in dba
    assert "overall_fairness_verdict" not in dba
    assert "summary_counts" in dba


def test_14_limitations_text_and_legal_disclaimer():
    """Audit limitations must include required clauses and final legal disclaimer."""
    audit_state = {
        "fairnessResults": {
            "dataset_bias_audit": {
                "available": True,
                "multiple_pools": True,
                "pool_results": [{"pool_definition": "P1", "canonical_verdict": "Not enough evidence"}]
            }
        },
        "modelFairness": {"available": True, "pools": []},
        "shapResults": {"available": True}
    }
    res, status = InsightsService.generate_insights(audit_state)
    assert status == 200
    limits = res["limitations"]
    assert isinstance(limits, list)
    
    # Must include disclaimer
    disclaimer = InsightsService.SAFETY_DISCLAIMER
    assert disclaimer in limits
    assert "Xplain identifies statistical patterns and potential disparities. It does not establish intent, causation, or legal discrimination." == disclaimer


def test_15_pdf_report_13_sections(tmpdir):
    """PDF report must generate all sections cleanly without error."""
    Config.REPORTS_FOLDER = str(tmpdir)
    audit_state = {
        "auditId": "full-audit-13-sec",
        "dataset": {"filename": "audit_dataset.csv", "num_rows": 1000, "num_columns": 12},
        "quality": {
            "summary": {"status": "Healthy", "missing_percentage": 0.5, "duplicate_rows": 0, "duplicate_percentage": 0.0},
            "issues": []
        },
        "fairnessResults": {
            "sensitive_column": "department",
            "target_column": "hired",
            "positive_label": 1,
            "dataset_bias_audit": {
                "available": True,
                "multiple_pools": True,
                "pool_results": [
                    {
                        "pool_definition": "Engineering",
                        "groups": ["A", "B"],
                        "selection_rates": {"A": 45.0, "B": 42.0},
                        "canonical_verdict": "No clear selection difference",
                        "what_this_means": "No clear difference among comparable candidates."
                    }
                ]
            }
        },
        "modelState": {
            "status": "baseline",
            "data": {"model_name": "LogisticModel", "model_type": "Logistic Regression", "training_rows": 800, "test_rows": 200}
        },
        "modelResults": {
            "metrics": {"accuracy": 0.88, "precision": 0.85, "recall": 0.82, "f1": 0.83, "roc_auc": 0.91}
        },
        "modelFairness": {
            "model_type": "Logistic Regression",
            "pools": [
                {
                    "pool_definition": "Engineering",
                    "groups": ["A", "B"],
                    "sample_sizes": {"A": 100, "B": 100},
                    "positive_rates": {"A": 50.0, "B": 48.0},
                    "model_gap": 2.0,
                    "status": "sufficient_test_data"
                }
            ]
        },
        "datasetVsModel": [
            {
                "pool": "Engineering",
                "historical_gap": 3.0,
                "model_gap": 2.0,
                "difference": -1.0,
                "interpretation": "The model's observed gap was 1.0 percentage points lower than the historical dataset gap."
            }
        ],
        "groupRemoval": {
            "available": True,
            "applicable": True,
            "selected_group": "department",
            "group_description": "feature",
            "baseline_accuracy": 0.88,
            "removed_accuracy": 0.87,
            "baseline_gap": 2.0,
            "removed_gap": 1.8,
            "difference": -0.2,
            "interpretation": "Observed gap difference was negligible when department was removed."
        },
        "shapResults": {
            "available": True,
            "global_importance": [{"feature": "experience", "mean_abs_shap": 0.35}]
        }
    }
    res, status = ReportService.generate_report(audit_state)
    assert status == 200
    filepath, err = ReportService.get_report_path(res["report_id"])
    assert err is None
    assert os.path.exists(filepath)
    assert os.path.getsize(filepath) > 1000
