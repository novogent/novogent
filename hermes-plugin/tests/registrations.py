"""Loads the plugin as Hermes does and keeps what its `register` hands Hermes's plugin context."""

import importlib
import sys
import types
from pathlib import Path

PLUGIN_DIR = Path(__file__).resolve().parent.parent


class Recorder:
    """Stands in for Hermes's plugin context and keeps the tools and skills the plugin registers."""

    def __init__(self):
        self.tools: dict[str, dict] = {}
        self.skills: dict[str, tuple[Path, str, dict]] = {}

    def register_tool(self, name, toolset, schema, handler, **_kwargs):
        self.tools[name] = schema

    def register_skill(self, name, path, description="", frontmatter=None):
        self.skills[name] = (Path(path), description, dict(frontmatter or {}))

    def __getattr__(self, _name):
        return lambda *_args, **_kwargs: None


def registrations() -> Recorder:
    package = types.ModuleType("novogent_plugin")
    package.__path__ = [str(PLUGIN_DIR)]
    package.__file__ = str(PLUGIN_DIR / "__init__.py")
    sys.modules.setdefault("novogent_plugin", package)
    plugin = importlib.import_module("novogent_plugin.__init__")
    recorder = Recorder()
    plugin.register(recorder)
    return recorder
