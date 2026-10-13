import json
import logging
import time
from datetime import datetime, timezone
from flask import g, has_request_context

SENSITIVE_KEY_SUBSTRINGS = {
    'password', 'api_key', 'secret', 'token', 'authorization',
    'cookie', 'credential', 'auth_header', 'key'
}

def scrub_sensitive_data(obj, max_depth=3):
    """
    Recursively scrub sensitive keys and protect secrets from appearing in logs.
    """
    if max_depth <= 0:
        return "..."
    if isinstance(obj, dict):
        scrubbed = {}
        for k, v in obj.items():
            k_lower = str(k).lower()
            if any(sub in k_lower for sub in SENSITIVE_KEY_SUBSTRINGS):
                scrubbed[k] = "[REDACTED]"
            elif isinstance(v, (dict, list)):
                scrubbed[k] = scrub_sensitive_data(v, max_depth - 1)
            else:
                scrubbed[k] = v
        return scrubbed
    elif isinstance(obj, list):
        return [scrub_sensitive_data(item, max_depth - 1) for item in obj[:20]]
    return obj

def get_current_request_id():
    """Retrieve the current request ID from Flask g if inside request context."""
    if has_request_context():
        return getattr(g, 'request_id', None)
    return None

class StructuredJsonFormatter(logging.Formatter):
    """
    Formatter that outputs structured JSON logs with ISO8601 UTC timestamps,
    request correlation ID, event names, and contextual operational data.
    """
    def format(self, record):
        log_entry = {
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "level": record.levelname,
            "logger": record.name,
            "message": record.getMessage(),
        }

        # Include request_id if available
        req_id = getattr(record, 'request_id', None) or get_current_request_id()
        if req_id:
            log_entry["request_id"] = req_id

        # Include event if available
        event = getattr(record, 'event', None)
        if event:
            log_entry["event"] = event

        # Include extra attributes that were passed
        if hasattr(record, 'extra_data') and isinstance(record.extra_data, dict):
            cleaned = scrub_sensitive_data(record.extra_data)
            log_entry.update(cleaned)

        if record.exc_info:
            log_entry["exception"] = self.formatException(record.exc_info)

        return json.dumps(log_entry)

def log_event(logger, level, event_name, **kwargs):
    """
    Helper to emit a structured log event with request correlation and sanitized metadata.
    """
    req_id = kwargs.pop('request_id', None) or get_current_request_id()
    cleaned_data = scrub_sensitive_data(kwargs)
    
    extra = {
        'request_id': req_id,
        'event': event_name,
        'extra_data': cleaned_data
    }
    
    msg = f"event={event_name}"
    logger.log(level, msg, extra=extra)

def setup_logging(app=None, log_level=logging.INFO):
    """
    Configure application loggers with structured formatting.
    """
    handler = logging.StreamHandler()
    handler.setFormatter(StructuredJsonFormatter())
    
    # Configure root/app logger
    target_logger = app.logger if app else logging.getLogger("xplain")
    target_logger.setLevel(log_level)
    
    # Remove existing stream handlers to prevent duplicates
    if not any(isinstance(h.formatter, StructuredJsonFormatter) for h in target_logger.handlers):
        target_logger.addHandler(handler)
        
    return target_logger
