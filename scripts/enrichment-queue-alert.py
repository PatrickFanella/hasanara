#!/usr/bin/env python3
"""Tell ntfy when the free enrichment queue pauses, stops or recovers.

Runs on the application host. The database is only read. Without NTFY_URL and
NTFY_TOKEN it prints what it would send and leaves the saved state alone.
"""

import json
import os
from pathlib import Path
import subprocess
import sys
import urllib.request

QUEUE = os.environ.get("HASANARA_QUEUE_CONTAINER", "hasanara-archive-enrichment-queue-1")
DATABASE = os.environ.get("HASANARA_DB_CONTAINER", "hasanara-db")
TOPIC = os.environ.get("HASANARA_NTFY_TOPIC", "homelab")
SQL = "SELECT coalesce(max(paused_reason), '') FROM archive_enrichment_queue_state WHERE model='free-v1'"


def docker(*args):
    return subprocess.run(["docker", *args], check=True, capture_output=True, text=True, timeout=20).stdout.strip()


def problem():
    """Return why enrichment is stopped, or an empty string."""
    try:
        if docker("inspect", "-f", "{{.State.Status}}", QUEUE) != "running":
            return "worker_not_running"
        return docker(
            "exec", "-e", "PGOPTIONS=-c default_transaction_read_only=on", DATABASE,
            "sh", "-c", 'psql -XAt -v ON_ERROR_STOP=1 -U "${POSTGRES_USER:-postgres}" -d "${POSTGRES_DB:-postgres}" -c "$0"', SQL,
        )
    except (OSError, subprocess.SubprocessError):
        return "check_failed"


def message(previous, current):
    """Notify once per change, and stay quiet about a healthy first run."""
    if current == previous or (previous is None and not current):
        return None
    if current:
        return "HasanAra enrichment stopped", f"Reason: {current}. No recordings are being enriched until it is fixed."
    return "HasanAra enrichment is running again", f"It had stopped because of: {previous}."


def send(title, body):
    request = urllib.request.Request(
        os.environ["NTFY_URL"].rstrip("/") + "/" + TOPIC,
        data=body.encode(),
        headers={
            "Authorization": "Bearer " + os.environ["NTFY_TOKEN"],
            "Title": title,
            # The proxy in front of ntfy refuses Python's default User-Agent.
            "User-Agent": "hasanara-enrichment-alert",
        },
    )
    with urllib.request.urlopen(request, timeout=10) as response:
        response.read(1024)


def run(state, current, deliver):
    saved = json.loads(state.read_text()) if state.exists() else {}
    # One failed check can be a restart. Report a change seen twice in a row.
    if current != saved.get("seen"):
        state.write_text(json.dumps({**saved, "seen": current}))
        return None
    note = message(saved.get("reported"), current)
    if note:
        deliver(*note)
    state.write_text(json.dumps({"seen": current, "reported": current}))
    return note


def main():
    current = problem()
    print(json.dumps({"problem": current or None}))
    if not (os.environ.get("NTFY_URL") and os.environ.get("NTFY_TOKEN")):
        return 0
    run(Path(os.environ.get("STATE_DIRECTORY", ".")) / "state.json", current, send)
    return 0


if __name__ == "__main__":
    sys.exit(main())
