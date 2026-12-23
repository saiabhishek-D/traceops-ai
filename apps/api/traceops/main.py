import logging
from typing import Literal

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError
from starlette.exceptions import HTTPException

from .api import router
from .db import engine


logger = logging.getLogger("traceops.api")


app = FastAPI(title="TraceOps AI", version="1.0.0")
app.include_router(router)


@app.middleware("http")
async def disable_api_caching(request: Request, call_next):
    response = await call_next(request)
    if request.url.path.startswith("/v1/"):
        response.headers["Cache-Control"] = "no-store"
    return response


@app.exception_handler(HTTPException)
def http_error(request: Request, exc: HTTPException):
    return JSONResponse({"error": {"code": f"http_{exc.status_code}", "message": str(exc.detail)}},
                        status_code=exc.status_code, headers=exc.headers)


@app.exception_handler(RequestValidationError)
def invalid_request(request: Request, exc: RequestValidationError):
    fields = [{"field": ".".join(map(str, item["loc"][1:])), "message": item["msg"]} for item in exc.errors()]
    return JSONResponse({"error": {"code": "validation", "message": "Check the submitted fields", "fields": fields}}, status_code=422)


@app.exception_handler(SQLAlchemyError)
def database_error(request: Request, exc: SQLAlchemyError):
    logger.warning("Database request failed (%s)", type(exc).__name__)
    return JSONResponse({"error": {"code": "database_unavailable", "message": "Workspace storage is temporarily unavailable"}}, status_code=503)


@app.get("/healthz")
def liveness() -> dict[str, Literal["ok"]]:
    return {"status": "ok"}


@app.get("/readyz")
def readiness():
    try:
        with engine().connect() as db:
            db.execute(text("SELECT 1 FROM activity_log LIMIT 1"))
    except (RuntimeError, SQLAlchemyError):
        return JSONResponse({"status": "unavailable"}, status_code=503)
    return {"status": "ok"}
