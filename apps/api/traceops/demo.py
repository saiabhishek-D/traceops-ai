from asyncio import sleep
from enum import StrEnum
from os import environ
from secrets import compare_digest
from typing import Literal

from fastapi import FastAPI, Header, HTTPException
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


class ManagedScenario(StrEnum):
    NORMAL = "normal"
    SPIKE = "spike"
    ERROR = "error"
    DOWNTIME = "downtime"


class ScenarioChange(BaseModel):
    mode: ManagedScenario


active_mode = ManagedScenario.NORMAL


@app.put("/scenario")
async def set_scenario(payload: ScenarioChange, authorization: str = Header(default="")) -> ScenarioChange:
    global active_mode
    token = environ.get("TRACEOPS_DEMO_TOKEN")
    if not token or not compare_digest(authorization.encode(), ("Bearer " + token).encode()):
        raise HTTPException(403, "Demo control is unavailable")
    active_mode = payload.mode
    return payload


@app.get("/managed")
async def managed_probe():
    mode = active_mode
    if mode == ManagedScenario.NORMAL:
        await sleep(0.08)
    elif mode == ManagedScenario.SPIKE:
        await sleep(SLOW_DELAY_SECONDS)
    elif mode == ManagedScenario.ERROR:
        return JSONResponse({"mode": mode}, status_code=500)
    else:
        await sleep(12)
        return JSONResponse({"mode": mode}, status_code=503)
    return {"mode": mode}
