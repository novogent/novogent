"""Ends what Hermes's board tells the chats that follow a card.

A chat that opens a card with Hermes's own tools, or with `assign_work`, is told when the card ends.
Hermes keeps that when the card goes to another Bot, so the result would reach a conversation the new
work is none of. Its board routes read such follows and have none that ends them; this one uses
Hermes's own functions for it.
"""

import asyncio
import re

from fastapi import APIRouter, HTTPException

router = APIRouter()

CARD_ID = re.compile(r"[\w-]{1,128}")


def _unfollow(card_id: str) -> int:
    from hermes_cli.kanban_db_connect import connect_closing
    from hermes_cli.kanban_db_notify import list_notify_subs, remove_notify_sub

    with connect_closing() as conn:
        return sum(
            remove_notify_sub(
                conn, task_id=card_id, platform=sub["platform"], chat_id=sub["chat_id"],
                thread_id=sub["thread_id"],
            )
            for sub in list_notify_subs(conn, card_id)
        )


@router.post("/cards/{card_id}/unfollow")
async def unfollow(card_id: str) -> dict:
    if not CARD_ID.fullmatch(card_id):
        raise HTTPException(status_code=400, detail="Not a card id")
    return {"ended": await asyncio.to_thread(_unfollow, card_id)}
