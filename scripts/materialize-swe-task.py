#!/usr/bin/env python3
"""Materialize or grade one pinned SWE task without printing protected content."""

from __future__ import annotations

import argparse
import hashlib
import json
import os
from pathlib import Path
import sys
import types


PARQUET_SHA256 = "a45b1fe4e2f0c8390b2b2938ac83e92ed5979000856808f3679c07812e9e6dcd"


def sha256(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def canonical(value: object) -> bytes:
    return json.dumps(value, ensure_ascii=True, separators=(",", ":"), sort_keys=True).encode("utf-8")


def write_new(path: Path, data: bytes) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    flags = os.O_WRONLY | os.O_CREAT | os.O_EXCL | getattr(os, "O_BINARY", 0)
    descriptor = os.open(path, flags, 0o600)
    try:
        view = memoryview(data)
        while view:
            written = os.write(descriptor, view)
            if written < 1:
                raise RuntimeError("exclusive write made no progress")
            view = view[written:]
    finally:
        os.close(descriptor)


def text_bytes(row: dict, key: str) -> bytes:
    value = row.get(key)
    if not isinstance(value, str):
        raise TypeError(f"{key} is not text")
    return value.encode("utf-8")


def test_metadata(data: bytes) -> tuple[list[str], dict[str, object]]:
    values = json.loads(data.decode("utf-8"))
    if not isinstance(values, list) or any(not isinstance(value, str) or not value for value in values):
        raise TypeError("test list is invalid")
    encoded = canonical(values)
    return values, {"bytes": len(data), "count": len(values), "sha256": sha256(encoded)}


def load_row(parquet_path: Path, task: dict) -> dict:
    import pyarrow.parquet as parquet

    if sha256(parquet_path.read_bytes()) != PARQUET_SHA256:
        raise RuntimeError("pinned Parquet identity mismatch")
    columns = [
        "repo", "instance_id", "base_commit", "patch", "test_patch",
        "problem_statement", "hints_text", "created_at", "version",
        "FAIL_TO_PASS", "PASS_TO_PASS", "environment_setup_commit",
    ]
    table = parquet.read_table(parquet_path, columns=columns, use_threads=False)
    rows = [row for row in table.to_pylist() if row["instance_id"] == task["task_id"]]
    if len(rows) != 1:
        raise RuntimeError("selected SWE task count mismatch")
    row = rows[0]
    binding = task["source_binding"]
    for key in ("repo", "version", "base_commit", "environment_setup_commit"):
        if row.get(key) != binding.get(key):
            raise RuntimeError(f"SWE task {key} drift")
    content_metadata = {}
    for key in ("problem_statement", "hints_text", "patch", "test_patch"):
        data = text_bytes(row, key)
        content_metadata[key] = {"bytes": len(data), "sha256": sha256(data)}
    tests_metadata = {}
    for key in ("FAIL_TO_PASS", "PASS_TO_PASS"):
        _, tests_metadata[key] = test_metadata(text_bytes(row, key))
    if content_metadata != binding["content"] or tests_metadata != binding["tests"]:
        raise RuntimeError("SWE task content metadata drift")
    digest_binding = {
        "dataset_revision": binding["dataset_revision"],
        "repo": binding["repo"],
        "version": binding["version"],
        "base_commit": binding["base_commit"],
        "environment_setup_commit": binding["environment_setup_commit"],
        "image_tag": binding["image_tag"],
        "content": binding["content"],
        "tests": binding["tests"],
    }
    if sha256(canonical(digest_binding)) != task["task_digest"]:
        raise RuntimeError("SWE task digest drift")
    return row


def load_harness(harness_root: Path):
    if not (harness_root / "swebench" / "harness" / "test_spec" / "test_spec.py").is_file():
        raise RuntimeError("pinned SWE harness worktree is absent")
    # The package initializer imports prepare_images on Windows even though
    # this helper never calls its POSIX resource path.
    if sys.platform == "win32" and "resource" not in sys.modules:
        sys.modules["resource"] = types.ModuleType("resource")
    sys.path.insert(0, str(harness_root))
    from swebench.harness.grading import get_eval_report
    from swebench.harness.test_spec.test_spec import make_test_spec
    return make_test_spec, get_eval_report


def test_spec_for(row: dict, harness_root: Path):
    make_test_spec, get_eval_report = load_harness(harness_root)
    return make_test_spec(row, namespace="swebench"), get_eval_report


def materialize(args: argparse.Namespace) -> dict:
    task = json.loads(Path(args.task_record).read_text("utf-8"))
    row = load_row(Path(args.parquet).resolve(strict=True), task)
    test_spec, _ = test_spec_for(row, Path(args.harness_root).resolve(strict=True))
    root = Path(args.out_dir).resolve()
    if root.exists():
        raise RuntimeError("materialization output already exists")
    statement = text_bytes(row, "problem_statement")
    gold = text_bytes(row, "patch")
    test_patch = text_bytes(row, "test_patch")
    eval_script = test_spec.eval_script.encode("utf-8")
    write_new(root / "task" / "problem-statement.md", statement)
    write_new(root / "protected" / "gold.patch", gold)
    write_new(root / "protected" / "eval.sh", eval_script)
    seal = {
        "schema_version": 1,
        "kind": "swe-task-protected-materialization-v1",
        "task_id": task["task_id"],
        "task_digest": task["task_digest"],
        "base_commit": row["base_commit"],
        "image_tag": task["source_binding"]["image_tag"],
        "problem_statement_sha256": sha256(statement),
        "problem_statement_bytes": len(statement),
        "gold_patch_sha256": sha256(gold),
        "gold_patch_bytes": len(gold),
        "test_patch_sha256": sha256(test_patch),
        "test_patch_bytes": len(test_patch),
        "eval_script_sha256": sha256(eval_script),
        "eval_script_bytes": len(eval_script),
        "fail_to_pass_count": len(test_spec.FAIL_TO_PASS),
        "pass_to_pass_count": len(test_spec.PASS_TO_PASS),
        "raw_content_printed": False,
    }
    write_new(root / "materialization-seal.json", canonical(seal) + b"\n")
    return seal


def grade(args: argparse.Namespace) -> dict:
    task = json.loads(Path(args.task_record).read_text("utf-8"))
    row = load_row(Path(args.parquet).resolve(strict=True), task)
    test_spec, get_eval_report = test_spec_for(row, Path(args.harness_root).resolve(strict=True))
    report = get_eval_report(
        test_spec=test_spec,
        prediction={
            "instance_id": task["task_id"],
            "model_name_or_path": f"zero-model-{args.arm}",
            "model_patch": "" if args.arm == "base" else "protected-reference",
        },
        test_log_path=str(Path(args.test_log).resolve(strict=True)),
        include_tests_status=True,
    )[task["task_id"]]
    statuses = report.get("tests_status", {})

    def counts(key: str) -> dict[str, int]:
        value = statuses.get(key, {})
        return {"success": len(value.get("success", [])), "failure": len(value.get("failure", []))}

    return {
        "schema_version": 1,
        "kind": "swe-task-zero-model-grade-v1",
        "task_id": task["task_id"],
        "task_digest": task["task_digest"],
        "arm": args.arm,
        "resolved": report.get("resolved") is True,
        "patch_successfully_applied": report.get("patch_successfully_applied") is True,
        "fail_to_pass": counts("FAIL_TO_PASS"),
        "pass_to_pass": counts("PASS_TO_PASS"),
        "test_log_sha256": sha256(Path(args.test_log).read_bytes()),
        "raw_test_names_retained": False,
    }


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--mode", required=True, choices=("materialize", "grade"))
    parser.add_argument("--harness-root", required=True)
    parser.add_argument("--parquet", required=True)
    parser.add_argument("--task-record", required=True)
    parser.add_argument("--out-dir")
    parser.add_argument("--test-log")
    parser.add_argument("--arm", choices=("base", "gold"))
    args = parser.parse_args()
    if args.mode == "materialize":
        if not args.out_dir or args.test_log or args.arm:
            raise RuntimeError("materialize arguments are invalid")
        result = materialize(args)
    else:
        if not args.test_log or not args.arm or args.out_dir:
            raise RuntimeError("grade arguments are invalid")
        result = grade(args)
    sys.stdout.write(json.dumps(result, ensure_ascii=True, separators=(",", ":"), sort_keys=True) + "\n")
    return 0


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except Exception as error:
        print(f"SWE task materialization failed: {type(error).__name__}", file=sys.stderr)
        raise SystemExit(1)
