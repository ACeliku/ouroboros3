#!/usr/bin/env python3
"""Materialize E1-057 candidate or protected verifier bytes without printing content."""

from __future__ import annotations

import argparse
import hashlib
import json
import os
from pathlib import Path
import sys

INSTANCE_ID = "django__django-14631"
BASE_COMMIT = "84400d2e9db7c51fee4e9bb04c028f665b8e7624"
PATCH_SHA256 = "69262a38ecda46e4919c388a92bb29beb563dab2625381708d355a98466834ec"
TEST_PATCH_SHA256 = "e772038448f76dd6e393700751d8b84d4e607e6fd6ed1efcf6e030f3b401e20b"
F2P_SHA256 = "9a606f7ed6973167fd5e56fbca2e490a1108f1c494ab5c2015456dadbe51f5af"
P2P_SHA256 = "7cad09f1bb6d29b5f5e90e6c05da3c08b20db2e902f60eb34a3b7b3ec833439a"
F2P_BYTES = 145
P2P_BYTES = 8716
PROBLEM_STATEMENT_SHA256 = "1d3f964a6347e618040724052803c6e2011af7a3288f08293494b40da803118d"
PROBLEM_STATEMENT_BYTES = 1405


def sha256(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def json_bytes(value: object) -> bytes:
    return (json.dumps(value, sort_keys=True, separators=(",", ":")) + "\n").encode("utf-8")


def write_new(path: Path, data: bytes) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    flags = os.O_WRONLY | os.O_CREAT | os.O_EXCL | getattr(os, "O_BINARY", 0)
    fd = os.open(path, flags, 0o600)
    try:
        view = memoryview(data)
        while view:
            written = os.write(fd, view)
            if written < 1:
                raise RuntimeError("exclusive artifact write made no progress")
            view = view[written:]
    finally:
        os.close(fd)


def selected_row(parquet: Path, columns: list[str]) -> dict:
    import pyarrow.parquet as pq

    if sha256(parquet.read_bytes()) != "a45b1fe4e2f0c8390b2b2938ac83e92ed5979000856808f3679c07812e9e6dcd":
        raise RuntimeError("pinned Parquet hash mismatch")
    table = pq.read_table(parquet, columns=columns)
    rows = [row for row in table.to_pylist() if row["instance_id"] == INSTANCE_ID]
    if len(rows) != 1:
        raise RuntimeError("selected instance count mismatch")
    row = rows[0]
    if row["repo"] != "django/django" or row["version"] != "4.0" or row["base_commit"] != BASE_COMMIT:
        raise RuntimeError("selected instance identity mismatch")
    return row


def checked_text(row: dict, field: str, expected_hash: str) -> bytes:
    value = row[field]
    if not isinstance(value, str):
        raise RuntimeError(f"{field} is not text")
    data = value.encode("utf-8")
    if sha256(data) != expected_hash:
        raise RuntimeError(f"{field} hash mismatch")
    return data


def parsed_tests(row: dict, field: str, expected_hash: str, expected_count: int,
                 expected_bytes: int) -> list[str]:
    value = row[field]
    if not isinstance(value, str):
        raise RuntimeError(f"{field} is not text")
    raw = value.encode("utf-8")
    if len(raw) != expected_bytes:
        raise RuntimeError(f"{field} byte length mismatch")
    values = json.loads(raw.decode("utf-8"))
    if not isinstance(values, list) or len(values) != expected_count or len(set(values)) != len(values):
        raise RuntimeError(f"{field} identity mismatch")
    if any(not isinstance(value, str) or not value for value in values):
        raise RuntimeError(f"{field} contains invalid identity")
    canonical = json.dumps(values, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    if sha256(canonical) != expected_hash:
        raise RuntimeError(f"{field} canonical hash mismatch")
    return values


def materialize_candidate(row: dict, out_dir: Path, arm: str) -> dict:
    if arm == "base":
        candidate = b""
        candidate_present = False
    else:
        candidate = checked_text(row, "patch", PATCH_SHA256)
        candidate_present = True
        write_new(out_dir / "candidate.patch", candidate)
    write_new(out_dir / "candidate-seal.json", json_bytes({
            "arm": arm, "candidate_sha256": sha256(candidate), "candidate_bytes": len(candidate),
            "candidate_file_present": candidate_present, "copy_patch": candidate_present,
            "apply_patch": candidate_present,
        } if candidate_present else {
            "arm": arm, "candidate_sha256": sha256(candidate), "candidate_bytes": 0,
            "candidate_file_present": False, "copy_patch": False, "apply_patch": False,
        }))
    return {
        "mode": "candidate", "instance_id": INSTANCE_ID, "arm": arm,
        "candidate_sha256": sha256(candidate), "candidate_bytes": len(candidate),
        "raw_content_printed": False,
    }


def materialize_task(row: dict, out_dir: Path) -> dict:
    statement = checked_text(row, "problem_statement", PROBLEM_STATEMENT_SHA256)
    if len(statement) != PROBLEM_STATEMENT_BYTES:
        raise RuntimeError("problem_statement byte length mismatch")
    write_new(out_dir / "problem-statement.md", statement)
    write_new(out_dir / "task-seal.json", json_bytes({
        "instance_id": INSTANCE_ID,
        "base_commit": BASE_COMMIT,
        "problem_statement_sha256": sha256(statement),
        "problem_statement_bytes": len(statement),
        "raw_content_printed": False,
    }))
    return {
        "mode": "task", "instance_id": INSTANCE_ID,
        "problem_statement_sha256": sha256(statement),
        "problem_statement_bytes": len(statement), "raw_content_printed": False,
    }


def materialize_self_test(out_dir: Path) -> dict:
    payload = b"alpha\nbeta\n\x00\xff"
    target = out_dir / "binary-witness.bin"
    write_new(target, payload)
    if target.read_bytes() != payload:
        raise RuntimeError("binary witness changed during write")
    try:
        write_new(target, payload)
    except FileExistsError:
        pass
    else:
        raise RuntimeError("exclusive write accepted an existing target")
    formatted = '[ "alpha", "beta" ]'
    canonical = b'["alpha","beta"]'
    values = parsed_tests(
        {"TEST": formatted}, "TEST", sha256(canonical), 2, len(formatted.encode("utf-8"))
    )
    if values != ["alpha", "beta"]:
        raise RuntimeError("canonical test-array self-test failed")
    write_new(out_dir / "self-test-seal.json", json_bytes({
        "payload_sha256": sha256(payload), "payload_bytes": len(payload),
        "lf_count": payload.count(b"\n"), "exclusive_rewrite_rejected": True,
        "canonical_test_hash_verified": True,
    }))
    return {
        "mode": "self_test", "payload_sha256": sha256(payload),
        "payload_bytes": len(payload), "raw_content_printed": False,
    }


def materialize_verifier(row: dict, out_dir: Path, completion_seal: Path) -> dict:
    seal = json.loads(completion_seal.read_text("utf-8"))
    if seal.get("all_candidates_completed") is not True or seal.get("instance_id") != INSTANCE_ID:
        raise RuntimeError("candidate completion seal invalid")
    test_patch = checked_text(row, "test_patch", TEST_PATCH_SHA256)
    f2p = parsed_tests(row, "FAIL_TO_PASS", F2P_SHA256, 2, F2P_BYTES)
    p2p = parsed_tests(row, "PASS_TO_PASS", P2P_SHA256, 117, P2P_BYTES)
    write_new(out_dir / "test.patch", test_patch)
    write_new(out_dir / "grading.json", json_bytes({"FAIL_TO_PASS": f2p, "PASS_TO_PASS": p2p}))
    write_new(out_dir / "verifier-seal.json", json_bytes({
        "instance_id": INSTANCE_ID, "test_patch_sha256": sha256(test_patch),
        "fail_to_pass_sha256": F2P_SHA256, "fail_to_pass_count": len(f2p),
        "pass_to_pass_sha256": P2P_SHA256, "pass_to_pass_count": len(p2p),
        "candidate_completion_seal_sha256": sha256(completion_seal.read_bytes()),
        "raw_content_printed": False,
    }))
    return {
        "mode": "verifier", "instance_id": INSTANCE_ID, "test_patch_sha256": sha256(test_patch),
        "fail_to_pass_count": len(f2p), "pass_to_pass_count": len(p2p), "raw_content_printed": False,
    }


def main() -> int:
    parser = argparse.ArgumentParser(add_help=False)
    parser.add_argument("--mode", required=True, choices=("task", "candidates", "verifier", "self_test"))
    parser.add_argument("--arm", choices=("base", "reference", "oracle_replay"))
    parser.add_argument("--parquet")
    parser.add_argument("--out-dir", required=True)
    parser.add_argument("--candidate-completion-seal")
    args = parser.parse_args()
    out_dir = Path(args.out_dir).resolve()
    if out_dir.exists():
        raise RuntimeError("output directory already exists")
    if args.mode == "self_test":
        if args.arm or args.parquet or args.candidate_completion_seal:
            raise RuntimeError("self-test mode forbids task inputs")
        result = materialize_self_test(out_dir)
    elif args.mode == "task":
        if not args.parquet:
            raise RuntimeError("task mode requires Parquet")
        if args.arm or args.candidate_completion_seal:
            raise RuntimeError("task mode forbids arm and completion seal")
        row = selected_row(Path(args.parquet).resolve(strict=True), [
            "instance_id", "repo", "version", "base_commit", "problem_statement",
        ])
        result = materialize_task(row, out_dir)
    elif args.mode == "candidates":
        if not args.parquet:
            raise RuntimeError("candidate mode requires Parquet")
        parquet = Path(args.parquet).resolve(strict=True)
        if not args.arm:
            raise RuntimeError("candidate mode requires one explicit arm")
        columns = ["instance_id", "repo", "version", "base_commit"]
        if args.arm != "base":
            columns.append("patch")
        row = selected_row(parquet, columns)
        result = materialize_candidate(row, out_dir, args.arm)
    else:
        if not args.parquet:
            raise RuntimeError("verifier mode requires Parquet")
        parquet = Path(args.parquet).resolve(strict=True)
        if args.arm:
            raise RuntimeError("verifier mode forbids an arm")
        if not args.candidate_completion_seal:
            raise RuntimeError("verifier mode requires candidate completion seal")
        row = selected_row(parquet, [
            "instance_id", "repo", "version", "base_commit", "test_patch",
            "FAIL_TO_PASS", "PASS_TO_PASS",
        ])
        result = materialize_verifier(row, out_dir, Path(args.candidate_completion_seal).resolve(strict=True))
    sys.stdout.buffer.write(json_bytes(result))
    return 0


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except Exception as error:
        print(f"E1-057 extraction failed: {type(error).__name__}", file=sys.stderr)
        raise SystemExit(1)
