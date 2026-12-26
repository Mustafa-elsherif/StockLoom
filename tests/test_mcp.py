import os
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
                self.assertEqual({t.name for t in tools},{'priority_orders','inspect_item','receiving_plan','audit_stockouts'})
                for bad in [{'capacity':-1},{'capacity':1,'limit':51},{'capacity':2,'objective':'invalid'},
                            {'capacity':True},{'capacity':2.5},{'capacity':9999999001}]:
                    self.assertTrue((await client.call_tool('receiving_plan',bad)).isError)
                r=await client.call_tool('receiving_plan',{'capacity':1000,'objective':'lines'})
                self.assertFalse(r.isError)
                total=r.structuredContent or json.loads(r.content[0].text)
                self.assertEqual(total['allocated'],1000)
                self.assertEqual(total['items'],[])
                self.assertNotIn('sku',json.dumps(total))
                r=await client.call_tool('receiving_plan',{'capacity':1000,'limit':2})
                top=(r.structuredContent or json.loads(r.content[0].text))['items']
                self.assertEqual(len(top),2)
                self.assertEqual(set(top[0]),{'sku','priority','proportional'})
                self.assertTrue((await client.call_tool('priority_orders',{'limit':51})).isError)
                result=await client.call_tool('priority_orders',{'limit':3})
                self.assertFalse(result.isError)
                rows=(result.structuredContent or json.loads(result.content[0].text))['items']
                self.assertTrue(1 <= len(rows) <= 3)
                detail=await client.call_tool('inspect_item',{'sku':rows[0]['sku']})
                self.assertEqual(len((detail.structuredContent or json.loads(detail.content[0].text))['items']),3)

    async def test_audit_is_read_only_and_local_use_is_separate(self):
        opts = StdioServerParameters(command=sys.executable, args=[str(Path('server.py').resolve())],
                                      env={'PATH': os.environ.get('PATH', '')})
        async with stdio_client(opts) as (reader, writer):
            async with ClientSession(reader, writer) as client:
                await client.initialize()
                for bad in [{'percent': 20}, {'percent': True}, {'source': 'local'}, {'source': '../x'},
                            {'lead': True}, {'lead': 3}, {'signal': 'logged'}, {'pack': 5}, {'rule': 'x'}]:
                    self.assertTrue((await client.call_tool('audit_stockouts', bad)).isError, bad)
                answer = await client.call_tool('audit_stockouts', {})
                self.assertFalse(answer.isError)
                audit = answer.structuredContent or json.loads(answer.content[0].text)
                self.assertEqual(audit['source'], 'demo')
                self.assertEqual(audit['products'], 500)
                self.assertTrue(audit['weeklyReceiptsMatch'])
                self.assertEqual(audit['filledDelta'], {'sameCapacity': 32879, 'salesLimits': -311})
                self.assertNotIn('sku', json.dumps(audit).lower())

    async def test_authorized_history_is_read_only_on_explicit_local_request(self):
        from tempfile import TemporaryDirectory
        from shutil import copyfile
        with TemporaryDirectory() as folder:
            root = Path(folder)
            (root / 'web').mkdir()
            for file in ('server.py', 'worker.mjs', 'web/shelf-report.mjs', 'web/stockflow.mjs',
                         'web/intake.mjs', 'web/coverage.mjs', 'web/core.mjs'):
                copyfile(file, root / file)
            history = root / 'shelf-history.csv'
            payload = 'sku,weekly_units\nPRIVATE_SAMPLE,' + ' '.join(['12']*52)
            history.write_text(payload)
            opts = StdioServerParameters(command=sys.executable, args=[str(root / 'server.py')],
                                        env={'PATH': os.environ.get('PATH', ''), 'STOCKLOOM_ALLOW_SHELF_FILE': '1'})
            async with stdio_client(opts) as (reader, writer):
                async with ClientSession(reader, writer) as client:
                    await client.initialize()
                    # No public data files here. A default call must never inspect the local history.
                    self.assertTrue((await client.call_tool('audit_stockouts', {})).isError)
                    audit = await client.call_tool('audit_stockouts', {'source': 'local'})
                    self.assertFalse(audit.isError)
                    body = audit.structuredContent or json.loads(audit.content[0].text)
                    self.assertEqual(body['source'], 'local')
                    self.assertEqual(body['salesOnly']['filled'], 192)
                    self.assertNotIn('PRIVATE_SAMPLE', json.dumps(body))
                    self.assertEqual(history.read_text(), payload)
                    history.unlink()
                    self.assertTrue((await client.call_tool('audit_stockouts', {'source': 'local'})).isError)
