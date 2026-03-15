from __future__ import annotations

import os
from dataclasses import dataclass

from dotenv import load_dotenv


@dataclass(frozen=True)
class RailtracksConfig:
    model: str = "gpt-4o-mini"


class RailtracksClient:
    def __init__(self, config: RailtracksConfig | None = None):
        self.config = config or RailtracksConfig()
        load_dotenv()

    @staticmethod
    def _resolve_openai_key() -> str:
        key = os.getenv("OPENAI_API_KEY") or os.getenv("OPEN_API_KEY")
        if not key:
            raise RuntimeError("Missing OPENAI_API_KEY (or OPEN_API_KEY) in environment")
        if not os.getenv("OPENAI_API_KEY"):
            os.environ["OPENAI_API_KEY"] = key
        return key

    async def call_structured(self, *, system_message: str, user_message: str, output_schema: type):
        rt = self.get_runtime()

        agent = rt.agent_node(
            llm=rt.llm.OpenAILLM(self.config.model),
            system_message=system_message,
            output_schema=output_schema,
        )

        result = await rt.call(agent, user_message)
        return result.structured

    def get_runtime(self):
        self._resolve_openai_key()

        try:
            import railtracks as rt
        except ImportError as exc:
            raise RuntimeError(
                "Railtracks is not installed. Add 'railtracks' to backend requirements and install dependencies."
            ) from exc

        return rt


railtracks_client = RailtracksClient()
