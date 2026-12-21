"""The routes the Novogent server reads, mounted where Hermes mounts them."""

import importlib.util
import json
import unittest
from pathlib import Path

from fastapi import FastAPI
from fastapi.testclient import TestClient
from hermes_yaml import safe_load

PLUGIN_DIR = Path(__file__).resolve().parent.parent
PREFIX = "/api/plugins/novogent"


def load_routes():
    spec = importlib.util.spec_from_file_location(
        "novogent_plugin_api", PLUGIN_DIR / "dashboard" / "plugin_api.py"
    )
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


class ManifestTest(unittest.TestCase):
    def test_the_backend_manifest_names_the_plugin_and_mounts_its_routes_without_a_page(self):
        plugin = safe_load((PLUGIN_DIR / "plugin.yaml").read_text())
        manifest = json.loads((PLUGIN_DIR / "dashboard" / "manifest.json").read_text())
        # Hermes registers a dashboard name only when it is the plugin's own.
        self.assertEqual(manifest["name"], plugin["name"])
        self.assertEqual(manifest["api"], "plugin_api.py")
        self.assertTrue(manifest["tab"]["hidden"])
        self.assertNotIn("entry", manifest)
        self.assertEqual(plugin["license"], "PolyForm-Noncommercial-1.0.0")


class RoutesTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        app = FastAPI()
        app.include_router(load_routes().router, prefix=PREFIX)
        cls.client = TestClient(app)
        cls.version = str(safe_load((PLUGIN_DIR / "plugin.yaml").read_text())["version"])

    def test_health_names_the_plugin_and_its_version(self):
        answer = self.client.get(f"{PREFIX}/health")
        self.assertEqual(answer.status_code, 200)
        self.assertEqual(answer.json(), {"ok": True, "plugin": "novogent", "version": self.version})

    def test_capabilities_list_the_modules_the_plugin_serves(self):
        answer = self.client.get(f"{PREFIX}/capabilities")
        self.assertEqual(answer.status_code, 200)
        self.assertEqual(
            answer.json(), {"plugin": "novogent", "version": self.version, "modules": ["files", "authority", "budget"]}
        )

    def test_a_route_the_plugin_lacks_is_not_found(self):
        self.assertEqual(self.client.get(f"{PREFIX}/decisions").status_code, 404)


if __name__ == "__main__":
    unittest.main()
