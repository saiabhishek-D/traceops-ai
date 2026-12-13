from asyncio import sleep
from enum import StrEnum
from typing import Literal

from fastapi import FastAPI
from fastapi.responses import JSONResponse
from pydantic import BaseModel

SLOW_DELAY_SECONDS = 1.5


class Scenario(StrEnum):
    HEALTHY = "healthy"
    SLOW = "slow"
    FAILURE = "failure"


class ProbeResponse(BaseModel):
    scenario: Scenario
    status: Literal["ok", "unavailable"]


app = FastAPI(title="TraceOps Demo Target", docs_url=None, redoc_url=None)


@app.get("/probe", response_model=ProbeResponse, responses={503: {"model": ProbeResponse}})
async def probe(scenario: Scenario = Scenario.HEALTHY) -> ProbeResponse | JSONResponse:
    if scenario is Scenario.SLOW:
        await sleep(SLOW_DELAY_SECONDS)
    if scenario is Scenario.FAILURE:
        result = ProbeResponse(scenario=scenario, status="unavailable")
        return JSONResponse(status_code=503, content=result.model_dump(mode="json"))
    return ProbeResponse(scenario=scenario, status="ok")
