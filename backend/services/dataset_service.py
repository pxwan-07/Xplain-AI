import os
import uuid
import pandas as pd
from werkzeug.utils import secure_filename
from config import Config

class DatasetService:
    ALLOWED_EXTENSIONS = {'csv', 'xls', 'xlsx'}

    @classmethod
    def allowed_file(cls, filename):
        return '.' in filename and filename.rsplit('.', 1)[1].lower() in cls.ALLOWED_EXTENSIONS

    @classmethod
    def process_upload(cls, file):
        if not file:
            return None, "No file provided."
        
        if file.filename == '':
            return None, "Empty filename."

        if not cls.allowed_file(file.filename):
            return None, "Unsupported file type. Only CSV and Excel files are allowed."

        filename = secure_filename(file.filename)
        # Create a unique filename to avoid overwrites
        unique_filename = f"{uuid.uuid4()}_{filename}"
        
        os.makedirs(Config.UPLOAD_FOLDER, exist_ok=True)
        filepath = os.path.join(Config.UPLOAD_FOLDER, unique_filename)
        
        try:
            file.save(filepath)
            
            # Read metadata using pandas
            ext = filename.rsplit('.', 1)[1].lower()
            if ext == 'csv':
                df = pd.read_csv(filepath)
            else:
                df = pd.read_excel(filepath)
                
            if df.empty:
                os.remove(filepath)
                return None, "The uploaded dataset is empty."

            # Collect metadata
            metadata = {
                "filename": filename,
                "saved_path": filepath,
                "num_rows": int(df.shape[0]),
                "num_columns": int(df.shape[1]),
                "columns": df.columns.tolist(),
                "data_types": df.dtypes.astype(str).to_dict(),
                "preview": df.head(5).to_dict(orient='records')
            }
            
            return metadata, None
            
        except pd.errors.EmptyDataError:
            if os.path.exists(filepath):
                os.remove(filepath)
            return None, "The uploaded dataset is empty or malformed."
        except Exception as e:
            if os.path.exists(filepath):
                os.remove(filepath)
            return None, "Server-side processing error during dataset upload."
