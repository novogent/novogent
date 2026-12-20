"""A skill and the files beside its SKILL.md, written by Hermes's own skill writer.

Hermes's `/api/skills` routes write only a skill's SKILL.md. Its `skill_manage` also writes the files
under `references/`, `templates/`, `scripts/` and `assets/`, scans each one, records each change in
its ledger and applies a list of changes as one, putting every file back when one fails. This route
runs that writer for the server. Like Hermes's own routes it skips the approval gate a Bot's write
waits at, because a write through the server is a person's, or a Bot's acting with a person's rights.
"""

import json
from typing import Optional

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

router = APIRouter()


class SkillFile(BaseModel):
    path: str = Field(min_length=1, max_length=512)
    content: str


class SkillWrite(BaseModel):
    # The Bot whose skill it is, in the body as Hermes's own skill routes take it: a `?profile=` would
    # send the request to that profile's own plugin host instead of scoping it here.
    profile: Optional[str] = None
    name: str = Field(min_length=1, max_length=64)
    # The whole SKILL.md: a new skill's with `create`, otherwise its new text. None leaves it.
    content: Optional[str] = None
    create: bool = False
    write: list[SkillFile] = Field(default_factory=list)
    remove: list[str] = Field(default_factory=list)


def changes(skill: SkillWrite) -> list[dict]:
    """The skill's changes in the shape Hermes's `skill_manage` applies at once."""
    if skill.create and skill.content is None:
        raise HTTPException(status_code=400, detail="A new skill needs its SKILL.md")
    ops: list[dict] = []
    if skill.content is not None:
        # A patch with `content` alone is Hermes's full rewrite of SKILL.md.
        ops.append({"action": "create" if skill.create else "patch", "name": skill.name, "content": skill.content})
    ops += [
        {"action": "write_file", "name": skill.name, "file_path": file.path, "file_content": file.content}
        for file in skill.write
    ]
    ops += [{"action": "remove_file", "name": skill.name, "file_path": path} for path in skill.remove]
    if not ops:
        raise HTTPException(status_code=400, detail="Nothing to write")
    return ops


@router.post("/skills/write")
async def write_skill(skill: SkillWrite) -> dict:
    from hermes_cli.web_routers._common import client_error, scoped_to_thread
    from tools.skill_manager_tool import apply_skill_pending

    ops = changes(skill)
    answer = await scoped_to_thread(skill.profile, lambda: apply_skill_pending({"action": "batch", "operations": ops}))
    result = json.loads(answer)
    if not result.get("success"):
        raise HTTPException(status_code=400, detail=client_error(result.get("error") or "Hermes refused the skill"))
    return {"success": True}
