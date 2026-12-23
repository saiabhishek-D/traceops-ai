import asyncio
import time
from dataclasses import dataclass

import httpx

from .config import Settings
from .targets import BlockedTarget, resolve_target


@dataclass(frozen=True)
class Probe:
    outcome: str
    latency_ms: int
    status_code: int | None = None


async def probe(client: httpx.AsyncClient, endpoint: str, timeout_ms: int, config: Settings) -> Probe:
    started = time.monotonic()

    def result(outcome: str, status_code: int | None = None) -> Probe:
        return Probe(outcome, round((time.monotonic() - started) * 1000), status_code)

    try:
        async with asyncio.timeout(timeout_ms / 1000):
            destination = await resolve_target(endpoint, config)
            headers = {"User-Agent": "TraceOps/1.0"}
            extensions = {}
            if destination.hostname:
                headers["Host"] = destination.hostname
                extensions["sni_hostname"] = destination.hostname
            # Inspect response headers and close the stream without downloading a body.
            async with client.stream("GET", destination.url, headers=headers, extensions=extensions, follow_redirects=False) as response:
                status = response.status_code
                if 300 <= status < 400:
                    return result("blocked")
                return result("ok" if 200 <= status < 300 else "http_error", status)
    except BlockedTarget:
        return result("blocked")
    except (TimeoutError, httpx.TimeoutException):
        return result("timeout")
    except (OSError, httpx.HTTPError):
        return result("network_error")
