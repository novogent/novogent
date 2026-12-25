"""The model the company's memory service works with, on a provider Hermes holds (ADR-026).

Honcho extracts facts, summarizes, answers and consolidates with a chat model and indexes facts
with an embedding model. The Novogent server answers Honcho's OpenAI-shaped calls and forwards each
here with the provider and model the company chose, so Hermes resolves the credential (renewing a
plan's sign-in itself) and adapts the call for a provider that speaks only the Responses API, such
as a ChatGPT plan. No key leaves Hermes; each answer carries its usage and Hermes's cost estimate.
"""

import importlib.util
import json
import logging
import re
import time
import uuid
from pathlib import Path
from types import SimpleNamespace
from typing import Any, Optional
from urllib.parse import urlsplit

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/memory-model")

# What a chat call may carry through to the provider; the rest of Honcho's body is dropped.
CHAT_FIELDS = (
    "messages",
    "tools",
    "tool_choice",
    "parallel_tool_calls",
    "temperature",
    "top_p",
    "max_tokens",
    "max_completion_tokens",
    "stop",
    "seed",
    "response_format",
    "reasoning_effort",
)
# Honcho's longest call (a dream) runs a few minutes; a stuck provider must not hold a worker.
CALL_TIMEOUT_S = 600.0


class ChatCall(BaseModel):
    provider: str = Field(min_length=1, max_length=100)
    model: str = Field(min_length=1, max_length=200)
    request: dict[str, Any]


class EmbeddingCall(BaseModel):
    provider: str = Field(min_length=1, max_length=100)
    model: str = Field(min_length=1, max_length=200)
    input: Any
    dimensions: Optional[int] = Field(default=None, ge=1, le=8192)
    encoding_format: Optional[str] = Field(default=None, pattern="^(float|base64)$")


def _load_plans():
    # Hermes loads this file by its path, so the plugin's module loads the same way.
    path = Path(__file__).resolve().parent.parent / "plans_only.py"
    spec = importlib.util.spec_from_file_location("novogent_plugin_plans_only", path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


plans_only = _load_plans()


def _client(provider: str, model: Optional[str]):
    from agent.auxiliary_client import resolve_provider_client

    client, resolved = resolve_provider_client(provider, model)
    if client is None:
        raise HTTPException(409, f"Hermes has no sign-in for {provider}.")
    if plans_only.refused(provider, str(getattr(client, "base_url", "") or "")):
        raise HTTPException(409, plans_only.REFUSAL.format(service=provider))
    return client, resolved or model or ""


def _plain(value: Any) -> Any:
    """A response as JSON: the SDK's models dump themselves, Hermes's adapters answer namespaces."""
    if hasattr(value, "model_dump"):
        return value.model_dump(exclude_none=True)
    if isinstance(value, SimpleNamespace):
        return {key: _plain(item) for key, item in vars(value).items() if item is not None}
    if isinstance(value, dict):
        return {key: _plain(item) for key, item in value.items() if item is not None}
    if isinstance(value, (list, tuple)):
        return [_plain(item) for item in value]
    return value


def _accounting(raw_usage: Any, model: str, provider: str, base_url: Optional[str]) -> dict:
    """The call's tokens and Hermes's own estimate of its cost, the way it prices its turns."""
    from agent.usage_pricing import estimate_usage_cost, normalize_usage

    usage = normalize_usage(raw_usage, provider=provider)
    cost = None
    try:
        amount = estimate_usage_cost(model, usage, provider=provider, base_url=base_url).amount_usd
        cost = float(amount) if amount is not None else None
    except Exception:  # pricing is a nicety: an unknown model costs the record its estimate only
        logger.debug("model call: no price for %s", model, exc_info=True)
    return {
        "input_tokens": usage.input_tokens,
        "output_tokens": usage.output_tokens,
        "cache_read_tokens": usage.cache_read_tokens,
        "reasoning_tokens": usage.reasoning_tokens,
        "cost_usd": cost,
    }


def _schema_instruction(response_format: Any, tools_present: bool) -> Optional[str]:
    """The answer's JSON schema as an instruction, for providers that drop `response_format`.

    A plan's Responses-only route takes no output format, so the schema travels in the prompt too;
    a provider that does enforce `response_format` reads the same schema twice.
    """
    if not isinstance(response_format, dict):
        return None
    kind = response_format.get("type")
    schema = (response_format.get("json_schema") or {}).get("schema") if kind == "json_schema" else None
    if kind not in ("json_schema", "json_object"):
        return None
    lead = "If you are not calling a tool, answer with" if tools_present else "Answer with"
    text = f"{lead} one JSON object only, with no text, markdown or code fences around it."
    return f"{text}\n\nJSON schema:\n{json.dumps(schema)}" if schema else text


def _instructed(messages: list, instruction: str) -> list:
    """The messages with the instruction in their system message; some providers take only one."""
    first = messages[0] if isinstance(messages[0], dict) else {}
    if first.get("role") == "system" and isinstance(first.get("content"), str):
        return [{**first, "content": f"{first['content']}\n\n{instruction}"}, *messages[1:]]
    return [{"role": "system", "content": instruction}, *messages]


FENCE = re.compile(r"^\s*```(?:json)?\s*(.*?)\s*```\s*$", re.DOTALL)

FORMAT_WORDS = ("response_format", "json_schema", "structured output")
LIMIT_WORDS = ("quota", "balance", "credit", "billing", "usage limit", "rate limit", "subscription")


def _refused_part(error: Exception) -> str:
    """What a provider's refusal is about, read from its message, which is never logged itself."""
    text = str(error).lower()
    if any(word in text for word in FORMAT_WORDS):
        return "output format"
    if any(word in text for word in LIMIT_WORDS):
        return "usage limit"
    return "request"


def _short(value: Any) -> Optional[str]:
    return value[:80] if isinstance(value, str) else None


def _failed(provider: str, error: Exception, sent: dict) -> HTTPException:
    status = getattr(error, "status_code", None)
    named = sorted(key for key in sent if re.search(rf"\b{re.escape(key)}\b", str(error)))
    # The provider's message may quote the request, so only its identifiers, what it refused and the
    # names of the call's own fields it mentions are logged.
    logger.warning("model call: %s refused a call: %s (status %s, refused %s, code %s, param %s, names %s)",
                   provider, type(error).__name__, status, _refused_part(error),
                   _short(getattr(error, "code", None)), _short(getattr(error, "param", None)),
                   ",".join(named) or "none")
    # The provider's own status tells Honcho whether to retry.
    return HTTPException(status if isinstance(status, int) and 400 <= status < 600 else 502,
                         f"{provider} did not answer the call ({type(error).__name__}).")


def _capped(kwargs: dict, model: str) -> dict:
    """The call with its output cap under the field Hermes sends to this model. Honcho names its
    model gpt-5.x and so asks with `max_completion_tokens`, which other services refuse."""
    from agent.auxiliary_client import auxiliary_max_tokens_param

    cap = kwargs.get("max_completion_tokens") or kwargs.get("max_tokens")
    rest = {k: v for k, v in kwargs.items() if k not in ("max_tokens", "max_completion_tokens")}
    return {**rest, **auxiliary_max_tokens_param(cap, model=model)} if isinstance(cap, int) else rest


def _format_kept(kwargs: dict, provider: str, model: str, base_url: Optional[str]) -> dict:
    """The call without an output format Hermes knows this provider and model refuse (a provider
    profile's own list, or a refusal Hermes or this route met before)."""
    from agent.auxiliary_structured_output import without_unsupported_response_format

    if "response_format" not in kwargs:
        return kwargs
    kept = without_unsupported_response_format(
        {"response_format": kwargs["response_format"]}, provider, base_url, model, task="memory")
    return kwargs if "response_format" in kept else {k: v for k, v in kwargs.items() if k != "response_format"}


def _create(client: Any, provider: str, model: str, kwargs: dict, base_url: Optional[str],
            timeout: float) -> Any:
    """One chat call. A provider that refuses the output format (DeepSeek takes no `json_schema`)
    answers it again without one, the schema still in the prompt, as Hermes's own calls do; Hermes
    remembers the refusal, so the next call goes without it from the start."""
    from agent.auxiliary_structured_output import remember_structured_output_rejection

    try:
        return client.chat.completions.create(model=model, timeout=timeout, **kwargs)
    except Exception as error:
        status = getattr(error, "status_code", None)
        if ("response_format" not in kwargs or status not in (400, 422)
                or _refused_part(error) != "output format"):
            raise
        logger.info("model call: %s refused the output format of %s; asking again without it",
                    provider, model)
        rejected = {**kwargs, "model": model}
        kwargs = {k: v for k, v in kwargs.items() if k != "response_format"}
        answer = client.chat.completions.create(model=model, timeout=timeout, **kwargs)
        remember_structured_output_rejection(provider, base_url, rejected, error)
        return answer


@router.post("/chat")
def chat(call: ChatCall) -> dict:
    return complete(call.provider, call.model, call.request)


def _terms_body(provider: str, model: str, base_url: Optional[str], data_use: frozenset) -> dict:
    """What the service is told about data whose source sets terms, as Hermes's own profile of the
    service writes it. Hermes's calls honour the terms too, but may go on to another service."""
    from providers import get_provider_profile, list_providers

    profile = get_provider_profile(provider)
    if profile is None:
        # `auto` names no service, so the address Hermes chose says which one it is.
        host = urlsplit(base_url or "").hostname
        profile = next((each for each in list_providers()
                        if host and urlsplit(each.base_url or "").hostname == host), None)
    if profile is None:
        return {}
    return dict(profile.build_extra_body(
        model=model, base_url=base_url, reasoning_config=None, data_use=data_use) or {})


def complete(provider: str, model: Optional[str], request: dict[str, Any],
             timeout: float = CALL_TIMEOUT_S, data_use: frozenset = frozenset()) -> dict:
    """One OpenAI-shaped chat request on a service Hermes holds, with what it used. An app's page
    (`app_model`) and learning from sent mail (`sent_mail_routes`) ask through it too. `data_use`:
    the terms the source of the request's content sets for giving it to a model."""
    client, model = _client(provider, model)
    kwargs = {key: request[key] for key in CHAT_FIELDS if key in request}
    if not isinstance(kwargs.get("messages"), list) or not kwargs["messages"]:
        raise HTTPException(422, "A chat call needs its messages.")
    effort = kwargs.pop("reasoning_effort", None)
    if isinstance(effort, str):
        kwargs["extra_body"] = {"reasoning": {"effort": effort}}
    instruction = _schema_instruction(kwargs.get("response_format"), bool(kwargs.get("tools")))
    if instruction:
        kwargs["messages"] = _instructed(kwargs["messages"], instruction)
    base_url = str(getattr(client, "base_url", "") or "") or None
    if data_use:
        kwargs["extra_body"] = {**_terms_body(provider, model, base_url, data_use), **kwargs.get("extra_body", {})}
    kwargs = _format_kept(_capped(kwargs, model), provider, model, base_url)
    try:
        answer = _create(client, provider, model, kwargs, base_url, timeout)
    except HTTPException:
        raise
    except Exception as error:
        raise _failed(provider, error, kwargs) from error
    body = _plain(answer)
    served = str(body.get("model") or model)
    usage = _accounting(getattr(answer, "usage", None), served, provider, base_url)
    body.setdefault("id", f"chatcmpl-{uuid.uuid4().hex}")
    body.setdefault("object", "chat.completion")
    body.setdefault("created", int(time.time()))
    body["model"] = served
    for position, choice in enumerate(body.get("choices") or []):
        choice.setdefault("index", position)
        message = choice.setdefault("message", {})
        message.setdefault("role", "assistant")
        fenced = FENCE.match(message.get("content") or "") if instruction else None
        if fenced:
            message["content"] = fenced.group(1)
        choice.setdefault("finish_reason", "tool_calls" if message.get("tool_calls") else "stop")
        for index, tool_call in enumerate(message.get("tool_calls") or []):
            tool_call.setdefault("type", "function")
            tool_call.setdefault("id", f"call_{index}_{uuid.uuid4().hex[:12]}")
    body["usage"] = {
        "prompt_tokens": usage["input_tokens"],
        "completion_tokens": usage["output_tokens"],
        "total_tokens": usage["input_tokens"] + usage["output_tokens"],
    }
    return {"completion": body, "usage": usage}


@router.post("/embeddings")
def embeddings(call: EmbeddingCall) -> dict:
    client, model = _client(call.provider, call.model)
    create = getattr(getattr(client, "embeddings", None), "create", None)
    if create is None:
        raise HTTPException(409, f"{call.provider} does not make embeddings through Hermes.")
    kwargs: dict[str, Any] = {"model": model, "input": call.input, "timeout": CALL_TIMEOUT_S}
    if call.dimensions is not None:
        kwargs["dimensions"] = call.dimensions
    if call.encoding_format is not None:
        kwargs["encoding_format"] = call.encoding_format
    try:
        answer = create(**kwargs)
    except Exception as error:
        raise _failed(call.provider, error, kwargs) from error
    body = _plain(answer)
    usage = _accounting(getattr(answer, "usage", None), str(body.get("model") or model), call.provider,
                        str(getattr(client, "base_url", "") or "") or None)
    return {"embeddings": body, "usage": usage}


# The embedding models a service offers change rarely; an hour keeps Settings, Memory quick.
CATALOG_TTL_S = 3600.0
_catalogs: dict[str, tuple[float, dict[str, Any]]] = {}
PROVIDER_ID = re.compile(r"[a-z0-9][a-z0-9._:-]{0,99}")
EMBEDDING_ID = re.compile(r"embed", re.IGNORECASE)


def _number(value: Any) -> Optional[float]:
    try:
        number = float(value)
    except (TypeError, ValueError):
        return None
    return number if number >= 0 else None


def _makes_embeddings(provider: str) -> bool:
    """Whether Hermes reaches `provider` with a client that makes embeddings; a plan's sign-in that
    Hermes adapts to another API, such as a ChatGPT plan, has none."""
    from agent.auxiliary_client import resolve_provider_client

    client, _ = resolve_provider_client(provider)
    return callable(getattr(getattr(client, "embeddings", None), "create", None))


def _openrouter_embedding_models() -> list[dict[str, Any]]:
    """OpenRouter's own list of embedding models, which Hermes's model catalog leaves out."""
    import urllib.request

    from hermes_constants import OPENROUTER_BASE_URL

    with urllib.request.urlopen(f"{OPENROUTER_BASE_URL}/embeddings/models", timeout=15) as answer:
        entries = json.load(answer).get("data") or []
    models = []
    for entry in entries:
        if not isinstance(entry, dict) or not isinstance(entry.get("id"), str):
            continue
        prompt = _number((entry.get("pricing") or {}).get("prompt"))
        models.append({
            "id": entry["id"],
            "name": str(entry.get("name") or entry["id"]),
            "price": None if prompt is None else round(prompt * 1_000_000, 6),
            "context": entry.get("context_length") if isinstance(entry.get("context_length"), int) else None,
        })
    return models


def _registry_embedding_models(provider: str) -> list[dict[str, Any]]:
    """The embedding models Hermes's model catalog (models.dev) lists for another provider."""
    from agent.models_dev import fetch_models_dev, models_dev_id_for

    catalog_id = models_dev_id_for(provider) or provider
    entries = (fetch_models_dev().get(catalog_id) or {}).get("models") or {}
    models = []
    for model_id, entry in entries.items():
        if not EMBEDDING_ID.search(model_id) or not isinstance(entry, dict):
            continue
        context = (entry.get("limit") or {}).get("context")
        models.append({
            "id": model_id,
            "name": str(entry.get("name") or model_id),
            "price": _number((entry.get("cost") or {}).get("input")),
            "context": context if isinstance(context, int) else None,
        })
    return models


@router.get("/embedding-models")
def embedding_models(provider: str) -> dict:
    """Whether `provider` makes embeddings through Hermes, and the embedding models it offers, each
    with its price per million tokens read."""
    if not PROVIDER_ID.fullmatch(provider):
        raise HTTPException(400, "Not a provider id.")
    cached = _catalogs.get(provider)
    if cached and time.monotonic() - cached[0] < CATALOG_TTL_S:
        return cached[1]
    try:
        if not _makes_embeddings(provider):
            answer = {"embeds": False, "models": []}
        else:
            models = (_openrouter_embedding_models() if provider == "openrouter"
                      else _registry_embedding_models(provider))
            answer = {"embeds": True, "models": models}
    except Exception as error:  # a catalog that cannot be read leaves the typed model as the way
        logger.warning("embedding models of %s unavailable: %s", provider, type(error).__name__)
        if cached:
            return cached[1]
        raise HTTPException(502, "The service's model list is unavailable.") from error
    _catalogs[provider] = (time.monotonic(), answer)
    return answer
