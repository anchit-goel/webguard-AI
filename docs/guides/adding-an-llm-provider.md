# Adding an LLM Provider

> **Audience**: Contributors and engineers integrating new AI model backends (Anthropic, Mistral, Azure OpenAI, etc.)  
> **Source of Truth**: `backend/agent/provider.py`, `backend/agent/loop.py`, `backend/config.py`

This guide explains how to extend WebGuard AI's model orchestration layer to support an additional LLM inference provider.

---

## 1. Provider Interface Contract

All model adapters in WebGuard AI implement a simple synchronous interface:

```python
class ProviderProtocol:
    def decide(self, state: dict, options: list[dict]) -> Decision:
        """Evaluate the scan state and choose exactly one action from options."""
        ...
```

### The `Decision` Data Model

Your provider must return an instance of `backend.agent.provider.Decision`:

```python
@dataclass
class Decision:
    name: str                   # Selected tool name (must match one of the available options)
    arguments: dict = field(default_factory=dict)  # Tool arguments (validated record IDs)
    rationale: str = ""         # Brief user-facing explanation for the action
    usage: dict = field(default_factory=dict)      # Token counts or execution metadata
    latency_ms: int = 0         # Decision latency in milliseconds
    mode: str = "live"          # Label indicating provider type ("openai", "gemini_live", etc.)
```

---

## 2. Step 1: Implement the Provider Class

Open `backend/agent/provider.py` and create your provider class (for example, `AnthropicProvider`):

```python
class AnthropicProvider:
    """Anthropic Claude provider using Messages API."""
    def __init__(self, settings):
        settings.require_provider()
        import anthropic
        self.client = anthropic.Anthropic(api_key=settings.llm_api_key)
        self.model = settings.llm_model or "claude-3-5-sonnet-20241022"

    def decide(self, state: dict, options: list[dict]) -> Decision:
        started = time.monotonic()
        
        # 1. Format available options as Anthropic tool definitions
        tools = [
            {
                "name": opt["name"],
                "description": f"Execute security tool {opt['name']}",
                "input_schema": {
                    "type": "object",
                    "properties": {
                        "rationale": {"type": "string", "description": "Brief reason for choosing this action"},
                        **{k: {"type": "string"} for k in opt.get("arguments", {})}
                    },
                    "required": ["rationale"]
                }
            }
            for opt in options
        ]

        # 2. Invoke model
        response = self.client.messages.create(
            model=self.model,
            max_tokens=1024,
            system=SYSTEM_INSTRUCTIONS,
            messages=[{
                "role": "user",
                "content": f"Current scan state:\n{json.dumps(state, default=str)}"
            }],
            tools=tools,
            tool_choice={"type": "any"}
        )

        # 3. Extract tool call
        tool_use = next((b for b in response.content if b.type == "tool_use"), None)
        if not tool_use:
            raise RuntimeError("Anthropic provider did not return a tool call")

        args = dict(tool_use.input)
        rationale = args.pop("rationale", "")
        latency = int((time.monotonic() - started) * 1000)

        return Decision(
            name=tool_use.name,
            arguments=args,
            rationale=rationale,
            usage={"input_tokens": response.usage.input_tokens, "output_tokens": response.usage.output_tokens},
            latency_ms=latency,
            mode="anthropic_live"
        )
```

---

## 3. Step 2: Register Provider in Factory

Open `backend/agent/loop.py` and register the new provider type inside the `run_scan()` entrypoint:

```python
# In backend/agent/loop.py -> run_scan()
if provider is None:
    if settings.llm_provider == "gemini":
        from backend.agent.provider import GeminiProvider
        provider = GeminiProvider(settings)
    elif settings.llm_provider == "anthropic":
        from backend.agent.provider import AnthropicProvider
        provider = AnthropicProvider(settings)
    elif settings.llm_provider in {"local", "heuristic"}:
        from backend.agent.provider import AutonomousHeuristicProvider
        provider = AutonomousHeuristicProvider()
    else:
        provider = OpenAIProvider(settings)
```

---

## 4. Step 3: Update Configuration Schema

In `backend/config.py`, add the new provider key to the allowed provider choices:

```python
# In backend/config.py
valid_providers = {"gemini", "openai", "local", "heuristic", "anthropic"}
```

Update `.env.example` to document the new provider option for operators:

```dotenv
# Select provider: gemini, openai, anthropic, or local
LLM_PROVIDER=anthropic
LLM_MODEL=claude-3-5-sonnet-20241022
LLM_API_KEY=sk-ant-...
```

---

## 5. Step 4: Add Unit Tests

Create a test double or mock test in `tests/test_provider_anthropic.py` asserting that:
1. Valid tool calls return structured `Decision` objects.
2. Malformed responses fall back cleanly to `AutonomousHeuristicProvider` or raise structured exceptions.
3. Latency and usage metadata are correctly populated.
