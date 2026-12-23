"""Delete audio left on the production server for recordings that were removed from the archive.

After the split the API runs on AWS and cannot reach these files, so this job
runs beside the worker. Like the API's own cleanup, it removes only the paths
recorded on a deletion, and only inside the media directory.
"""

import os
import sys
import time
from pathlib import Path

ROOT = Path("/data")
INTERVAL_SECONDS = 3600


def prune(paths, root: Path = ROOT) -> int:
    root = root.resolve()
    removed = 0
    for raw in paths:
        path = Path(raw).resolve()
        if root not in path.parents:
            print("skipped a recorded path outside the media directory", file=sys.stderr, flush=True)
            continue
        if path.is_file():
            path.unlink()
            removed += 1
    return removed


def recorded_paths(url: str) -> list[str]:
    import psycopg

    with psycopg.connect(url, connect_timeout=15) as connection:
        rows = connection.execute("SELECT raw_path, wav_path FROM source_deletions").fetchall()
    return [path for row in rows for path in row if path]


def main() -> None:
    url = os.environ["DATABASE_URL"].replace("postgresql+psycopg://", "postgresql://", 1)
    while True:
        try:
            print(f"removed {prune(recorded_paths(url))} files of deleted recordings", flush=True)
        except Exception as error:  # AWS or Tailscale may be down; try again next hour.
            print(f"cleanup failed: {type(error).__name__}", file=sys.stderr, flush=True)
        time.sleep(INTERVAL_SECONDS)


if __name__ == "__main__":
    main()
