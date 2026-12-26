import base64
import hashlib
import re
import subprocess
import unittest
from build_offline import package


class Offline(unittest.TestCase):
    def test_standalone_package(self):
        page = package()
        self.assertIn("default-src 'none'", page)
        for tag in ['script','style']:
            text, = re.findall(f'<{tag}>(.*?)</{tag}>', page, re.S)
            digest = base64.b64encode(hashlib.sha256(text.encode()).digest()).decode()
            self.assertIn(f"{tag}-src 'sha256-{digest}'", page)
            if tag == 'script':
                self.assertNotIn('fetch(', text)
                subprocess.run(['node','--check','--input-type=commonjs'],input=text,
                               text=True,check=True,capture_output=True)
        self.assertIn('download="coverage-weeks.csv"',page)
        self.assertIn('download="cross-catalog.csv"',page)
        self.assertNotIn('src="http',page)
