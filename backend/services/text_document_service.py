import io
import re
from typing import Dict, Any, Tuple, Optional
from werkzeug.utils import secure_filename

class TextDocumentService:
    MAX_FILE_SIZE = 10 * 1024 * 1024  # 10 MB
    MAX_TEXT_LENGTH = 200_000         # 200,000 characters
    ALLOWED_EXTENSIONS = {'txt', 'pdf', 'docx'}

    @classmethod
    def normalize_text(cls, raw_text: str) -> str:
        """
        Basic normalization:
        - Normalize line endings to \n
        - Preserve meaningful paragraph breaks
        - Strip trailing whitespace from lines
        - Preserve source text as accurately as possible without aggressive rewriting
        """
        if not raw_text:
            return ""
        # Normalize carriage returns
        text = raw_text.replace('\r\n', '\n').replace('\r', '\n')
        # Strip trailing spaces on each line while preserving blank lines
        lines = [line.rstrip() for line in text.split('\n')]
        # Collapse 3 or more consecutive newlines into 2 (preserving standard paragraph breaks)
        cleaned = '\n'.join(lines)
        cleaned = re.sub(r'\n{3,}', '\n\n', cleaned)
        return cleaned.strip()

    @classmethod
    def calculate_counts(cls, text: str) -> Tuple[int, int]:
        """
        Returns (character_count, paragraph_count).
        """
        char_count = len(text)
        if not text.strip():
            return 0, 0
        paragraphs = [p for p in re.split(r'\n\s*\n', text.strip()) if p.strip()]
        paragraph_count = max(len(paragraphs), 1)
        return char_count, paragraph_count

    @classmethod
    def process_pasted_text(cls, raw_text: Any) -> Tuple[Optional[Dict[str, Any]], Optional[str], int]:
        """
        Process and validate pasted text.
        Returns: (data_dict, error_message, status_code)
        """
        if raw_text is None:
            return None, "No text provided. Please enter or paste text to prepare.", 400

        if not isinstance(raw_text, str):
            return None, "Invalid text payload format.", 400

        if not raw_text.strip():
            return None, "Text cannot be empty or contain only whitespace.", 400

        normalized = cls.normalize_text(raw_text)
        char_count, paragraph_count = cls.calculate_counts(normalized)

        if char_count > cls.MAX_TEXT_LENGTH:
            return (
                None,
                f"Text exceeds the maximum allowed limit of {cls.MAX_TEXT_LENGTH:,} characters "
                f"(received {char_count:,} characters). Please reduce the text length.",
                400
            )

        result = {
            "text": normalized,
            "extracted_text": normalized,
            "input_type": "pasted",
            "filename": None,
            "character_count": char_count,
            "char_count": char_count,
            "paragraph_count": paragraph_count,
            "extraction_status": "success",
            "warnings": [],
            "metadata": {
                "source": "paste",
                "character_count": char_count,
                "paragraph_count": paragraph_count
            }
        }
        return result, None, 200

    @classmethod
    def extract_txt(cls, file_bytes: bytes) -> Tuple[Optional[str], Optional[str]]:
        """
        Extract text from TXT bytes, supporting UTF-8 and UTF-8 BOM.
        """
        try:
            # utf-8-sig automatically strips UTF-8 BOM if present
            text = file_bytes.decode('utf-8-sig')
            return text, None
        except UnicodeDecodeError:
            return None, "Invalid text encoding. Only UTF-8 encoded text files are supported."
        except Exception:
            return None, "Failed to read the TXT document."

    @classmethod
    def extract_pdf(cls, file_bytes: bytes) -> Tuple[Optional[str], Optional[str], Dict[str, Any]]:
        """
        Extract selectable text from text-based PDF bytes.
        """
        # Signature check: PDF magic bytes
        if not file_bytes.startswith(b'%PDF-'):
            return None, "Invalid PDF file structure. File header does not match PDF format.", {}

        try:
            import pypdf
            reader = pypdf.PdfReader(io.BytesIO(file_bytes))
            total_pages = len(reader.pages)

            if total_pages == 0:
                return None, "The uploaded PDF document contains no pages.", {}

            page_texts = []
            for page in reader.pages:
                try:
                    t = page.extract_text()
                    if t and t.strip():
                        page_texts.append(t.strip())
                except Exception:
                    continue

            combined = "\n\n".join(page_texts).strip()

            if not combined or len(combined.strip()) < 5:
                return (
                    None,
                    "No selectable text could be extracted from this PDF. "
                    "Scanned or image-only PDFs require Optical Character Recognition (OCR), "
                    "which is not supported in this version. Please upload a PDF containing selectable text.",
                    {"total_pages": total_pages}
                )

            return combined, None, {"total_pages": total_pages}
        except Exception as e:
            # Avoid exposing internal stack traces
            return None, "The uploaded PDF file is corrupted or could not be parsed.", {}

    @classmethod
    def extract_docx(cls, file_bytes: bytes) -> Tuple[Optional[str], Optional[str], Dict[str, Any]]:
        """
        Extract paragraph text in reading order from DOCX bytes.
        """
        # Signature check: Zip header for docx PK\x03\x04
        if not file_bytes.startswith(b'PK\x03\x04'):
            return None, "Invalid DOCX file structure. File header does not match standard DOCX format.", {}

        try:
            import docx
            doc = docx.Document(io.BytesIO(file_bytes))

            paragraphs = []
            for p in doc.paragraphs:
                p_text = p.text
                if p_text and p_text.strip():
                    paragraphs.append(p_text.strip())

            # Also check table cells if paragraphs are sparse or part of doc
            table_paragraphs = []
            for table in doc.tables:
                for row in table.rows:
                    row_texts = [cell.text.strip() for cell in row.cells if cell.text.strip()]
                    if row_texts:
                        table_paragraphs.append(" | ".join(row_texts))

            all_content = paragraphs
            if table_paragraphs and not paragraphs:
                all_content = table_paragraphs

            combined = "\n\n".join(all_content).strip()

            if not combined:
                return None, "The DOCX document contains no readable text.", {}

            return combined, None, {"paragraph_elements": len(paragraphs)}
        except Exception:
            return None, "The uploaded DOCX file is corrupted or could not be parsed.", {}

    @classmethod
    def process_document_upload(cls, file_obj) -> Tuple[Optional[Dict[str, Any]], Optional[str], int]:
        """
        Process, validate and extract text from an uploaded document.
        Returns: (data_dict, error_message, status_code)
        """
        if not file_obj or file_obj.filename == '':
            return None, "No document file was selected.", 400

        original_filename = file_obj.filename
        safe_name = secure_filename(original_filename)
        if not safe_name or '.' not in original_filename:
            return None, "Invalid filename or missing file extension.", 400

        ext = original_filename.rsplit('.', 1)[1].lower()
        if ext not in cls.ALLOWED_EXTENSIONS:
            return (
                None,
                f"Unsupported file format '.{ext}'. Supported formats are: .txt, .pdf, .docx",
                400
            )

        # Read file bytes in memory (no disk retention)
        try:
            file_bytes = file_obj.read()
        except Exception:
            return None, "Failed to read uploaded file data.", 400

        file_size = len(file_bytes)
        if file_size == 0:
            return None, "The uploaded file is empty (0 bytes).", 400

        if file_size > cls.MAX_FILE_SIZE:
            return (
                None,
                f"File size exceeds the 10 MB limit ({file_size / (1024 * 1024):.1f} MB). "
                "Please upload a smaller document.",
                413
            )

        raw_extracted_text: Optional[str] = None
        doc_meta: Dict[str, Any] = {
            "original_filename": safe_name,
            "file_size_bytes": file_size,
            "extension": ext
        }

        if ext == 'txt':
            raw_extracted_text, err = cls.extract_txt(file_bytes)
            if err:
                return None, err, 400
        elif ext == 'pdf':
            raw_extracted_text, err, pdf_meta = cls.extract_pdf(file_bytes)
            if err:
                return None, err, 400
            doc_meta.update(pdf_meta)
        elif ext == 'docx':
            raw_extracted_text, err, docx_meta = cls.extract_docx(file_bytes)
            if err:
                return None, err, 400
            doc_meta.update(docx_meta)

        if not raw_extracted_text or not raw_extracted_text.strip():
            return None, "No readable text could be extracted from the document.", 400

        normalized = cls.normalize_text(raw_extracted_text)
        char_count, paragraph_count = cls.calculate_counts(normalized)

        if char_count > cls.MAX_TEXT_LENGTH:
            return (
                None,
                f"Extracted document text exceeds the maximum allowed limit of {cls.MAX_TEXT_LENGTH:,} characters "
                f"({char_count:,} characters extracted). Please reduce the document size or select a smaller excerpt.",
                400
            )

        doc_meta["character_count"] = char_count
        doc_meta["paragraph_count"] = paragraph_count

        result = {
            "text": normalized,
            "extracted_text": normalized,
            "input_type": "document",
            "filename": safe_name,
            "character_count": char_count,
            "char_count": char_count,
            "paragraph_count": paragraph_count,
            "extraction_status": "success",
            "warnings": [],
            "metadata": doc_meta
        }
        return result, None, 200
