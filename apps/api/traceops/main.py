from typing import Literal

from fastapi import FastAPI
from pydantic import BaseModel


class Liveness(BaseModel):
    status: Literal["ok"] = "ok"


app = FastAPI(title="TraceOps AI", version="0.1.0")


@app.get("/healthz")
def liveness() -> Liveness:
    return Liveness()
