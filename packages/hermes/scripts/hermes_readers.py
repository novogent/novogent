"""What the installed Hermes reads in a text, lets a sender run and asks at the step limit, for `readers.ts`.

Runs on Hermes's own interpreter: JSON comes in on stdin and goes out on stdout.
"""
import json
import sys

from agent.context_compressor import MAX_ITERATIONS_SUMMARY_REQUEST
from agent.context_references import parse_context_references
from gateway.config import Platform, PlatformConfig
from gateway.platforms.event import MessageEvent
from gateway.run_platform_reconcile import platform_build_print
from gateway.slash_access import policy_from_extra
from hermes_cli.input_sanitize import sanitize_user_prompt_text


def read(text: str) -> dict:
    clean = sanitize_user_prompt_text(text)
    return {
        "clean": clean,
        # Hermes reads a command before or after it cleans the text, depending on the door.
        "command": any(MessageEvent(text=each).is_command() for each in (text, clean)),
        "references": sorted({ref.kind for each in (text, clean) for ref in parse_context_references(each)}),
    }


def build(extra: dict):
    """What a running gateway compares to see whether a platform's saved settings changed."""
    return platform_build_print(Platform("telegram"), PlatformConfig(enabled=True, extra=extra), None)


asked = json.load(sys.stdin)
answer = {
    "stepLimit": MAX_ITERATIONS_SUMMARY_REQUEST,
    "picksUpLimits": build(asked["extra"]).differs(build({})),
    "texts": [read(text) for text in asked["texts"]],
    "runs": [
        {"scope": scope, "sender": sender, "command": command,
         "may": policy_from_extra(asked["extra"], scope).can_run(sender, command)}
        for scope in ("dm", "group") for sender in asked["senders"] for command in asked["commands"]
    ],
}
json.dump(answer, sys.stdout)
