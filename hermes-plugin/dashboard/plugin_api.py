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

# The companion also needs the hooks that guard turns and tool calls.
MODULES: tuple[str, ...] = ("files", "authority", "budget")


def _load(name: str):
    # Hermes loads this file by its path, not as a package, so its neighbours load the same way.
    spec = importlib.util.spec_from_file_location(f"novogent_plugin_{name}", Path(__file__).with_name(f"{name}.py"))
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


router = APIRouter()
router.include_router(_load("files_routes").router)
router.include_router(_load("archive_routes").router)
router.include_router(_load("memory_model").router)
router.include_router(_load("app_model").router)
router.include_router(_load("sent_mail_routes").router)
router.include_router(_load("meeting_routes").router)
router.include_router(_load("audio_routes").router)
router.include_router(_load("skills_routes").router)
router.include_router(_load("board_routes").router)
router.include_router(_load("routine_routes").router)
router.include_router(_load("page_routes").router)
router.include_router(_load("usage_routes").router)
router.include_router(_load("work_place_routes").router)
router.include_router(_load("email_routes").router)
router.include_router(_load("mail_routes").router)
router.include_router(_load("helpers_routes").router)
router.include_router(_load("tool_check_routes").router)
router.include_router(_load("talk_routes").router)
router.include_router(_load("search_routes").router)
router.include_router(_load("channel_routes").router)
router.include_router(_load("never_routes").router)
router.include_router(_load("sign_in_routes").router)
router.include_router(_load("sign_in_ends_routes").router)


@router.get("/health")
async def health() -> dict:
    return {"ok": True, "plugin": PLUGIN, "version": VERSION}


@router.get("/capabilities")
async def capabilities() -> dict:
    return {"plugin": PLUGIN, "version": VERSION, "modules": list(MODULES)}
