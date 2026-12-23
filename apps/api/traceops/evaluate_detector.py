"""Compare model and fallback behavior on a reproducible synthetic holdout."""
from random import Random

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

    detector = Detector()
    for name, history in [("model with fallback", training), ("cold-start MAD", training[-40:])]:
        hits = false_positives = 0
        for current, slow in holdout:
            if detector.score(name, history, current) is not None:
                if slow:
                    hits += 1
                else:
                    false_positives += 1
        spikes = sum(slow for _, slow in holdout)
        normals = len(holdout) - spikes
        print(f"{name}: spike recall {hits}/{spikes}, normal false positives {false_positives}/{normals}")


if __name__ == "__main__":
    evaluate()
