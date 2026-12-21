#!/usr/bin/env python3
import importlib.util
from pathlib import Path
import tempfile
import unittest
from unittest import mock

spec = importlib.util.spec_from_file_location("alert", Path(__file__).with_name("enrichment-queue-alert.py"))
alert = importlib.util.module_from_spec(spec)
spec.loader.exec_module(alert)


class QueueAlertTest(unittest.TestCase):
    def titles(self, observations):
        sent = []
        with tempfile.TemporaryDirectory() as directory:
            for observed in observations:
                alert.run(Path(directory) / "state.json", observed, lambda title, body: sent.append(title))
        return sent

    def test_healthy_runs_and_one_blip_are_quiet(self):
        self.assertEqual(self.titles(["", "", "check_failed", "", ""]), [])

    def test_one_alert_per_pause_and_one_on_recovery(self):
        sent = self.titles(["", ""] + ["consecutive_failures"] * 4 + [""] * 3)
        self.assertEqual(sent, ["HasanAra enrichment stopped", "HasanAra enrichment is running again"])

    def test_pause_on_the_first_run_is_reported(self):
        self.assertEqual(self.titles(["provider_failure"] * 2), ["HasanAra enrichment stopped"])

    def test_failed_delivery_is_retried(self):
        def fail(*_):
            raise OSError("offline")

        with tempfile.TemporaryDirectory() as directory:
            state = Path(directory) / "state.json"
            alert.run(state, "x", fail)
            with self.assertRaises(OSError):
                alert.run(state, "x", fail)
            self.assertIsNotNone(alert.run(state, "x", lambda *_: None))

    def test_request_does_not_use_the_blocked_default_user_agent(self):
        env = {"NTFY_URL": "https://ntfy.test/", "NTFY_TOKEN": "t"}
        with mock.patch.dict(alert.os.environ, env), mock.patch.object(alert.urllib.request, "urlopen") as urlopen:
            alert.send("title", "body")
        request = urlopen.call_args.args[0]
        self.assertEqual(request.full_url, "https://ntfy.test/homelab")
        self.assertEqual(request.get_header("User-agent"), "hasanara-enrichment-alert")


if __name__ == "__main__":
    unittest.main()
