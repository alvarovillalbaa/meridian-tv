"""Offline packaging checks. Run with python3 -B -m unittest discover -s tools."""
import tempfile
import unittest
from pathlib import Path

import ipk


class PackageTest(unittest.TestCase):
    def setUp(self):
        public = ipk.ROOT / 'apps/tv/public'
        self.files = {name: (public / name).read_bytes() for name in ('appinfo.json', 'icon.png', 'webOSTV.js')}
        self.files['index.html'] = b'<script src="./webOSTV.js"></script><script defer src="./app.js"></script>'
        self.files['app.js'] = b'document.title="Meridian TV"'

    def test_roundtrip(self):
        with tempfile.TemporaryDirectory() as tmp:
            package = Path(tmp) / 'meridian.ipk'
            version = ipk.validate(self.files)
            ipk.package_offline(self.files, version, package)
            ipk.verify(package)
            original = package.read_bytes()
            ipk.package_offline(self.files, version, package)
            self.assertEqual(package.read_bytes(), original)
            package.write_bytes(original[:len(original) // 2])
            with self.assertRaisesRegex(ValueError, 'Truncated'):
                ipk.verify(package)

    def test_unavailable_assets(self):
        for url in (b'/app.js', b'https://example.org/app.js', b'./missing.js'):
            files = dict(self.files)
            files['index.html'] = files['index.html'].replace(b'./app.js', url)
            with self.assertRaisesRegex(ValueError, 'non-local resource'):
                ipk.validate(files)

    def test_webos_shell(self):
        self.files['index.html'] = self.files['index.html'].replace(b'defer', b'type="module"')
        with self.assertRaisesRegex(ValueError, 'classic script'):
            ipk.validate(self.files)

    def test_size_of_icon(self):
        self.files['icon.png'] = self.files['icon.png'][:16] + bytes(8)
        with self.assertRaisesRegex(ValueError, 'PNG icon'):
            ipk.validate(self.files)
