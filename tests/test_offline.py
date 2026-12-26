import base64
import hashlib
import re
import subprocess
import unittest
from build_offline import package
from build_shelf import package as build_shelf


class Offline(unittest.TestCase):
    def check_page(self, page):
        self.assertIn("default-src 'none'", page)
        for tag in ['script','style']:
            text, = re.findall(f'<{tag}>(.*?)</{tag}>', page, re.S)
            digest = base64.b64encode(hashlib.sha256(text.encode()).digest()).decode()
            self.assertIn(f"{tag}-src 'sha256-{digest}'", page)
            if tag == 'script':
                self.assertNotIn('fetch(', text)
                subprocess.run(['node','--check','--input-type=commonjs'],input=text,
                               text=True,check=True,capture_output=True)
        self.assertNotIn('src="http',page)

    def test_shelf(self):
        page = build_shelf()
        self.check_page(page)
        self.assertIn('id="freePlot"',page)
        self.assertIn('data:image/jpeg;base64,',page)
        self.assertIn('data:font/woff2;base64,',page)
        self.assertNotIn('type="module"',page)

    def test_standalone_package(self):
        page = package()
        self.check_page(page)
        self.assertIn('download="coverage-weeks.csv"',page)
        self.assertIn('download="cross-catalog.csv"',page)
        self.assertNotIn('src="http',page)
