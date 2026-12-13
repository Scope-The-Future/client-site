from fastapi import FastAPI
from app.demo import router

app = FastAPI(title="Menu demo")
app.include_router(router)

@app.get("/health")
def health():
    return {"status": "ok"}
