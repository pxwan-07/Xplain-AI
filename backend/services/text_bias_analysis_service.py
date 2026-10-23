import os
import re
import json
import logging
import urllib.request
import urllib.error
from typing import Dict, Any, List, Tuple, Optional
from config import Config

logger = logging.getLogger(__name__)

class TextBiasAnalysisService:
    MAX_TEXT_LENGTH = 200_000
    CHUNK_THRESHOLD_CHARS = 16_000
    TARGET_CHUNK_CHARS = 14_000
    CHUNK_OVERLAP_CHARS = 800
    REQUEST_TIMEOUT_SECONDS = 180

    CATEGORIES = [
        # Potential Bias and Stereotyping
        "Gender stereotyping",
        "Age-related bias",
        "Racial or ethnic stereotyping",
        "Regional, cultural or nationality stereotyping",
        "Disability-related bias or exclusion",
        "Socioeconomic stereotyping",
        "Unsupported group-based generalizations",
        "Biased framing or unfair assumptions",
        "Discriminatory or exclusionary language",
        # Toxicity and Harmful Language
        "Insults and personal attacks",
        "Harassment or targeted abuse",
        "Threats",
        "Obscene or profane language",
        "Identity-based hate or attacks",
        "Contextually harmful or abusive wording"
    ]

    @classmethod
    def get_ollama_config(cls) -> Tuple[str, str]:
        base_url = getattr(Config, 'OLLAMA_BASE_URL', None) or os.environ.get('OLLAMA_BASE_URL', 'http://localhost:11434')
        base_url = base_url.strip().rstrip('/')
        model = getattr(Config, 'OLLAMA_MODEL', None) or os.environ.get('OLLAMA_MODEL', 'llama3.2:latest')
        model = model.strip()
        return base_url, model

    @classmethod
    def split_into_chunks(cls, text: str) -> List[Dict[str, Any]]:
        if len(text) <= cls.CHUNK_THRESHOLD_CHARS:
            return [{"index": 1, "text": text, "heading": "Full Document"}]

        paragraphs = re.split(r'(\n\s*\n+)', text)
        chunks = []
        current_chunk_parts = []
        current_len = 0
        chunk_idx = 1

        for part in paragraphs:
            part_len = len(part)
            if current_len + part_len > cls.TARGET_CHUNK_CHARS and current_chunk_parts:
                chunk_str = "".join(current_chunk_parts).strip()
                first_line = chunk_str.split('\n', 1)[0].strip()
                heading = first_line[:80] if len(first_line) <= 80 and not first_line.endswith('.') else f"Section {chunk_idx}"

                chunks.append({
                    "index": chunk_idx,
                    "text": chunk_str,
                    "heading": heading
                })
                chunk_idx += 1

                overlap_text = chunk_str[-cls.CHUNK_OVERLAP_CHARS:] if len(chunk_str) > cls.CHUNK_OVERLAP_CHARS else ""
                current_chunk_parts = [overlap_text, part] if overlap_text else [part]
                current_len = len(overlap_text) + part_len
            else:
                current_chunk_parts.append(part)
                current_len += part_len

        if current_chunk_parts:
            chunk_str = "".join(current_chunk_parts).strip()
            if chunk_str:
                first_line = chunk_str.split('\n', 1)[0].strip()
                heading = first_line[:80] if len(first_line) <= 80 and not first_line.endswith('.') else f"Section {chunk_idx}"
                chunks.append({
                    "index": chunk_idx,
                    "text": chunk_str,
                    "heading": heading
                })

        return chunks

    @classmethod
    def _call_ollama_chat(cls, messages: List[Dict[str, str]], base_url: str, model_name: str) -> Tuple[Optional[str], Optional[str]]:
        endpoint = f"{base_url}/api/chat"
        payload = {
            "model": model_name,
            "messages": messages,
            "format": "json",
            "stream": False,
            "options": {
                "temperature": 0.1
            }
        }

        try:
            req_data = json.dumps(payload).encode('utf-8')
            req = urllib.request.Request(
                endpoint,
                data=req_data,
                headers={"Content-Type": "application/json"},
                method="POST"
            )

            with urllib.request.urlopen(req, timeout=cls.REQUEST_TIMEOUT_SECONDS) as response:
                resp_bytes = response.read()
                resp_json = json.loads(resp_bytes.decode('utf-8'))
                msg_content = resp_json.get("message", {}).get("content", "")
                if not msg_content:
                    return None, "Local Ollama returned an empty message response."
                return msg_content, None

        except urllib.error.HTTPError as e:
            code = e.code
            if code == 404:
                return None, (
                    f"Model '{model_name}' was not found in local Ollama. "
                    f"Please pull the model locally by running 'ollama pull {model_name}' in your terminal."
                )
            return None, f"Local Ollama returned HTTP error {code}: {e.reason}"

        except urllib.error.URLError as e:
            reason_str = str(e.reason).lower()
            if "connection refused" in reason_str:
                return None, (
                    f"Could not connect to local Ollama at {base_url}. "
                    "Please ensure the Ollama application or service is running locally ('ollama serve')."
                )
            elif "timed out" in reason_str or "timeout" in reason_str:
                return None, "Local Ollama request timed out. Please check local machine workload or try a shorter text."
            return None, f"Local Ollama connection failed: {e.reason}"

        except TimeoutError:
            return None, "Local Ollama request timed out. Please check local machine workload or try a shorter text."

        except Exception as e:
            return None, f"Local Ollama execution error: {type(e).__name__} - {str(e)}"

    @classmethod
    def _clean_json_response(cls, raw_content: str) -> Optional[Dict[str, Any]]:
        if not raw_content:
            return None

        content = raw_content.strip()
        if content.startswith("```"):
            lines = content.split('\n')
            if lines[0].startswith("```"):
                lines = lines[1:]
            if lines and lines[-1].strip() == "```":
                lines = lines[:-1]
            content = '\n'.join(lines).strip()

        try:
            return json.loads(content)
        except Exception:
            start = content.find('{')
            end = content.rfind('}')
            if start != -1 and end != -1 and end > start:
                try:
                    return json.loads(content[start:end+1])
                except Exception:
                    pass
            return None

    @classmethod
    def _build_analysis_prompt(cls) -> str:
        categories_str = "\n".join([f"- {c}" for c in cls.CATEGORIES])
        return (
            "You are a rigorous, objective AI Text Bias and Toxicity Auditor for Xplain AI running locally via Ollama.\n"
            "Your task is to identify and explain potential concerns regarding biased framing, stereotyping, exclusionary language, and toxicity.\n\n"
            "CORE PRINCIPLES & SAFEGUARDS:\n"
            "1. AI identifies and explains potential concerns. It does NOT establish intent, prove legal discrimination, or make consequential decisions.\n"
            "2. Distinguish: Author's assertions vs quoted text; Endorsement vs criticism of bias; Discussion of stereotypes vs active stereotyping; Factual statistics vs generalizations; Toxicity vs ordinary disagreement.\n"
            "3. Do NOT flag text merely because a demographic group (e.g., gender, race, religion, age, disability) is mentioned.\n"
            "4. Distinguish Bias from Toxicity: A statement may reflect stereotyping without being toxic; insults may be toxic without protected-group bias.\n"
            "5. Explicit vs Implicit:\n"
            "   - 'explicit': directly stated hostile, abusive, threatening, exclusionary, or stereotypical statements.\n"
            "   - 'implicit': unstated assumptions, subtle framing, or indirect stereotyping requiring contextual interpretation.\n"
            "   - 'ambiguous': insufficient context to reliably categorize.\n"
            "   - 'not_applicable': classification does not meaningfully apply.\n"
            "6. Every quote MUST be an exact sentence or phrase from the source text. Never invent quotes or statistics.\n"
            "7. Overall Assessment must be exactly one of:\n"
            "   - 'Potential concerns identified'\n"
            "   - 'No clear concerns identified in the analyzed text'\n"
            "   - 'Inconclusive — more context needed'\n"
            "   (Never claim 'bias-free', 'guaranteed fair', or 'discrimination proven').\n\n"
            "CATEGORIES TO CONSIDER:\n"
            f"{categories_str}\n\n"
            "RESPONSE FORMAT: Respond ONLY with a valid JSON object matching this schema:\n"
            "{\n"
            '  "assessment": "Potential concerns identified" | "No clear concerns identified in the analyzed text" | "Inconclusive — more context needed",\n'
            '  "assessment_explanation": "Concise summary explaining the basis for this overall assessment.",\n'
            '  "findings": [\n'
            "    {\n"
            '      "quote": "Exact verbatim excerpt from the document",\n'
            '      "category": "Matching category from list above",\n'
            '      "dimension": "bias" | "toxicity" | "both",\n'
            '      "concern_type": "Brief specific title of the concern",\n'
            '      "classification": "explicit" | "implicit" | "ambiguous" | "not_applicable",\n'
            '      "classification_reason": "Why explicit vs implicit was assigned",\n'
            '      "explanation": "Clear explanation of why this wording may be concerning",\n'
            '      "context_and_uncertainty": "Context, limitations, and alternative interpretations",\n'
            '      "confidence": "High" | "Medium" | "Low",\n'
            '      "neutral_rewrite": "Optional constructive neutral rewrite if applicable"\n'
            "    }\n"
            "  ]\n"
            "}"
        )

    @classmethod
    def _locate_quote_in_text(cls, quote: str, full_text: str) -> Dict[str, Any]:
        """
        Locates the quote or its closest occurrence in the source text and calculates paragraph index.
        """
        if not quote or not full_text:
            return {"found": False, "paragraph_index": None}

        clean_quote = quote.strip()
        idx = full_text.find(clean_quote)
        if idx == -1:
            idx = full_text.lower().find(clean_quote.lower())

        if idx != -1:
            text_before = full_text[:idx]
            para_idx = text_before.count('\n\n') + 1
            return {
                "found": True,
                "char_offset": idx,
                "paragraph_index": para_idx,
                "source_location": f"Paragraph {para_idx}"
            }

        return {"found": False, "paragraph_index": None, "source_location": None}

    @classmethod
    def _normalize_findings(cls, raw_findings: List[Dict[str, Any]], full_text: str) -> List[Dict[str, Any]]:
        normalized = []
        seen_keys = set()

        for idx, f in enumerate(raw_findings):
            if not isinstance(f, dict):
                continue

            quote = str(f.get("quote", "")).strip()
            if not quote or len(quote) < 3:
                continue

            # Deduplication key based on normalized quote and category
            category = str(f.get("category", "General concern")).strip()
            dim = str(f.get("dimension", "bias")).lower().strip()
            if dim not in ("bias", "toxicity", "both"):
                dim = "bias"

            classification = str(f.get("classification", "implicit")).lower().strip()
            if classification not in ("explicit", "implicit", "ambiguous", "not_applicable"):
                classification = "implicit"

            confidence = str(f.get("confidence", "Medium")).capitalize().strip()
            if confidence not in ("High", "Medium", "Low"):
                confidence = "Medium"

            dedup_key = f"{quote[:50].lower()}|{category.lower()}|{classification}"
            if dedup_key in seen_keys:
                continue
            seen_keys.add(dedup_key)

            loc_info = cls._locate_quote_in_text(quote, full_text)

            normalized.append({
                "id": f"finding-{idx + 1}",
                "quote": quote,
                "category": category,
                "dimension": dim,
                "concern_type": str(f.get("concern_type", category)).strip(),
                "classification": classification,
                "classification_reason": str(f.get("classification_reason", "")).strip(),
                "explanation": str(f.get("explanation", "")).strip(),
                "context_and_uncertainty": str(f.get("context_and_uncertainty", "Contextual interpretation required; does not establish verified discriminatory intent.")).strip(),
                "confidence": confidence,
                "neutral_rewrite": str(f.get("neutral_rewrite", "")).strip() or None,
                "source_location": loc_info.get("source_location"),
                "paragraph_index": loc_info.get("paragraph_index")
            })

        return normalized

    @classmethod
    def _compute_aggregations(cls, findings: List[Dict[str, Any]]) -> Dict[str, Any]:
        category_counts = {}
        classification_counts = {"explicit": 0, "implicit": 0, "ambiguous": 0, "not_applicable": 0}
        dimension_counts = {"bias": 0, "toxicity": 0, "both": 0}
        confidence_counts = {"High": 0, "Medium": 0, "Low": 0}

        for f in findings:
            cat = f["category"]
            category_counts[cat] = category_counts.get(cat, 0) + 1

            cls_type = f.get("classification", "implicit")
            if cls_type in classification_counts:
                classification_counts[cls_type] += 1

            dim = f.get("dimension", "bias")
            if dim in dimension_counts:
                dimension_counts[dim] += 1

            conf = f.get("confidence", "Medium")
            if conf in confidence_counts:
                confidence_counts[conf] += 1

        # Format category_counts as list of objects for recharts: [{ "category": ..., "count": ... }]
        category_chart_data = [
            {"category": cat, "count": count}
            for cat, count in sorted(category_counts.items(), key=lambda x: x[1], reverse=True)
        ]

        classification_chart_data = [
            {"name": "Explicit", "value": classification_counts["explicit"], "key": "explicit"},
            {"name": "Implicit", "value": classification_counts["implicit"], "key": "implicit"},
            {"name": "Ambiguous", "value": classification_counts["ambiguous"], "key": "ambiguous"},
            {"name": "Not Applicable", "value": classification_counts["not_applicable"], "key": "not_applicable"},
        ]

        dimension_chart_data = [
            {"name": "Bias Concerns", "count": dimension_counts["bias"] + dimension_counts["both"]},
            {"name": "Toxicity Concerns", "count": dimension_counts["toxicity"] + dimension_counts["both"]},
            {"name": "Overlapping (Both)", "count": dimension_counts["both"]}
        ]

        return {
            "total_findings": len(findings),
            "category_counts": category_counts,
            "category_chart_data": category_chart_data,
            "classification_counts": classification_counts,
            "classification_chart_data": classification_chart_data,
            "dimension_counts": dimension_counts,
            "dimension_chart_data": dimension_chart_data,
            "confidence_counts": confidence_counts
        }

    @classmethod
    def analyze_direct(cls, text: str, base_url: str, model_name: str) -> Tuple[Optional[Dict[str, Any]], Optional[str]]:
        system_prompt = cls._build_analysis_prompt()
        user_prompt = f"Document text to audit for bias, stereotyping, and toxicity:\n\n{text}"

        messages = [
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": user_prompt}
        ]

        raw_output, error = cls._call_ollama_chat(messages, base_url, model_name)
        if error:
            return None, error

        parsed = cls._clean_json_response(raw_output)
        if not parsed or not isinstance(parsed, dict):
            return None, "Failed to parse Ollama analysis response as structured JSON."

        return parsed, None

    @classmethod
    def analyze_chunked(cls, chunks: List[Dict[str, Any]], full_text: str, base_url: str, model_name: str) -> Tuple[Optional[Dict[str, Any]], Optional[str]]:
        all_raw_findings = []
        system_prompt = cls._build_analysis_prompt()

        for chunk in chunks:
            user_msg = (
                f"Document Section #{chunk['index']} ({chunk['heading']}):\n\n{chunk['text']}\n\n"
                "Analyze this specific section for potential bias, stereotyping, exclusionary language, and toxicity."
            )
            raw_output, error = cls._call_ollama_chat(
                [{"role": "system", "content": system_prompt}, {"role": "user", "content": user_msg}],
                base_url,
                model_name
            )
            if error:
                return None, f"Failed analyzing document section {chunk['index']}: {error}"

            parsed = cls._clean_json_response(raw_output)
            if parsed and isinstance(parsed, dict):
                findings = parsed.get("findings", [])
                if isinstance(findings, list):
                    all_raw_findings.extend(findings)

        # Normalize and deduplicate findings across chunks
        normalized_findings = cls._normalize_findings(all_raw_findings, full_text)

        if normalized_findings:
            assessment = "Potential concerns identified"
            explanation = f"Identified {len(normalized_findings)} potential language or framing concern(s) across {len(chunks)} document sections."
        else:
            assessment = "No clear concerns identified in the analyzed text"
            explanation = f"Evaluated {len(chunks)} document sections. No clear potential bias, stereotyping, or toxicity concerns were identified in the source text."

        return {
            "assessment": assessment,
            "assessment_explanation": explanation,
            "findings": normalized_findings
        }, None

    @classmethod
    def analyze_text(cls, text: str, metadata: Optional[Dict[str, Any]] = None) -> Tuple[Optional[Dict[str, Any]], Optional[str], int]:
        if text is None or not isinstance(text, str):
            return None, "No text provided for analysis.", 400

        clean_text = text.strip()
        if not clean_text:
            return None, "Text cannot be empty or contain only whitespace.", 400

        char_count = len(clean_text)
        if char_count > cls.MAX_TEXT_LENGTH:
            return None, (
                f"Document text exceeds the maximum allowed limit of {cls.MAX_TEXT_LENGTH:,} characters "
                f"({char_count:,} characters provided). Please reduce the document size."
            ), 400

        base_url, model_name = cls.get_ollama_config()

        meta = dict(metadata or {})
        meta["character_count"] = char_count
        meta["model_used"] = model_name
        meta["ollama_base_url"] = base_url
        meta["provider"] = "Ollama (Local)"

        chunks = cls.split_into_chunks(clean_text)

        if len(chunks) == 1:
            raw_result, err = cls.analyze_direct(clean_text, base_url, model_name)
            if err:
                return None, err, 502
            raw_findings = raw_result.get("findings", []) if isinstance(raw_result, dict) else []
            findings = cls._normalize_findings(raw_findings, clean_text)
            assessment = raw_result.get("assessment", "No clear concerns identified in the analyzed text")
            if findings and assessment == "No clear concerns identified in the analyzed text":
                assessment = "Potential concerns identified"
            elif not findings and assessment == "Potential concerns identified":
                assessment = "No clear concerns identified in the analyzed text"
            explanation = raw_result.get("assessment_explanation", "")
        else:
            meta["chunk_count"] = len(chunks)
            chunked_result, err = cls.analyze_chunked(chunks, clean_text, base_url, model_name)
            if err:
                return None, err, 502
            findings = chunked_result.get("findings", [])
            assessment = chunked_result.get("assessment", "No clear concerns identified in the analyzed text")
            explanation = chunked_result.get("assessment_explanation", "")

        aggregations = cls._compute_aggregations(findings)

        response_data = {
            "assessment": assessment,
            "assessment_explanation": explanation,
            "findings": findings,
            "metadata": meta,
            **aggregations
        }

        return response_data, None, 200
