import asyncio
import ipaddress
from dataclasses import replace
from unittest.mock import AsyncMock

import httpx
import pytest

from traceops.config import Settings
from traceops.detection import Detector, Sample
from traceops.probe import probe
from traceops.targets import BlockedTarget, public_target, resolve_target


CONFIG = Settings("", "http://localhost:3000", False, frozenset({"api.example.test"}), None, None)


@pytest.mark.parametrize("url", [
    "http://api.example.test", "https://other.example.test", "https://api.example.test:444",
    "https://user@api.example.test", "https://api.example.test/#part", "https://api.example.test.",
])
def test_target_policy_rejects_unsupported_endpoints(url):
    with pytest.raises(BlockedTarget):
        public_target(url, CONFIG)


def test_worker_rejects_nonpublic_dns_answers_and_pins_public_address(monkeypatch):
    async def run():
        loop = asyncio.get_running_loop()
        resolve = AsyncMock(return_value=[
            (0, 0, 0, "", ("93.184.216.34", 443)), (0, 0, 0, "", ("10.42.0.7", 443)),
        ])
        monkeypatch.setattr(loop, "getaddrinfo", resolve)
        with pytest.raises(BlockedTarget):
            await resolve_target("https://api.example.test/health", CONFIG)
        resolve.return_value = [(0, 0, 0, "", ("93.184.216.34", 443))]
        seen = []

        def redirect(request):
            seen.append(request)
            return httpx.Response(302, headers={"Location": "https://unused.example.test/"})

        async with httpx.AsyncClient(transport=httpx.MockTransport(redirect), trust_env=False) as client:
            result = await probe(client, "https://api.example.test/health", 500, CONFIG)
        assert result.outcome == "blocked"
        assert len(seen) == 1
        assert ipaddress.ip_address(seen[0].url.host).is_global
        assert seen[0].headers["host"] == "api.example.test"
        assert seen[0].extensions["sni_hostname"] == "api.example.test"
    asyncio.run(run())


def test_probe_records_healthy_http_error_and_deadline():
    config = replace(CONFIG, demo_probe_url="http://demo.test/health")

    async def run():
        async def handler(request):
            await asyncio.sleep(delays.pop(0))
            return httpx.Response(codes.pop(0))

        delays = [0, 0, 0.1]
        codes = [200, 500, 200]
        async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
            assert (await probe(client, "demo://probe", 500, config)).outcome == "ok"
            wrong = await probe(client, "demo://probe", 500, config)
            assert (wrong.outcome, wrong.status_code) == ("http_error", 500)
            assert (await probe(client, "demo://probe", 10, config)).outcome == "timeout"
    asyncio.run(run())


def test_isolation_forest_and_cold_start_fallback():
    detector = Detector()
    history = [Sample(75 + (index * 13) % 25, True, True) for index in range(80)]
    assert detector.score("normal", history, Sample(82, True)) is None
    trained = detector.score("model", history, Sample(1550, True))
    assert trained and trained.method == "isolation_forest" and trained.score > 0
    assert trained.seeded == 80
    fallback = detector.score("fallback", history[:12], Sample(500, True))
    assert fallback and fallback.method == "mad"
    assert detector.score("no-history", history[:4], Sample(500, True)) is None
