import os
import time
from datetime import datetime, timezone
from config import Config
from models.audit import Audit

class ArtifactService:
    """
    Lifecycle and retention manager for audit-scoped artifacts.
    Enforces conservative, idempotent cleanup without crossing directory boundaries.
    """

    @staticmethod
    def _is_safe_file(base_dir, file_path):
        """Ensure resolved path is strictly inside base_dir without symlink escape."""
        try:
            abs_base = os.path.abspath(base_dir)
            abs_path = os.path.abspath(file_path)
            if os.path.islink(abs_path):
                return False
            return os.path.commonpath([abs_path, abs_base]) == abs_base
        except (ValueError, OSError):
            return False

    @classmethod
    def cleanup_artifacts(cls, retention_days=None, dry_run=False, models_dir=None, reports_dir=None):
        """
        Conservative cleanup of orphaned and expired artifacts.
        
        Rules:
        1. Never delete active audit artifacts under retention age.
        2. Never delete unrelated files (.gitkeep, non-audit files).
        3. Never follow symlinks or cross directory boundaries.
        4. Orphaned artifacts (audit no longer in database) are cleaned.
        5. Expired artifacts (older than retention_days) are cleaned.
        """
        if retention_days is None:
            retention_days = getattr(Config, 'ARTIFACT_RETENTION_DAYS', 30)

        now = time.time()
        max_age_seconds = retention_days * 86400

        result = {
            "retention_days": retention_days,
            "dry_run": dry_run,
            "scanned_files": 0,
            "deleted_files": [],
            "retained_files": [],
            "errors": []
        }

        # Query existing audit IDs from the database safely
        known_audit_ids = set()
        try:
            audits = Audit.query.with_entities(Audit.audit_id).all()
            known_audit_ids = {a.audit_id for a in audits if a.audit_id}
        except Exception as e:
            # If database query fails, fail safe: do NOT treat any audit as orphaned
            result["errors"].append(f"Database query failed: {str(e)}. Orphan check disabled.")
            known_audit_ids = None

        # 1. Inspect MODELS_FOLDER
        effective_models_dir = os.path.abspath(models_dir or getattr(Config, 'MODELS_FOLDER', os.path.join('storage', 'models')))
        if os.path.exists(effective_models_dir):
            for fname in os.listdir(effective_models_dir):
                file_path = os.path.join(effective_models_dir, fname)
                if not os.path.isfile(file_path) or not cls._is_safe_file(effective_models_dir, file_path):
                    continue

                # Only target known audit-scoped model patterns
                if not (fname.endswith("_baseline_model.joblib") or fname.endswith("_baseline_test_predictions.csv")):
                    result["retained_files"].append({"file": fname, "reason": "non_audit_artifact"})
                    continue

                result["scanned_files"] += 1
                try:
                    stat = os.stat(file_path)
                    file_age = now - stat.st_mtime

                    # Extract audit_id from prefix
                    audit_id = fname.split("_baseline_")[0]
                    is_orphaned = (known_audit_ids is not None and audit_id not in known_audit_ids)
                    is_expired = file_age > max_age_seconds

                    if is_orphaned or is_expired:
                        reason = "orphaned" if is_orphaned else "expired"
                        if not dry_run:
                            os.remove(file_path)
                        result["deleted_files"].append({"file": fname, "reason": reason, "path": file_path})
                    else:
                        result["retained_files"].append({"file": fname, "reason": "active_under_retention"})
                except Exception as e:
                    result["errors"].append(f"Failed processing {fname}: {str(e)}")

        # 2. Inspect REPORTS_FOLDER
        effective_reports_dir = os.path.abspath(reports_dir or getattr(Config, 'REPORTS_FOLDER', os.path.join('storage', 'reports')))
        if os.path.exists(effective_reports_dir):
            for fname in os.listdir(effective_reports_dir):
                file_path = os.path.join(effective_reports_dir, fname)
                if not os.path.isfile(file_path) or not cls._is_safe_file(effective_reports_dir, file_path):
                    continue

                if not (fname.startswith("audit_report_") and fname.endswith(".pdf")):
                    result["retained_files"].append({"file": fname, "reason": "non_report_artifact"})
                    continue

                result["scanned_files"] += 1
                try:
                    stat = os.stat(file_path)
                    file_age = now - stat.st_mtime
                    if file_age > max_age_seconds:
                        if not dry_run:
                            os.remove(file_path)
                        result["deleted_files"].append({"file": fname, "reason": "expired", "path": file_path})
                    else:
                        result["retained_files"].append({"file": fname, "reason": "under_retention"})
                except Exception as e:
                    result["errors"].append(f"Failed processing {fname}: {str(e)}")

        duration_ms = round((time.time() - now) * 1000, 2)
        result["duration_ms"] = duration_ms

        import logging
        from utils.logging_utils import log_event
        logger = logging.getLogger("xplain.artifacts")
        logger.setLevel(logging.INFO)
        log_event(
            logger,
            logging.INFO,
            "artifact_cleanup_completed",
            scanned_files=result["scanned_files"],
            deleted_count=len(result["deleted_files"]),
            retained_count=len(result["retained_files"]),
            duration_ms=duration_ms,
            dry_run=dry_run
        )

        return result

    @classmethod
    def delete_audit_artifacts(cls, audit_id, models_dir=None):
        """
        Immediately remove isolated model artifacts when an audit is explicitly deleted.
        """
        if not audit_id or not isinstance(audit_id, str):
            return 0

        effective_models_dir = os.path.abspath(models_dir or getattr(Config, 'MODELS_FOLDER', os.path.join('storage', 'models')))
        if not os.path.exists(effective_models_dir):
            return 0

        deleted_count = 0
        target_filenames = [
            f"{audit_id}_baseline_model.joblib",
            f"{audit_id}_baseline_test_predictions.csv"
        ]

        for fname in target_filenames:
            file_path = os.path.join(effective_models_dir, fname)
            if os.path.exists(file_path) and cls._is_safe_file(effective_models_dir, file_path):
                try:
                    os.remove(file_path)
                    deleted_count += 1
                except OSError:
                    pass

        return deleted_count
