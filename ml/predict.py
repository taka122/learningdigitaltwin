from __future__ import annotations

import argparse
import json
from pathlib import Path
from typing import Iterable, List

import joblib
import numpy as np
import pandas as pd
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler

BASE_DIR = Path(__file__).resolve().parent
DEFAULT_MODEL_PATH = BASE_DIR / "artifacts" / "end_of_day_logreg.joblib"
DEFAULT_META_PATH = BASE_DIR / "artifacts" / "end_of_day_meta.json"


def load_meta(meta_path: Path) -> dict:
    if not meta_path.exists():
        raise FileNotFoundError(f"meta file not found: {meta_path}")
    return json.loads(meta_path.read_text())


def parse_json_record(json_str: str) -> pd.DataFrame:
    payload = json.loads(json_str)
    if isinstance(payload, dict):
        return pd.DataFrame([payload])
    if isinstance(payload, list):
        return pd.DataFrame(payload)
    raise ValueError("JSON must be an object or list of objects.")


def load_inputs(args: argparse.Namespace) -> pd.DataFrame:
    sources: List[pd.DataFrame] = []
    if args.json:
        sources.append(parse_json_record(args.json))
    if args.csv:
        csv_path = Path(args.csv)
        if not csv_path.exists():
            raise FileNotFoundError(f"CSV not found: {csv_path}")
        sources.append(pd.read_csv(csv_path))

    if not sources:
        raise ValueError("Provide --json '{...}' or --csv path/to/file.csv")

    return pd.concat(sources, ignore_index=True)


def ensure_features(df: pd.DataFrame, features: Iterable[str]) -> pd.DataFrame:
    missing = [col for col in features if col not in df.columns]
    if missing:
        raise ValueError(f"Missing required columns: {missing}")
    return df[list(features)].astype(float)


def explain_row(
    model: Pipeline, feature_values: np.ndarray, feature_names: List[str]
) -> tuple[float, float, List[tuple[str, float, float]]]:
    scaler: StandardScaler = model.named_steps["scale"]
    clf = model.named_steps["clf"]

    feature_df = pd.DataFrame([feature_values], columns=feature_names)
    x_scaled = scaler.transform(feature_df)[0]
    contributions = x_scaled * clf.coef_[0]
    logit = clf.intercept_[0] + contributions.sum()
    prob = float(1.0 / (1.0 + np.exp(-logit)))

    ordered = sorted(
        zip(feature_names, feature_values, contributions),
        key=lambda x: abs(x[2]),
        reverse=True,
    )
    top = ordered[:3]
    return prob, logit, top


def main() -> None:
    parser = argparse.ArgumentParser(description="Predict end_of_day_fail probability.")
    parser.add_argument("--json", help="Inline JSON object or list with daily features.")
    parser.add_argument("--csv", help="CSV file with daily features (one row per day).")
    parser.add_argument(
        "--model-path", type=Path, default=DEFAULT_MODEL_PATH, help="Path to joblib model."
    )
    parser.add_argument(
        "--meta-path", type=Path, default=DEFAULT_META_PATH, help="Path to metadata JSON."
    )
    args = parser.parse_args()

    if not args.model_path.exists():
        raise FileNotFoundError(f"model not found: {args.model_path}")

    meta = load_meta(args.meta_path)
    feature_names = meta["feature_columns"]

    df_raw = load_inputs(args)
    X = ensure_features(df_raw, feature_names)

    model: Pipeline = joblib.load(args.model_path)
    probs = model.predict_proba(X)[:, 1]

    for idx, (row, prob) in enumerate(zip(df_raw.to_dict(orient="records"), probs)):
        day_label = row.get("date") or f"row_{idx}"
        prob_explain, logit, top = explain_row(
            model, X.iloc[idx].to_numpy(), feature_names
        )
        # predict_proba and manual prob should be identical; prob_explain is reported for clarity.
        print(f"[{day_label}] danger_probability={prob:.3f} (logit={logit:.3f})")
        for feat, value, contrib in top:
            print(f"  {feat}={value:.2f} -> logit_contrib={contrib:.3f}")


if __name__ == "__main__":
    main()
