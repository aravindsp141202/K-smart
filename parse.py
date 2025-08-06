import os
import tempfile
import traceback
from fastapi import APIRouter, UploadFile, File
from fastapi.responses import JSONResponse
from llama_parse import LlamaParse
router = APIRouter()
parser = LlamaParse(result_type="text",api_key=os.getenv("LLAMA_CLOUD_API_KEY"))  

@router.post("/parsefile")
async def parse_file_endpoint(file: UploadFile = File(...)):
    """
    Platform-independent file handling using tempfile module.
    Uses LlamaParse's async methods for parsing.
    """
    try:
        print(f"File received: {file.filename}")
        
        # Create a temporary file using the tempfile module
        fd, temp_path = tempfile.mkstemp(suffix=os.path.splitext(file.filename)[1])
        
        try:
            # Write content to temporary file
            with os.fdopen(fd, 'wb') as tmp:
                content = await file.read()
                tmp.write(content)
                print(f"File saved to temporary location: {temp_path}")
            
            # Extract file extension to check if it's supported
            file_extension = file.filename.split('.')[-1].lower()
            supported_extensions = ['pdf', 'xlsx', 'docx', 'doc', 'xls']
            
            if file_extension not in supported_extensions:
                return JSONResponse(
                    {"error": f"Unsupported file type: {file_extension}. Supported types: {', '.join(supported_extensions)}"}, 
                    status_code=400
                )
            
            # Parse the file with LlamaParse's async method
            print(f"Parsing {file_extension} file with LlamaParse (async)")
            documents = await parser.aload_data(temp_path)
            
            extracted_text = ""
            for doc in documents:
                extracted_text += doc.text + "\n"
            
            print(f"Extracted text length: {len(extracted_text)} characters")
            
            return JSONResponse({"extracted_text": extracted_text})
            
        finally:
            # Always clean up the temp file
            try:
                os.unlink(temp_path)
                print(f"Temporary file removed: {temp_path}")
            except Exception as cleanup_error:
                print(f"Warning: Could not remove temporary file: {cleanup_error}")
    
    except Exception as e:
        print(f"Error processing file: {str(e)}")
        traceback.print_exc()
        return JSONResponse({"error": str(e)}, status_code=500)
