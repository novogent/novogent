"""Ask a teammate in a topic or across Hermes installations.

The server resolves the company Bot ID, sends one Hermes relay delivery and follows
its receipt. Same-home questions in Bot Chat use Hermes's native message_agent.
"""

import json

# The server waits up to five minutes for the reply; the call allows a little more and stays under
# Hermes's 420-second tool deadline, which a plugin tool cannot extend.
TIMEOUT_S = 330

ASK_TEAMMATE = {
    "name": "ask_teammate",
    "description": (
        "Ask a Bot on another machine a question, or ask from a topic or a private chat. For a "
        "teammate on this machine in your Bot Chat use message_agent. The question shows in the "
        "teammate's chat with the person you act for, and its reply comes back here as this tool's result. "
        "When it needs longer than five minutes, the result says so, and whether its answer starts a "
        "turn of yours in this chat by itself. "
        "Ask one clear question with the context it needs; do not ask the same teammate again "
        "while it is still working on your question."
    ),
    "parameters": {
        "type": "object",
        "properties": {
            "teammate": {
                "type": "string",
                "description": "The company Bot ID from bots.list. A unique name or @handle also works.",
                "maxLength": 80,
            },
            "message": {
                "type": "string",
                "description": "What you ask, with the context the teammate needs.",
                "maxLength": 8000,
            },
        },
        "required": ["teammate", "message"],
        "additionalProperties": False,
    },
}


def ask(root, profile, args, session, call):
    """Asks the server on ``profile``'s behalf from ``session``; the answer is the server's."""
    return call(root, "ask_teammate", profile, args, session=session, timeout=TIMEOUT_S)


def ask_teammate(args: dict, session_id: str | None = None, **_kwargs) -> str:
    from . import company

    return json.dumps(ask(company._root(), company._profile(), args, session_id, company.call_server))
