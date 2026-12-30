import asyncio
import os
import sys
import time
import json
from pathlib import Path

import httpx
from mcp import ClientSession
from mcp.client.streamable_http import streamable_http_client


async def validate():
    token = os.environ["PRODUCK_API_KEY"]
    start = time.monotonic()
    headers = {"Authorization": f"Bearer {token}"}
    async with httpx.AsyncClient(headers=headers, timeout=45) as client:
        async with streamable_http_client("https://agentic.tryproduck.com/mcp", http_client=client) as (read, write, _):
            async with ClientSession(read, write) as session:
                await session.initialize()
                if len(sys.argv) == 1:
                    for tool in (await session.list_tools()).tools:
                        print(tool.name, tool.inputSchema, tool.description[:1800])
                else:
                    result = await session.call_tool(sys.argv[1], {"code": sys.stdin.read()})
                    for block in result.content:
                        content = block.text.replace(token, "[redacted]")
                        if len(sys.argv) > 2:
                            data = json.loads(content)
                            if data.get("result"):
                                target = Path(".validation")
                                target.mkdir(exist_ok=True)
                                (target / "verified.json").write_text(content, encoding="utf8")
                                print(len(content), list(data["result"]), data["latency_ms"])
                                continue
                        print(content[:1100])
                print(f"{time.monotonic() - start:.2f}s including initialization")


def report(error):
    if isinstance(error, BaseExceptionGroup):
        for child in error.exceptions:
            report(child)
    elif isinstance(error, httpx.HTTPStatusError):
        print("HTTP", error.response.status_code)
    else:
        print(type(error).__name__)


if __name__ == "__main__":
    try:
        asyncio.run(validate())
    except Exception as exc:
        report(exc)
        sys.exit(1)
