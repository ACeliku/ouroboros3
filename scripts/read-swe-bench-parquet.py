"""Emit solution-free metadata from one already verified SWE-bench Parquet file."""

from __future__ import annotations

import hashlib
import importlib.metadata
import json
import pathlib
import sys
from datetime import date, datetime

import pyarrow.parquet as parquet


EXPECTED_PYARROW = "22.0.0"
REQUIRED_COLUMNS = (
    "repo",
    "instance_id",
    "base_commit",
    "patch",
    "test_patch",
    "problem_statement",
    "hints_text",
    "created_at",
    "version",
    "FAIL_TO_PASS",
    "PASS_TO_PASS",
    "environment_setup_commit",
)
CONTENT_COLUMNS = ("problem_statement", "hints_text", "patch", "test_patch")
TEST_COLUMNS = ("FAIL_TO_PASS", "PASS_TO_PASS")


def sha256(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def text_bytes(value: object, field: str, row_number: int) -> bytes:
    if value is None:
        raise ValueError(f"row {row_number} field {field} is null")
    if not isinstance(value, str):
        raise TypeError(f"row {row_number} field {field} is not text")
    return value.encode("utf-8")


def identity(value: object, field: str, row_number: int, required: bool = False) -> str | None:
    if value is None:
        if required:
            raise ValueError(f"row {row_number} field {field} is null")
        return None
    if isinstance(value, (datetime, date)):
        value = value.isoformat()
    if not isinstance(value, str):
        value = str(value)
    if required and not value:
        raise ValueError(f"row {row_number} field {field} is empty")
    return value


def content_metadata(value: object, field: str, row_number: int) -> dict[str, object]:
    encoded = text_bytes(value, field, row_number)
    return {"bytes": len(encoded), "sha256": sha256(encoded)}


def test_metadata(value: object, field: str, row_number: int) -> dict[str, object]:
    encoded = text_bytes(value, field, row_number)
    try:
        parsed = json.loads(encoded)
    except json.JSONDecodeError as error:
        raise ValueError(f"row {row_number} field {field} is not JSON") from error
    if not isinstance(parsed, list) or any(not isinstance(item, str) for item in parsed):
        raise TypeError(f"row {row_number} field {field} is not a string array")
    canonical = json.dumps(parsed, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    return {"bytes": len(encoded), "count": len(parsed), "sha256": sha256(canonical)}


def main() -> int:
    if len(sys.argv) != 2:
        raise SystemExit("usage: read-swe-bench-parquet.py <verified-local-parquet>")
    if importlib.metadata.version("pyarrow") != EXPECTED_PYARROW:
        raise RuntimeError("PyArrow environment lock mismatch")

    source = pathlib.Path(sys.argv[1]).resolve(strict=True)
    parquet_file = parquet.ParquetFile(source)
    schema = parquet_file.schema_arrow
    names = schema.names
    missing = [name for name in REQUIRED_COLUMNS if name not in names]
    if missing:
        raise ValueError(f"required Parquet columns absent: {','.join(missing)}")

    table = parquet_file.read(columns=list(REQUIRED_COLUMNS), use_threads=False)
    rows = []
    for row_number, row in enumerate(table.to_pylist()):
        rows.append(
            {
                "identity": {
                    "base_commit": identity(row["base_commit"], "base_commit", row_number, True),
                    "created_at": identity(row["created_at"], "created_at", row_number),
                    "environment_setup_commit": identity(
                        row["environment_setup_commit"], "environment_setup_commit", row_number
                    ),
                    "instance_id": identity(row["instance_id"], "instance_id", row_number, True),
                    "repo": identity(row["repo"], "repo", row_number, True),
                    "version": identity(row["version"], "version", row_number),
                },
                "content": {
                    field: content_metadata(row[field], field, row_number) for field in CONTENT_COLUMNS
                },
                "tests": {field: test_metadata(row[field], field, row_number) for field in TEST_COLUMNS},
            }
        )

    result = {
        "schema_version": 1,
        "kind": "swe-bench-parquet-solution-free-metadata-v1",
        "parser": {
            "python": ".".join(str(part) for part in sys.version_info[:3]),
            "pyarrow": importlib.metadata.version("pyarrow"),
        },
        "parquet": {
            "column_count": len(names),
            "columns": [
                {"name": field.name, "nullable": field.nullable, "type": str(field.type)}
                for field in schema
            ],
            "row_count": parquet_file.metadata.num_rows,
            "row_group_count": parquet_file.metadata.num_row_groups,
        },
        "rows": rows,
    }
    sys.stdout.write(json.dumps(result, ensure_ascii=True, separators=(",", ":"), sort_keys=True))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
