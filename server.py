"""Read-only local tools. The caller supplies values, never file names or commands."""
import json
import os
from pathlib import Path
import shutil
import subprocess
from mcp.server.fastmcp import FastMCP
from mcp.types import ToolAnnotations

ROOT = Path(__file__).resolve().parent
NODE = shutil.which('node')
READ = ToolAnnotations(readOnlyHint=True, destructiveHint=False,
                       idempotentHint=True, openWorldHint=False)


def invoke(**params):
    if not NODE:
        raise RuntimeError('Install Node.js 24')
    result = subprocess.run([NODE, str(ROOT / 'worker.mjs')],
                            input=json.dumps(params), text=True, cwd=ROOT,
                            capture_output=True, timeout=15,
                            env={'PATH': os.environ.get('PATH', '')})
    if result.returncode:
        raise ValueError('Request rejected. Check the local data format and input limits.')
    return json.loads(result.stdout)


mcp = FastMCP("StockLoom")


@mcp.tool(annotations=READ)
def priority_orders(weeks: int = 2, percentile: int = 80, limit: int = 10) -> dict[str, object]:
    """Rank proposed order quantities for review. Never submits an order."""
    if weeks not in range(1, 5) or percentile not in (50, 80, 95) or not 1 <= limit <= 50:
        raise ValueError('Expected weeks 1–4, percentile 50/80/95 and limit 1–50')
    return invoke(weeks=weeks, percentile=percentile, limit=limit)


@mcp.tool(annotations=READ)
def inspect_item(sku: str, weeks: int = 2) -> dict[str, object]:
    """Check one SKU under three buffer assumptions."""
    if not 1 <= len(sku) <= 40 or weeks not in range(1, 5):
        raise ValueError('Invalid item or horizon')
    return invoke(sku=sku, weeks=weeks)


if __name__ == '__main__':
    mcp.run(transport='stdio')
