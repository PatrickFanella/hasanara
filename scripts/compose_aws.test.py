"""Tests for the AWS split deployment (bin/compose-aws, deploy/aws).

Renders the real Compose model with inert values; starts nothing.
Run with: python3 -B scripts/compose_aws.test.py
"""

import importlib.util
import json
import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def load(path: Path):
    spec = importlib.util.spec_from_file_location(path.stem, path)
    module = importlib.util.module_from_spec(spec)
    sys.modules[spec.name] = module
    spec.loader.exec_module(module)
    return module


validate = load(ROOT / "scripts" / "validate.py")
preflight = validate.load_preflight()
prune = load(ROOT / "deploy" / "aws" / "prune_deleted_media.py").prune
ENV = {
    **validate.INERT_VALUES,
    "SOURCE_WALG_S3_PREFIX": "s3://inert/primary",
    "SOURCE_AWS_ENDPOINT": "http://192.0.2.200:9000",
    "SOURCE_AWS_REGION": "inert",
    "SOURCE_AWS_ACCESS_KEY_ID": "inert",
    "SOURCE_AWS_SECRET_ACCESS_KEY": "inert",
    "HASANARA_DIARIZATION_ENV_FILE": ".env.diarization",
    "TAILSCALE_IP": "100.64.0.1",
    "AWS_DB_IP": "100.64.0.2",
    "CLOUDFLARE_TUNNEL_TOKEN": "inert",
    "RYBBIT_ORIGIN": "http://100.64.0.3:3015",
    # A stale image in the env file must never win over the manifests.
    "HASANARA_API_IMAGE": "stale.invalid/api:old",
}


class ComposeAwsTest(unittest.TestCase):
    def setUp(self):
        scratch = tempfile.TemporaryDirectory()
        self.addCleanup(scratch.cleanup)
        self.root = Path(scratch.name)
        for name in ("bin", "branding", "deploy"):
            shutil.copytree(ROOT / name, self.root / name)
        for name in ("release-images.json", "web-image.json", "docker-compose.client.yml"):
            shutil.copy(ROOT / name, self.root / name)
        (self.root / "core").symlink_to(ROOT / "core")
        (self.root / ".env.diarization").write_text("HF_TOKEN=inert\n")
        self.write_env(ENV)

    def write_env(self, values):
        (self.root / ".env.prod").write_text("".join(f"{k}={v}\n" for k, v in values.items()))

    def run_wrapper(self, *arguments):
        return subprocess.run([self.root / "bin/compose-aws", *arguments], capture_output=True, text=True, check=False)

    def render(self):
        result = self.run_wrapper("config", "--format", "json")
        self.assertEqual(result.returncode, 0, result.stderr)
        return json.loads(result.stdout)["services"]

    def test_stack_keeps_the_release_contract_without_the_worker(self):
        services = self.render()
        manifest = json.loads((ROOT / "release-images.json").read_text())
        core = set(services) & set(preflight.SERVICE_ROLES)
        self.assertEqual(core, preflight.BASE_SERVICES - {"worker"})
        self.assertEqual(set(services) - core, {"web", "analytics", "caddy", "cloudflared"})
        preflight.validate_rendered_services({"services": services}, core, manifest)
        self.assertEqual(services["web"]["image"], json.loads((ROOT / "web-image.json").read_text())["image"])

    def test_only_postgres_is_published_and_only_on_tailscale(self):
        ports = {name: s["ports"] for name, s in self.render().items() if s.get("ports")}
        self.assertEqual(list(ports), ["db"])
        self.assertEqual([(p["host_ip"], p["published"]) for p in ports["db"]], [("100.64.0.1", "5432")])

    def test_restored_recovery_target_is_cleared(self):
        self.assertIn("recovery_target_time=", self.render()["db"]["command"])

    def test_refuses_to_share_the_primary_backup_path(self):
        self.write_env({**ENV, "WALG_S3_PREFIX": "s3://inert/primary/"})
        for command in ("seed", "follow", "up"):
            result = self.run_wrapper(command)
            self.assertEqual(result.returncode, 64)
            self.assertIn("must differ", result.stderr)

    def test_refuses_to_store_aws_backups_on_primary(self):
        for endpoint in ("http://minio:9000", ENV["SOURCE_AWS_ENDPOINT"]):
            self.write_env({**ENV, "AWS_ENDPOINT": endpoint})
            result = self.run_wrapper("up")
            self.assertEqual(result.returncode, 64)
            self.assertIn("off-site", result.stderr)

    def test_promote_needs_explicit_confirmation(self):
        self.assertEqual(self.run_wrapper("promote").returncode, 64)


class PruneDeletedMediaTest(unittest.TestCase):
    def test_removes_only_recorded_files_inside_the_media_directory(self):
        with tempfile.TemporaryDirectory() as scratch:
            media = Path(scratch, "data")
            (media / "a").mkdir(parents=True)
            deleted, kept, outside = media / "a/raw.m4a", media / "a/keep.wav", Path(scratch, "outside")
            for path in (deleted, kept, outside):
                path.write_text("x")
            (media / "link").symlink_to(outside)
            paths = [str(deleted), str(outside), str(media / "../outside"), str(media / "link"), str(media), str(media / "gone")]
            self.assertEqual(prune(paths, media), 1)
            self.assertFalse(deleted.exists())
            self.assertTrue(kept.exists() and outside.exists())


if __name__ == "__main__":
    unittest.main()
