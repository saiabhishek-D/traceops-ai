import logging
import math
from collections import OrderedDict
from dataclasses import dataclass
from statistics import median
from threading import Lock
from time import monotonic
from typing import Sequence

from sklearn.ensemble import IsolationForest


logger = logging.getLogger("traceops.detection")
MIN_MODEL_SAMPLES = 50
MIN_BASELINE_SAMPLES = 8


@dataclass(frozen=True)
class Sample:
    latency: int
    ok: bool
    seeded: bool = False


@dataclass(frozen=True)
class Detection:
    method: str
    score: float
    expected: int
    history: int
    seeded: int


def features(sample: Sample, previous: Sequence[Sample]) -> tuple[float, float]:
    recent = [*previous[-4:], sample]
    return math.log1p(sample.latency), sum(not item.ok for item in recent) / len(recent)


class Detector:
    def __init__(self):
        self._models: OrderedDict[str, tuple[float, IsolationForest]] = OrderedDict()
        self._lock = Lock()

    def _model(self, key: str, history: list[Sample]) -> IsolationForest:
        instant = monotonic()
        with self._lock:
            saved = self._models.get(key)
            if saved and instant - saved[0] < 300:
                self._models.move_to_end(key)
                return saved[1]
        training = [features(item, history[max(0, index - 4):index]) for index, item in enumerate(history)]
        model = IsolationForest(n_estimators=75, max_samples=min(128, len(training)), contamination=0.06, random_state=42, n_jobs=1)
        model.fit(training)
        with self._lock:
            self._models[key] = (instant, model)
            self._models.move_to_end(key)
            if len(self._models) > 128:
                self._models.popitem(last=False)
        return model

    def score(self, key: str, history: list[Sample], current: Sample) -> Detection | None:
        healthy = [sample.latency for sample in history if sample.ok]
        if not current.ok or len(healthy) < MIN_BASELINE_SAMPLES:
            return None
        expected = round(median(healthy))
        if current.latency < max(expected + 45, expected * 1.35):
            return None
        seeded = sum(sample.seeded for sample in history)
        if len(healthy) >= MIN_MODEL_SAMPLES:
            try:
                score = -float(self._model(key, history).decision_function([features(current, history)])[0])
                if score > 0:
                    return Detection("isolation_forest", round(score, 6), expected, len(history), seeded)
            except (ValueError, FloatingPointError):
                logger.warning("Isolation Forest unavailable for this observation, using MAD")
        mad = median(abs(value - expected) for value in healthy)
        score = (current.latency - expected) / max(10, 1.4826 * mad)
        return Detection("mad", round(score, 4), expected, len(history), seeded) if score >= 4 else None
