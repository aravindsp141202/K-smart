
import uvicorn
from fastapi import FastAPI, Request,UploadFile , File
from fastapi.responses import JSONResponse,HTMLResponse
from analyze import analyze_work_product
from fastapi.staticfiles import StaticFiles

###########################
# 5. FastAPI Server Setup #
###########################

app = FastAPI()
from fastapi.templating import Jinja2Templates
templates = Jinja2Templates(directory="templates")
app.mount("/static", StaticFiles(directory="static"), name="static")

@app.get("/", response_class=HTMLResponse)
async def read_starter(request: Request):
    """
    Serves the starter.html template at the root ("/") endpoint.
    """
    return templates.TemplateResponse("index.html", {"request": request})
@app.post("/analyze")
async def analyze(data: dict):
    """
    POST endpoint to handle the JSON from the front end.
    Expects a JSON body with keys:
        "work_product", "supplier_work_product",
        "work_product_characteristics", "supplier_wp_characteristics",
        "document_text"
    Then it calls analyze_work_product(...) and returns JSON.
    """
    work_product = data.get("work_product", "")
    supplier_work_product = data.get("supplier_work_product", "")
    wp_characteristics = data.get("work_product_characteristics", "")
    supplier_wp_characteristics = data.get("supplier_wp_parsed", "")
    document_text = data.get("document_text", "")
    print("the work product is", work_product)
    print("the supplier work product is", supplier_work_product)    
    print("the work product characteristics is", wp_characteristics)
    print("the supplier work product characteristics is", supplier_wp_characteristics)
    result = analyze_work_product(
        work_product,
        supplier_work_product,
        wp_characteristics,
        supplier_wp_characteristics,
        document_text
    )
    return JSONResponse(content=result)
from parse import router as parse_router
app.include_router(parse_router, prefix="/files", tags=["File Parsing"])

if __name__ == "__main__":

    uvicorn.run(app, host="0.0.0.0", port=8000)