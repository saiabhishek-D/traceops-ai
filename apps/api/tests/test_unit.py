import asyncio
from unittest.mock import AsyncMock

from traceops import demo


def test_slow_probe_requests_only_the_fixed_delay(monkeypatch):
    sleep = AsyncMock()
    monkeypatch.setattr(demo, "sleep", sleep)

    result = asyncio.run(demo.probe(demo.Scenario.SLOW))

    sleep.assert_awaited_once_with(1.5)
    assert result.status == "ok"
