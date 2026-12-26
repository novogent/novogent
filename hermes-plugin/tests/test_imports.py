"""The plugin runs in Hermes's Python, which holds Hermes and the packages Hermes declares only."""

import ast
import sys
import unittest
from pathlib import Path

PLUGIN_DIR = Path(__file__).resolve().parent.parent

# Hermes's own top-level modules and the declared dependencies the plugin uses. A package Hermes
# does not declare is missing from its official image (PyYAML: Hermes reads YAML with hermes_yaml).
HERMES_PROVIDES = {
    "agent",
    "approval",
    "bots",
    "browser",
    "cron",
    "fastapi",
    "gateway",
    "hermes_cli",
    "hermes_constants",
    "hermes_time",
    "hermes_yaml",
    "persistence",
    "persistence_assembly",
    "plugins",
    "providers",
    "psutil",
    "pydantic",
    "speech",
    "terminal_backends",
    "tools",
    "tui_gateway",
    "websockets",
}


def imported(path: Path) -> list[str]:
    names: list[str] = []
    for node in ast.walk(ast.parse(path.read_text(encoding="utf-8"))):
        if isinstance(node, ast.Import):
            names.extend(alias.name for alias in node.names)
        elif isinstance(node, ast.ImportFrom) and node.level == 0 and node.module:
            names.append(node.module)
    return names


class PluginImports(unittest.TestCase):
    def test_only_the_standard_library_and_what_hermes_provides(self):
        foreign = sorted(
            f"{path.relative_to(PLUGIN_DIR)}: {name}"
            for path in PLUGIN_DIR.rglob("*.py")
            if "tests" not in path.relative_to(PLUGIN_DIR).parts
            for name in imported(path)
            if name.split(".")[0] not in sys.stdlib_module_names
            and name.split(".")[0] not in HERMES_PROVIDES
        )
        self.assertEqual(foreign, [])


if __name__ == "__main__":
    unittest.main()
