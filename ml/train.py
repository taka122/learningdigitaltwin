from __future__ import annotations

import argparse
import json
from pathlib import Path
from typing import Iterable

import joblib
import pandas as pd
from sklearn.linear_model import LogisticRegression
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler

# Label rule (MVP): end_of_day_fail = 1 if no study sessions OR total study minutes below threshold.
MIN_STUDY_MINUTES = 120
FEATURE_COLUMNS = ["total_study_min", "study_sessions", "break_count", "longest_break_min"]

BASE_DIR = Path(__file__).resolve().parent
ARTIFACT_DIR = BASE_DIR / "artifacts"
DEFAULT_MODEL_PATH = ARTIFACT_DIR / "end_of_day_logreg.joblib"
DEFAULT_META_PATH = ARTIFACT_DIR / "end_of_day_meta.json"
DEFAULT_WEIGHTS_PATH = ARTIFACT_DIR / "end_of_day_weights.json"


def build_demo_dataset() -> pd.DataFrame:
    """Create a small synthetic daily_features dataset if none is provided."""
    demo = [
        {"date": "2025-02-01", "total_study_min": 180, "study_sessions": 3, "break_count": 2, "longest_break_min": 30},
        {"date": "2025-02-02", "total_study_min": 75, "study_sessions": 1, "break_count": 4, "longest_break_min": 90},
        {"date": "2025-02-03", "total_study_min": 210, "study_sessions": 4, "break_count": 3, "longest_break_min": 25},
        {"date": "2025-02-04", "total_study_min": 45, "study_sessions": 0, "break_count": 5, "longest_break_min": 110},
        {"date": "2025-02-05", "total_study_min": 130, "study_sessions": 2, "break_count": 3, "longest_break_min": 50},
        {"date": "2025-02-06", "total_study_min": 95, "study_sessions": 1, "break_count": 2, "longest_break_min": 70},
        {"date": "2025-02-07", "total_study_min": 160, "study_sessions": 3, "break_count": 1, "longest_break_min": 35},
        {"date": "2025-02-08", "total_study_min": 30, "study_sessions": 0, "break_count": 6, "longest_break_min": 140},
        {"date": "2025-02-09", "total_study_min": 185, "study_sessions": 3, "break_count": 2, "longest_break_min": 40},
        {"date": "2025-02-10", "total_study_min": 105, "study_sessions": 1, "break_count": 3, "longest_break_min": 80},
    ]
    return pd.DataFrame(demo)


def load_daily_features(path: Path | None) -> pd.DataFrame:
    if path and path.exists():
        return pd.read_csv(path)
    return build_demo_dataset()


def add_label(df: pd.DataFrame) -> pd.DataFrame:
    if "end_of_day_fail" not in df.columns:
        df = df.copy()
        df["end_of_day_fail"] = (
            (df["study_sessions"] <= 0) | (df["total_study_min"] < MIN_STUDY_MINUTES)
        ).astype(int)
    return df


def train_model(df: pd.DataFrame) -> Pipeline:
    X = df[FEATURE_COLUMNS]
    y = df["end_of_day_fail"]

    model = Pipeline(
        [
            ("scale", StandardScaler()),
            ("clf", LogisticRegression(max_iter=500, random_state=42)),
        ]
    )
    model.fit(X, y)
    return model


def dump_meta(meta_path: Path, features: Iterable[str]) -> None:
    meta = {
        "feature_columns": list(features),
        "label_name": "end_of_day_fail",
        "label_rule": f"1 if study_sessions <= 0 OR total_study_min < {MIN_STUDY_MINUTES}",
        "min_study_minutes": MIN_STUDY_MINUTES,
    }
    meta_path.write_text(json.dumps(meta, indent=2))


def print_coefficients(model: Pipeline) -> None:
    scaler: StandardScaler = model.named_steps["scale"]
    clf: LogisticRegression = model.named_steps["clf"]

    coefs = pd.Series(clf.coef_[0], index=FEATURE_COLUMNS)
    summary = pd.DataFrame(
        {
            "feature": coefs.index,
            "coef": coefs.values,
            "mean": scaler.mean_,
            "scale": scaler.scale_,
            "abs_coef": coefs.abs().values,
        }
    ).sort_values("abs_coef", ascending=False)

    print("\nTop weighted features (standardized):")
    for _, row in summary.head(4).iterrows():
        print(
            f"- {row['feature']}: coef={row['coef']:.3f}, mean={row['mean']:.2f}, scale={row['scale']:.2f}"
        )


def dump_weights_json(model: Pipeline, path: Path) -> dict:
    scaler: StandardScaler = model.named_steps["scale"]
    clf: LogisticRegression = model.named_steps["clf"]

    payload = {
        "feature_columns": FEATURE_COLUMNS,
        "coef": clf.coef_[0].tolist(),
        "intercept": float(clf.intercept_[0]),
        "mean": scaler.mean_.tolist(),
        "scale": scaler.scale_.tolist(),
    }
    path.write_text(json.dumps(payload, indent=2))
    return payload


def main() -> None:
    parser = argparse.ArgumentParser(description="Train end_of_day_fail predictor.")
    parser.add_argument(
        "--csv",
        type=Path,
        default=None,
        help="Path to daily_features CSV. If omitted, a synthetic demo dataset is used.",
    )
    parser.add_argument(
        "--model-path",
        type=Path,
        default=DEFAULT_MODEL_PATH,
        help="Where to save the trained model.",
    )
    parser.add_argument(
        "--meta-path",
        type=Path,
        default=DEFAULT_META_PATH,
        help="Where to save model metadata (features, label rule).",
    )
    args = parser.parse_args()

    ARTIFACT_DIR.mkdir(parents=True, exist_ok=True)

    df = load_daily_features(args.csv)
    df = add_label(df)

    model = train_model(df)
    joblib.dump(model, args.model_path)
    dump_meta(args.meta_path, FEATURE_COLUMNS)

    print(f"Trained on {len(df)} days.")
    print_coefficients(model)
    print(f"Saved model -> {args.model_path}")
    print(f"Saved meta  -> {args.meta_path}")

    weights = dump_weights_json(model, DEFAULT_WEIGHTS_PATH)
    print(f"Saved weights -> {DEFAULT_WEIGHTS_PATH}")

    # Also copy weights to web/public for the front-end simulator (best effort)
    public_weights = BASE_DIR.parent / "web" / "public" / "danger_model.json"
    try:
        public_weights.parent.mkdir(parents=True, exist_ok=True)
        public_weights.write_text(json.dumps(weights, indent=2))
        print(f"Copied weights to front -> {public_weights}")
    except Exception as exc:  # noqa: BLE001
        print(f"Warning: failed to copy weights to front: {exc}")


if __name__ == "__main__":
    main()
