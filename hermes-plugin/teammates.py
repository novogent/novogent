"""The tool a Bot uses to ask a teammate from one of its topics.

Hermes gives ``message_agent`` only to a Bot's Bot Chat. In a topic, ``ask_teammate`` asks the
Novogent server, which hands the question to the teammate's Bot Chat through Hermes's own teammate
delivery and answers with the reply. Remove it when Hermes offers ``message_agent`` in every session.
"""

import json

# The server waits up to five minutes for the reply; the call allows a little more and stays under
# Hermes's 420-second tool deadline, which a plugin tool cannot extend.
TIMEOUT_S = 330

ASK_TEAMMATE = {
    "name": "ask_teammate",
    "description": (
        "Ask another Bot of your company a question from this chat and get its answer. It waits "
        "for the answer. Use it "
        "outside your Bot Chat; in your Bot Chat, use message_agent. The question shows in the "
        "teammate's Bot Chat as your message, and its reply comes back here as this tool's result. "
        "Ask one clear question with the context it needs; do not ask the same teammate again "
        "while it is still working on your question."
    ),
    "parameters": {
        "type": "object",
        "properties": {
            "teammate": {
                "type": "string",
                "description": "The teammate's name or @handle.",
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
