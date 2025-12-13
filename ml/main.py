from __future__ import annotations

from pathlib import Path

import pandas as pd
from sklearn.linear_model import LogisticRegression
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler

BASE_DIR = Path(__file__).parent
DATA_PATH = BASE_DIR / "data" / "dummy_events.csv"


def load_data(csv_path: Path) -> pd.DataFrame:
    """Read dummy behaviour logs."""
    return pd.read_csv(csv_path)


def train_model(df: pd.DataFrame) -> Pipeline:
    """
    Train a minimal classifier.

    - StandardScaler keeps features on similar scales so the model does not over-weight time.
    - LogisticRegression gives calibrated probabilities for early-risk alerts.
    """
    feature_cols = ["focus_ratio", "pause_count", "session_minutes"]
    labels = df["is_struggling"]

    model = Pipeline(
        [
            ("scale", StandardScaler()),
            ("clf", LogisticRegression(max_iter=200, random_state=42)),
        ]
    )
    model.fit(df[feature_cols], labels)
    return model


def main() -> None:
    df = load_data(DATA_PATH)
    model = train_model(df)

    # Two fictitious sessions to show how probabilities will be surfaced to the app.
    inference_samples = pd.DataFrame(
        [
            {"focus_ratio": 0.32, "pause_count": 5, "session_minutes": 14},
            {"focus_ratio": 0.8, "pause_count": 1, "session_minutes": 32},
        ]
    )

    probs = model.predict_proba(inference_samples)[:, 1]
    for record, prob in zip(inference_samples.to_dict(orient="records"), probs):
        print(f"input={record} -> risk_probability={prob:.3f}")


if __name__ == "__main__":
  main()
