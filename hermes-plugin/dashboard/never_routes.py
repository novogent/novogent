"""Whether one of the company's "never" rules would refuse a call, for the page that shows them.

The page's example is answered by the function that stands before every call (never.py) and from the
file it reads, so the two cannot disagree.
"""

import importlib
import sys
import types
from pathlib import Path

from fastapi import APIRouter
from pydantic import BaseModel, Field

router = APIRouter()

PACKAGE = "novogent_plugin_never"


def _never():
    # Hermes loads this file by its path, so the plugin's modules get a package to import each other in.
    if PACKAGE not in sys.modules:
        package = types.ModuleType(PACKAGE)
        package.__path__ = [str(Path(__file__).resolve().parent.parent)]
        sys.modules[PACKAGE] = package
    return importlib.import_module(f"{PACKAGE}.never")


class Example(BaseModel):
    bot: str = Field(max_length=64)
    tool: str = Field(max_length=300)
    args: dict[str, str]


@router.post("/never/try")
def try_example(example: Example) -> dict:
    from hermes_constants import get_default_hermes_root

    rule = _never().refusal(get_default_hermes_root(), example.bot, example.tool, example.args)
    return {"refused": rule is not None, "rule": rule.get("id") if rule else None}
