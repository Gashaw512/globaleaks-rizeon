import os
import tempfile
import unittest
from unittest.mock import patch

from globaleaks.settings import resolve_client_path


class TestResolveClientPath(unittest.TestCase):
    def test_development_uses_angular_cli_output(self):
        with tempfile.TemporaryDirectory() as root:
            dist = os.path.join(root, 'client', 'dist')
            os.makedirs(dist)
            with open(os.path.join(dist, 'index.html'), 'w', encoding='utf-8') as index:
                index.write('<html></html>')

            self.assertEqual(resolve_client_path(root, True), dist)

    def test_development_falls_back_to_packaged_build(self):
        with tempfile.TemporaryDirectory() as root:
            build = os.path.join(root, 'client', 'build')
            os.makedirs(build)
            with open(os.path.join(build, 'index.html'), 'w', encoding='utf-8') as index:
                index.write('<html></html>')

            self.assertEqual(resolve_client_path(root, True), build)

    def test_development_reports_missing_frontend_build(self):
        with tempfile.TemporaryDirectory() as root:
            with self.assertRaisesRegex(RuntimeError, 'npx ng build'):
                resolve_client_path(root, True)

    def test_production_keeps_installed_path_order(self):
        with tempfile.TemporaryDirectory() as root:
            installed = os.path.join(root, 'installed')
            packaged = os.path.join(root, 'packaged')
            os.makedirs(installed)
            os.makedirs(packaged)
            for path in (installed, packaged):
                with open(os.path.join(path, 'index.html'), 'w', encoding='utf-8') as index:
                    index.write('<html></html>')

            with patch('globaleaks.settings.possible_client_paths', [installed, packaged]):
                self.assertEqual(resolve_client_path(root, False), installed)
