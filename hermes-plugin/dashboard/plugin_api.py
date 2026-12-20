"""Routes the Novogent server calls on the Hermes API host it runs on 127.0.0.1.

Hermes mounts them under /api/plugins/novogent/ behind the host's session token, so only the
server that started the host reaches them.
"""

import importlib.util
from pathlib import Path

from fastapi import APIRouter
# Hermes's own YAML reader: PyYAML is not among Hermes's dependencies, and its image lacks it.
from hermes_yaml import safe_load

PLUGIN = "novogent"
VERSION = str(safe_load((Path(__file__).resolve().parent.parent / "plugin.yaml").read_text())["version"])

# The Novogent modules this plugin serves routes for, by the ids the server knows.
MODULES: tuple[str, ...] = ("files",)


def _load(name: str):
    # Hermes loads this file by its path, not as a package, so its neighbours load the same way.
    spec = importlib.util.spec_from_file_location(f"novogent_plugin_{name}", Path(__file__).with_name(f"{name}.py"))
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


router = APIRouter()
router.include_router(_load("files_routes").router)
router.include_router(_load("memory_model").router)
router.include_router(_load("audio_routes").router)
router.include_router(_load("skills_routes").router)


@router.get("/health")
async def health() -> dict:
    return {"ok": True, "plugin": PLUGIN, "version": VERSION}


@router.get("/capabilities")
async def capabilities() -> dict:
    return {"plugin": PLUGIN, "version": VERSION, "modules": list(MODULES)}
