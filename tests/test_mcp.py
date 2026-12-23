import json
from pathlib import Path
import sys
import unittest
from mcp import ClientSession, StdioServerParameters
from mcp.client.stdio import stdio_client


class Tools(unittest.IsolatedAsyncioTestCase):
    async def test_session(self):
        opts=StdioServerParameters(command=sys.executable, args=[str(Path('server.py').resolve())])
        async with stdio_client(opts) as (reader,writer):
            async with ClientSession(reader,writer) as client:
                await client.initialize()
                tools=(await client.list_tools()).tools
                self.assertTrue(all(t.annotations.readOnlyHint for t in tools))
                self.assertEqual(len(tools),2)
                self.assertTrue((await client.call_tool('priority_orders',{'limit':51})).isError)
                result=await client.call_tool('priority_orders',{'limit':3})
                self.assertFalse(result.isError)
                rows=(result.structuredContent or json.loads(result.content[0].text))['items']
                self.assertTrue(1 <= len(rows) <= 3)
                detail=await client.call_tool('inspect_item',{'sku':rows[0]['sku']})
                self.assertEqual(len((detail.structuredContent or json.loads(detail.content[0].text))['items']),3)
