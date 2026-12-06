import importlib.util
import json
import tempfile
import argparse
from pathlib import Path
import unittest
from unittest.mock import Mock, patch

spec = importlib.util.spec_from_file_location("alerts", Path(__file__).with_name("operational-alerts.py"))
alerts = importlib.util.module_from_spec(spec)
spec.loader.exec_module(alerts)


def response(body):
    result = Mock()
    result.status = 200
    result.read.return_value = body
    result.__enter__ = Mock(return_value=result)
    result.__exit__ = Mock(return_value=False)
    return result


class AlertsTest(unittest.TestCase):
    def test_health_does_not_hide_database_failure(self):
        opener = Mock()
        opener.open.side_effect = [response(b'{"status":"healthy"}'), OSError("database unavailable")]
        self.assertEqual(alerts.check("https://hasanara.tv", opener), ["/api/archive/summary"])

    def test_invalid_json_is_a_failure(self):
        opener = Mock()
        opener.open.side_effect = [response(b"<html>login</html>"), response(b"{}")]
        self.assertEqual(alerts.check("https://hasanara.tv", opener), ["/api/health"])

    def test_initial_health_incident_deduplication_and_recovery(self):
        self.assertIsNone(alerts.transition(None, []))
        self.assertEqual(alerts.transition(None, ["/api/health"]), "incident")
        self.assertIsNone(alerts.transition(["/api/health"], ["/api/health"]))
        self.assertEqual(alerts.transition(["/api/health"], []), "recovery")


    def test_provider_request_and_acceptance(self):
        opener = Mock()
        accepted = response(b'{"messageIds":["<accepted@brevo.test>"]}')
        accepted.status = 201
        opener.open.return_value = accepted
        with patch.dict(alerts.os.environ, {"BREVO_API_KEY": "test-secret"}):
            alerts.send_alert("incident", ["/api/health"], opener, "test-uuid")
        request = opener.open.call_args.args[0]
        self.assertEqual(request.full_url, "https://api.brevo.com/v3/smtp/email")
        self.assertEqual(request.get_header("Api-key"), "test-secret")
        payload = json.loads(request.data)
        self.assertEqual(payload["messageVersions"], [{"to": [{"email": "patrick@subcult.tv"}]}])
        self.assertEqual(payload["headers"], {"idempotencyKey": "test-uuid"})

    def test_retry_keeps_uuid_and_success_deduplicates(self):
        with tempfile.TemporaryDirectory() as directory:
            state = Path(directory) / "state.json"
            with patch.object(alerts, "send_alert", side_effect=[ValueError("timeout"), None, None]) as send:
                self.assertIsNone(alerts.notify(state, ["/api/health"], Mock()))
                send.assert_not_called()
                with self.assertRaises(ValueError):
                    alerts.notify(state, ["/api/health"], Mock())
                pending_id = json.loads(state.read_text())["pending"]["id"]
                alerts.notify(state, ["/api/health"], Mock())
                self.assertEqual(send.call_args.args[3], pending_id)
                self.assertIsNone(alerts.notify(state, ["/api/health"], Mock()))
                self.assertEqual(send.call_count, 2)
                self.assertIsNone(alerts.notify(state, [], Mock()))
                self.assertEqual(alerts.notify(state, [], Mock()), "recovery")
                self.assertEqual(send.call_count, 3)
            self.assertEqual(state.stat().st_mode & 0o777, 0o600)

    def test_single_failure_and_recovery_send_nothing(self):
        with tempfile.TemporaryDirectory() as directory:
            state = Path(directory) / "state.json"
            state.write_text(json.dumps({"failures": []}))
            with patch.object(alerts, "send_alert") as send:
                self.assertIsNone(alerts.notify(state, ["/api/archive/summary"], Mock()))
                self.assertIsNone(alerts.notify(state, [], Mock()))
                self.assertIsNone(alerts.notify(state, [], Mock()))
                send.assert_not_called()
            self.assertEqual(json.loads(state.read_text())["failures"], [])

    def test_confirmed_failure_stays_active_until_two_healthy_observations(self):
        with tempfile.TemporaryDirectory() as directory:
            state = Path(directory) / "state.json"
            state.write_text(json.dumps({"failures": []}))
            with patch.object(alerts, "send_alert") as send:
                self.assertIsNone(alerts.notify(state, ["/api/archive/summary"], Mock()))
                self.assertEqual(alerts.notify(state, ["/api/archive/summary"], Mock()), "incident")
                self.assertIsNone(alerts.notify(state, [], Mock()))
                self.assertIsNone(alerts.notify(state, ["/api/archive/summary"], Mock()))
                self.assertEqual(send.call_count, 1)
                self.assertIsNone(alerts.notify(state, [], Mock()))
                self.assertEqual(alerts.notify(state, [], Mock()), "recovery")
                self.assertEqual(send.call_count, 2)

    def test_legacy_list_state_requires_confirmation(self):
        with tempfile.TemporaryDirectory() as directory:
            state = Path(directory) / "state.json"
            state.write_text("[]")
            with patch.object(alerts, "send_alert") as send:
                self.assertIsNone(alerts.notify(state, ["/api/health"], Mock()))
                self.assertEqual(alerts.notify(state, ["/api/health"], Mock()), "incident")
                self.assertEqual(send.call_count, 1)

    def test_expired_uncertain_send_is_held(self):
        with tempfile.TemporaryDirectory() as directory:
            state = Path(directory) / "state.json"
            state.write_text(json.dumps({"failures": None, "pending": {"kind": "incident", "failures": ["/api/health"], "id": "same", "started": 0}}))
            with patch.object(alerts, "send_alert") as send:
                with self.assertRaisesRegex(ValueError, "operator review"):
                    alerts.notify(state, ["/api/health"], Mock())
                send.assert_not_called()

    def test_expired_send_is_dropped_after_confirmed_return_to_prior_state(self):
        with tempfile.TemporaryDirectory() as directory:
            state = Path(directory) / "state.json"
            state.write_text(json.dumps({"failures": [], "observed_failures": ["/api/health"], "observations": 2,
                                         "pending": {"kind": "incident", "failures": ["/api/health"], "id": "same", "started": 0}}))
            with patch.object(alerts, "send_alert") as send:
                with self.assertRaisesRegex(ValueError, "operator review"):
                    alerts.notify(state, [], Mock())
                self.assertEqual(alerts.notify(state, [], Mock()), "dropped")
                self.assertIsNone(alerts.notify(state, [], Mock()))
                send.assert_not_called()
            saved = json.loads(state.read_text())
            self.assertNotIn("pending", saved)
            self.assertEqual(saved["failures"], [])
            self.assertEqual(saved["dropped_notification"]["id"], "same")

    def test_unsent_notification_is_retried_with_same_key_after_window(self):
        # 2026-12-02: a DNS outage longer than 29 minutes during a recovery
        # held the monitor for review although Brevo never got a request.
        unsent = alerts.NotSent("email acceptance unavailable")
        with tempfile.TemporaryDirectory() as directory:
            state = Path(directory) / "state.json"
            state.write_text(json.dumps({"failures": ["/api/health"], "observed_failures": [], "observations": 1}))
            with patch.object(alerts, "send_alert", side_effect=[unsent, unsent, None]) as send, \
                    patch.object(alerts.time, "time", return_value=1000.0):
                with self.assertRaises(alerts.NotSent):
                    alerts.notify(state, [], Mock())
            pending = json.loads(state.read_text())["pending"]
            self.assertEqual((pending["kind"], pending["uncertain"]), ("recovery", False))
            with patch.object(alerts, "send_alert", side_effect=[unsent, None]) as send, \
                    patch.object(alerts.time, "time", return_value=1000.0 + 45 * 60):
                with self.assertRaises(alerts.NotSent):
                    alerts.notify(state, [], Mock())
                self.assertEqual(alerts.notify(state, [], Mock()), "recovery")
                self.assertEqual([call.args[3] for call in send.call_args_list], [pending["id"]] * 2)
            saved = json.loads(state.read_text())
            self.assertNotIn("pending", saved)
            self.assertEqual(saved["failures"], [])

    def test_possibly_accepted_notification_is_still_held_after_window(self):
        with tempfile.TemporaryDirectory() as directory:
            state = Path(directory) / "state.json"
            state.write_text(json.dumps({"failures": ["/api/health"], "observed_failures": [], "observations": 1}))
            with patch.object(alerts, "send_alert", side_effect=ValueError("email acceptance unavailable")), \
                    patch.object(alerts.time, "time", return_value=1000.0):
                with self.assertRaises(ValueError):
                    alerts.notify(state, [], Mock())
            self.assertTrue(json.loads(state.read_text())["pending"]["uncertain"])
            with patch.object(alerts, "send_alert") as send, \
                    patch.object(alerts.time, "time", return_value=1000.0 + 45 * 60):
                with self.assertRaisesRegex(ValueError, "operator review"):
                    alerts.notify(state, [], Mock())
                send.assert_not_called()

    def test_connection_failure_is_not_sent_but_error_status_is_uncertain(self):
        opener = Mock()
        with patch.dict(alerts.os.environ, {"BREVO_API_KEY": "secret"}):
            opener.open.side_effect = alerts.urllib.error.URLError(OSError(-3, "Temporary failure in name resolution"))
            with self.assertRaisesRegex(alerts.NotSent, "^email acceptance unavailable$"):
                alerts.send_alert("recovery", [], opener, "uuid")
            opener.open.side_effect = alerts.urllib.error.HTTPError("https://api.brevo.com/v3/smtp/email", 502, "private", {}, None)
            with self.assertRaises(ValueError) as raised:
                alerts.send_alert("recovery", [], opener, "uuid")
            self.assertNotIsInstance(raised.exception, alerts.NotSent)
            opener.open.side_effect = TimeoutError("read timed out")
            with self.assertRaises(ValueError) as raised:
                alerts.send_alert("recovery", [], opener, "uuid")
            self.assertNotIsInstance(raised.exception, alerts.NotSent)

    def test_error_detail_hides_paths_and_provider_content(self):
        self.assertEqual(alerts.describe(ValueError("unconfirmed notification requires operator review")),
                         "unconfirmed notification requires operator review")
        self.assertEqual(alerts.describe(PermissionError(13, "Permission denied", "/private/state.json")),
                         "PermissionError: Permission denied")
        try:
            json.loads("private body")
        except ValueError as error:
            self.assertEqual(alerts.describe(error), "state file is not valid JSON")

    def test_dry_run_never_sends_or_writes_state(self):
        with tempfile.TemporaryDirectory() as directory:
            state = Path(directory) / "state.json"
            with patch.object(alerts, "check", return_value=[]), patch.object(alerts, "send_alert") as send:
                self.assertEqual(alerts.run(argparse.Namespace(send=False, state=str(state))), 0)
                send.assert_not_called()
            self.assertFalse(state.exists())

    def test_provider_failure_hides_private_detail(self):
        opener = Mock()
        opener.open.side_effect = OSError("private provider body")
        with patch.dict(alerts.os.environ, {"BREVO_API_KEY": "secret"}):
            with self.assertRaisesRegex(ValueError, "^email acceptance unavailable$"):
                alerts.send_alert("incident", ["/api/health"], opener, "uuid")


if __name__ == "__main__":
    unittest.main()
