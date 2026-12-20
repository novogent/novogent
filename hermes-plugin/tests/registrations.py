"""Loads the plugin as Hermes does and keeps what its `register` hands Hermes's plugin context."""

import importlib
import sys
import types
from pathlib import Path

PLUGIN_DIR = Path(__file__).resolve().parent.parent


class Recorder:
    """Stands in for Hermes's plugin context and keeps what the plugin registers."""

    def __init__(self):
        self.tools: dict[str, dict] = {}
        self.skills: dict[str, tuple[Path, str, dict]] = {}
        # Each system prompt section's provider and the most characters Hermes takes from it.
        self.sections: dict[str, tuple] = {}
        self.hooks: dict[str, list] = {}
        self.middleware: dict[str, list] = {}

    def register_tool(self, name, toolset, schema, handler, **_kwargs):
        self.tools[name] = schema

    def register_skill(self, name, path, description="", frontmatter=None):
        self.skills[name] = (Path(path), description, dict(frontmatter or {}))

    def register_system_prompt_section(self, section_id, provider, *, max_chars):
        self.sections[section_id] = (provider, max_chars)

    def register_hook(self, name, callback):
        self.hooks.setdefault(name, []).append(callback)

    def register_middleware(self, kind, callback):
        self.middleware.setdefault(kind, []).append(callback)

    def __getattr__(self, _name):
        return lambda *_args, **_kwargs: None


def module(name: str):
    """One of the plugin's modules, loaded inside a package as Hermes loads it."""
    package = types.ModuleType("novogent_plugin")
    package.__path__ = [str(PLUGIN_DIR)]
    package.__file__ = str(PLUGIN_DIR / "__init__.py")
    sys.modules.setdefault("novogent_plugin", package)
    return importlib.import_module(f"novogent_plugin.{name}")


def registrations() -> Recorder:
    plugin = module("__init__")
    recorder = Recorder()
    plugin.register(recorder)
    return recorder
