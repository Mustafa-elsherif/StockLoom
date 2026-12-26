"""Read-only local tools. The caller supplies values, never file names or commands."""
import json
import os
from pathlib import Path
import shutil
from typing import Literal
from pydantic import StrictInt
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


@mcp.tool(annotations=READ)
def receiving_plan(capacity: StrictInt, objective: Literal['units', 'lines'] = 'units',
                   limit: StrictInt = 0) -> dict[str, object]:
    """Compare next-week intake against proportional allocation. Capacity in units.
    Choose units for volume or lines for complete SKU-week coverage.
    Returns totals by default. Request up to 50 item differences with explicit consent.
    Does not place orders or predict realized sales.
    """
    if not 0 <= capacity <= 9_999_999_000 or not 0 <= limit <= 50:
        raise ValueError('Use a nonnegative unit capacity up to 9999999000 and 0–50 items.')
    return invoke(operation='receiving', capacity=capacity, objective=objective, limit=limit)



@mcp.tool(annotations=READ)
def audit_stockouts(source: Literal['demo', 'local'] = 'demo',
                    signal: Literal['km', 'median'] = 'km',
                    percent: StrictInt = 100, lead: StrictInt = 1, pack: StrictInt = 12,
                    rule: Literal['proportional', 'volume', 'lines'] = 'proportional') -> dict[str, object]:
    """Compare a demand estimate with sales alone, then cap dispatches at baseline levels.
    Returns aggregate simulated counts only, including whether weekly receipts match.
    Use demo unless a trusted operator explicitly requested a local audit.
    Percent of past weekly volume: 50/75/100/125/150. Lead: 0/1/2 weeks. Pack: 1/6/12 units.
    """
    if source == 'local' and os.environ.get('STOCKLOOM_ALLOW_SHELF_FILE') != '1':
        raise ValueError('Local shelf audits are disabled by the operator.')
    if percent not in (50, 75, 100, 125, 150) or lead not in (0, 1, 2) or pack not in (1, 6, 12):
        raise ValueError('Unsupported capacity, lead time or pack size.')
    return invoke(operation='audit', source=source, signal=signal, percent=percent,
                  lead=lead, pack=pack, rule=rule)


if __name__ == '__main__':
    mcp.run(transport='stdio')
