"""A tool call's arguments as the tool will get them.

Hermes hands `pre_tool_call` what the model wrote and repairs it only afterwards: a list written as
JSON text, an object written so inside a list, one value where a list belongs. A gate that judges by
such an argument reads it through here, or it judges another call than the one that runs.
"""


def as_run(tool_name: str, args) -> dict:
    """The arguments after Hermes's own repair; `args` itself stays as it is."""
    from tools.arg_coercion import coerce_tool_args

    return coerce_tool_args(tool_name, dict(args)) if isinstance(args, dict) else {}
