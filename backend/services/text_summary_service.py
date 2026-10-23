import os
import re
import json
import logging
import urllib.request
import urllib.error
from typing import Dict, Any, List, Tuple, Optional
from config import Config

logger = logging.getLogger(__name__)

class TextSummaryService:
    MAX_TEXT_LENGTH = 200_000 # Matches Phase T1 limit
    # Threshold for single-stage vs multi-stage chunked summarization (in characters)
    CHUNK_THRESHOLD_CHARS = 16_000
    TARGET_CHUNK_CHARS = 14_000
    CHUNK_OVERLAP_CHARS = 800
    REQUEST_TIMEOUT_SECONDS = 120 # Local LLMs can take time on CPU/GPU

    @classmethod
    def get_ollama_config(cls) -> Tuple[str, str]:
        """
        Retrieves configured local Ollama base URL and model.
        """
        base_url = getattr(Config, 'OLLAMA_BASE_URL', None) or os.environ.get('OLLAMA_BASE_URL', 'http://localhost:11434')
        base_url = base_url.strip().rstrip('/')
        model = getattr(Config, 'OLLAMA_MODEL', None) or os.environ.get('OLLAMA_MODEL', 'llama3.2:latest')
        model = model.strip()
        return base_url, model

    @classmethod
    def split_into_chunks(cls, text: str) -> List[Dict[str, Any]]:
        """
        Splits text into overlapping chunks at paragraph boundaries when possible.
        Preserves natural section headings and reading order.
        """
        if len(text) <= cls.CHUNK_THRESHOLD_CHARS:
            return [{"index": 1, "text": text, "heading": "Full Content"}]

        paragraphs = re.split(r'(\n\s*\n+)', text)
        chunks = []
        current_chunk_parts = []
        current_len = 0
        chunk_idx = 1

        for part in paragraphs:
            part_len = len(part)
            if current_len + part_len > cls.TARGET_CHUNK_CHARS and current_chunk_parts:
                chunk_str = "".join(current_chunk_parts).strip()
                # Try to detect an opening heading in the chunk
                first_line = chunk_str.split('\n', 1)[0].strip()
                heading = first_line[:80] if len(first_line) <= 80 and not first_line.endswith('.') else f"Section {chunk_idx}"

                chunks.append({
                    "index": chunk_idx,
                    "text": chunk_str,
                    "heading": heading
                })
                chunk_idx += 1

                # Carry over overlap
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
        """
        Sends chat completion request to local Ollama HTTP API with format=json.
        Never transmits data outside localhost / configured local endpoint.
        """
        endpoint = f"{base_url}/api/chat"
        payload = {
            "model": model_name,
            "messages": messages,
            "format": "json",
            "stream": False,
            "options": {
                "temperature": 0.2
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
                status_code = response.getcode()
                resp_bytes = response.read()
                resp_json = json.loads(resp_bytes.decode('utf-8'))

                msg_content = resp_json.get("message", {}).get("content", "")
                if not msg_content:
                    return None, "Local Ollama returned an empty message response."
                return msg_content, None

        except urllib.error.HTTPError as e:
            code = e.code
            err_body = ""
            try:
                err_body = e.read().decode('utf-8')
            except Exception:
                pass

            if code == 404:
                return None, (
                    f"Model '{model_name}' was not found in local Ollama. "
                    f"Please pull the model locally by running 'ollama pull {model_name}' in your terminal."
                )
            return None, f"Local Ollama returned HTTP error {code}: {e.reason or err_body}"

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
        """
        Safely parses JSON from Ollama output, handling potential markdown code blocks.
        """
        if not raw_content:
            return None

        # Clean code fence if model wrapped in ```json ... ```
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
            # Fallback: search for first { and last }
            start = content.find('{')
            end = content.rfind('}')
            if start != -1 and end != -1 and end > start:
                try:
                    return json.loads(content[start:end+1])
                except Exception:
                    pass
            return None

    @classmethod
    def summarize_direct(cls, text: str, base_url: str, model_name: str) -> Tuple[Optional[Dict[str, Any]], Optional[str]]:
        """
        Direct single-pass summarization for short/medium documents using local Ollama.
        """
        system_prompt = (
            "You are a neutral, rigorous, factual document summarizer for Xplain AI running locally via Ollama.\n"
            "Strict Instructions:\n"
            "1. Use ONLY information directly stated or clearly supported by the source text.\n"
            "2. Preserve important qualifications, dates, numbers, named entities, and the author's stated position.\n"
            "3. Distinguish factual claims reported in the text from opinions, recommendations, or conclusions made by the author.\n"
            "4. Preserve stated uncertainties, doubts, and disagreements.\n"
            "5. Do NOT introduce outside facts, unsupported interpretations, or speculations.\n"
            "6. Do NOT evaluate bias, detect discrimination, or issue verdicts on bias. Bias auditing belongs strictly to a separate audit phase.\n"
            "7. Return a valid JSON object matching the following schema:\n"
            "{\n"
            '  "overall_summary": "Concise paragraph explaining the document\'s central message.",\n'
            '  "key_points": ["Major key point 1", "Major key point 2"],\n'
            '  "main_topics": ["Topic 1", "Topic 2"],\n'
            '  "section_summaries": [\n'
            '    {"section_title": "Section or Part title", "summary": "Concise summary of this part."}\n'
            "  ]\n"
            "}"
        )

        user_prompt = f"Document content to summarize:\n\n{text}"

        messages = [
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": user_prompt}
        ]

        raw_output, error = cls._call_ollama_chat(messages, base_url, model_name)
        if error:
            return None, error

        parsed = cls._clean_json_response(raw_output)
        if not parsed or not isinstance(parsed, dict):
            return None, "Failed to parse Ollama model response as structured JSON."

        return {
            "overall_summary": parsed.get("overall_summary", ""),
            "key_points": parsed.get("key_points", []),
            "main_topics": parsed.get("main_topics", []),
            "section_summaries": parsed.get("section_summaries", []),
        }, None

    @classmethod
    def summarize_chunked(cls, chunks: List[Dict[str, Any]], base_url: str, model_name: str) -> Tuple[Optional[Dict[str, Any]], Optional[str]]:
        """
        Multi-stage summarization for long documents using local Ollama.
        Step 1: Summarize each chunk to capture local detail, preserve sections and reading order.
        Step 2: Synthesize chunk summaries into a cohesive overall summary, consolidated key points, and main topics.
        """
        chunk_summaries = []

        chunk_sys_prompt = (
            "You are an objective document summarizer running locally via Ollama. Summarize this specific excerpt of a larger document.\n"
            "1. Ground your summary strictly in this text only.\n"
            "2. Preserve dates, numbers, entities, and author statements.\n"
            "3. Do not infer bias or render bias verdicts.\n"
            "4. Return a valid JSON object:\n"
            "{\n"
            '  "section_title": "Identifiable heading or brief topic",\n'
            '  "summary": "1-2 paragraphs summarizing this section",\n'
            '  "key_points": ["Key point 1", "Key point 2"]\n'
            "}"
        )

        for chunk in chunks:
            user_msg = f"Document Chunk #{chunk['index']} (Context: {chunk['heading']}):\n\n{chunk['text']}"
            raw_output, error = cls._call_ollama_chat(
                [{"role": "system", "content": chunk_sys_prompt}, {"role": "user", "content": user_msg}],
                base_url,
                model_name
            )
            if error:
                return None, f"Failed while summarizing document section {chunk['index']}: {error}"

            parsed = cls._clean_json_response(raw_output)
            if parsed and isinstance(parsed, dict):
                chunk_summaries.append({
                    "section_title": parsed.get("section_title") or chunk["heading"],
                    "summary": parsed.get("summary", ""),
                    "key_points": parsed.get("key_points", [])
                })
            else:
                chunk_summaries.append({
                    "section_title": chunk["heading"],
                    "summary": "Summary unavailable for this section.",
                    "key_points": []
                })

        # Step 2: Synthesis Call
        synthesis_sys_prompt = (
            "You are an expert document synthesizer running locally via Ollama. You are provided with structured summaries of sequential sections of a long document.\n"
            "Your task is to combine them into an authoritative overall summary and unified key points.\n"
            "Instructions:\n"
            "1. Synthesize an overall cohesive summary that captures the central message of the entire work.\n"
            "2. Consolidate and de-duplicate the key points across sections.\n"
            "3. Extract the overarching main topics.\n"
            "4. Ground everything strictly in the provided section summaries. Do NOT introduce outside facts or bias classifications.\n"
            "5. Return a valid JSON object:\n"
            "{\n"
            '  "overall_summary": "Unified overall summary paragraph",\n'
            '  "key_points": ["Consolidated key point 1", "Consolidated key point 2"],\n'
            '  "main_topics": ["Main topic 1", "Main topic 2"]\n'
            "}"
        )

        synthesis_input = json.dumps(chunk_summaries, indent=2)
        raw_synth, error = cls._call_ollama_chat(
            [{"role": "system", "content": synthesis_sys_prompt}, {"role": "user", "content": f"Section summaries:\n\n{synthesis_input}"}],
            base_url,
            model_name
        )

        if error:
            return None, f"Failed during final summary synthesis: {error}"

        synth_parsed = cls._clean_json_response(raw_synth)
        if not synth_parsed or not isinstance(synth_parsed, dict):
            return None, "Failed to parse final synthesis summary response from Ollama."

        return {
            "overall_summary": synth_parsed.get("overall_summary", ""),
            "key_points": synth_parsed.get("key_points", []),
            "main_topics": synth_parsed.get("main_topics", []),
            "section_summaries": [
                {"section_title": s["section_title"], "summary": s["summary"]}
                for s in chunk_summaries
            ]
        }, None

    @classmethod
    def generate_summary(cls, text: str, metadata: Optional[Dict[str, Any]] = None) -> Tuple[Optional[Dict[str, Any]], Optional[str], int]:
        """
        Main entry point for document summarization using local Ollama.
        Validates input, chooses single or chunked pipeline, and returns structured summary data.
        Returns: (result_data, error_message, status_code)
        """
        if text is None or not isinstance(text, str):
            return None, "No text provided for summarization.", 400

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

        chunks = cls.split_into_chunks(clean_text)

        if len(chunks) == 1:
            summary_result, err = cls.summarize_direct(clean_text, base_url, model_name)
        else:
            meta["chunk_count"] = len(chunks)
            summary_result, err = cls.summarize_chunked(chunks, base_url, model_name)

        if err:
            return None, err, 502

        response_data = {
            "overall_summary": summary_result.get("overall_summary", ""),
            "key_points": summary_result.get("key_points", []),
            "main_topics": summary_result.get("main_topics", []),
            "section_summaries": summary_result.get("section_summaries", []),
            "metadata": meta,
            "provider": "Ollama (Local)",
            "model": model_name
        }

        return response_data, None, 200
