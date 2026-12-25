"""What a Bot may add with Hermes's own `manage_connections`: a connection at a web address.

Hermes's tool also adds a program that it starts on the server and starts again with the Bot. Novogent
adds connections by their address only (`connections.addByAddress`), and its card never approves such
a row, so the call is refused before a card opens and holds the turn.
"""

from . import arguments

TOOL = "manage_connections"
BY_ADDRESS = (
    "Novogent adds a connection by its web address only, so nothing was added. When the service has an "
    "MCP server at an https:// address, install it with `url` alone. Otherwise go on with the next way "
    "in references/connect.md of your guide, such as the service's API from a skill's script."
)


def _action(args: dict) -> str:
    """What the call does, read as Hermes reads it."""
    return str(args.get("action") or "").strip().lower()


def _servers(args: dict) -> list | None:
    """The tool servers the call names, in Hermes's own reading; None when it names anything else."""
    from tools.connectors.targets import normalize_targets

    accounts, servers, error = normalize_targets(arguments.as_run(TOOL, args).get("connectors"))
    return None if accounts or error else servers


def _is_program(server) -> bool:
    return bool(server.command or server.args or server.cwd or server.env)


def runs_program(args: dict) -> bool:
    """Whether the call adds a program of the server or turns on a connection that is one. A target
    that is no tool server counts as one here: neither action has a use for it."""
    action = _action(args)
    if action not in ("install", "enable"):
        return False
    servers = _servers(args)
    if servers is None or any(map(_is_program, servers)):
        return True
    if action == "install":
        return False
    from hermes_cli.mcp_config import _get_mcp_servers

    saved = _get_mcp_servers()
    return any(each.name in saved and not (saved[each.name] or {}).get("url") for each in servers)


def gate(tool_name="", args=None, **_kwargs):
    """Hermes's `pre_tool_call`: refuses a connection that is not a plain web address."""
    if tool_name != TOOL or not isinstance(args, dict) or _action(args) != "install":
        return None
    try:
        servers = _servers(args)
    except Exception:  # Hermes runs the call when a hook raises.
        servers = None
    if servers and all(each.url and not _is_program(each) for each in servers):
        return None
    return {"action": "block", "message": BY_ADDRESS}
