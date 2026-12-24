"""Compare model and fallback behavior on a reproducible synthetic holdout."""
from collections import Counter
from random import Random
from statistics import median
from time import perf_counter

from .detection import Detector, Sample


def evaluate():
    generator = Random(402)
    # Fit and score future observations separately. The warm fallback uses
    # its own eligible 40-sample history so it cannot train the forest.
    training = [Sample(generator.randrange(78, 126), True, True) for _ in range(80)]
    holdout = []
    for index in range(120):
        slow = index % 10 == 7
        if slow:
            latency = generator.randrange(142, 420)
        elif index in {14, 39, 65, 83, 113}:
            latency = generator.randrange(128, 174)
        else:
            latency = generator.randrange(75, 133)
        holdout.append((Sample(latency, True, True), slow))

    print("Forward holdout: 120 observations, 12 labeled spikes, 108 labeled normals")
    for name, history in [("model with fallback", training), ("cold-start MAD", training[-40:])]:
        detector = Detector()
        # Warm the eligible model exclusively on the frozen pre-holdout data.
        detector.score(name, history, Sample(500, True))
        counts: Counter[tuple[bool, bool]] = Counter()
        methods: Counter[str] = Counter()
        timings = []
        for current, slow in holdout:
            start = perf_counter()
            detection = detector.score(name, history, current)
            timings.append((perf_counter() - start) * 1000)
            counts[slow, detection is not None] += 1
            if detection:
                methods[detection.method] += 1
        tp, fp = counts[True, True], counts[False, True]
        tn, fn = counts[False, False], counts[True, False]
        print(f"{name} ({len(history)} history): TP={tp} FP={fp} TN={tn} FN={fn}")
        print(f"  Precision={tp / max(tp + fp, 1):.3f} Recall={tp / (tp + fn):.3f} "
              f"F1={2 * tp / (2 * tp + fn + fp):.3f} FPR={fp / (fp + tn):.3f}")
        print(f"  Decision methods: {dict(methods)}; warm scoring median {median(timings):.3f} ms")
        print(f"  {tp} spike detections at the first observation (0 extra samples); {fn} missed")


if __name__ == "__main__":
    evaluate()
