"""Offline release regression tests; no production service or database actions."""
import ast
import hashlib
import importlib.util
import json
import os
import re
import shutil
import stat
import subprocess
import sys
import tarfile
import tempfile
import unittest
from pathlib import Path
from unittest import mock

REPO = Path(__file__).resolve().parents[2]
RELEASE = REPO / 'deploy/releases/1df8c99'
FIXTURES = Path(__file__).resolve().parent / 'fixtures'
BASE = '70661d8bc5667ddd81e74e0257b80308ac24f3bc'
ADMIN = '5df1a534a1f0c2da7c3bf46646194dd1ef6d8e39'
LEGACY = '1a2f5d421034ff2c04960ca55bbf34a71fc1bf15'
PIN = '1df8c994a1d2fba6ccd7da08614d6ce4023e3fa9'
PROFILE = 'admin-5df1a53-on-enamad-1a2f5d4'
ENV = {**os.environ, 'GIT_OPTIONAL_LOCKS': '0', 'GIT_NO_REPLACE_OBJECTS': '1'}
SYNTHETIC_SECRETS = (
    'SYNTHETIC_SESSION_DO_NOT_PRINT_01234567890123456789',
    'SYNTHETIC_ADMIN_DO_NOT_PRINT_01234567890123456789',
    'SYNTHETIC_DATABASE_DO_NOT_PRINT_01234567890123456789',
)


def git(repo, *args, **kwargs):
    return subprocess.check_output([
        'git', '-c', 'core.fsmonitor=false', '-c', 'core.hooksPath=/dev/null',
        '-c', 'commit.gpgsign=false', '-c', f'safe.directory={repo}',
        '-C', str(repo), *args,
    ], env=ENV, stderr=subprocess.DEVNULL, **kwargs)


def load_module(name, path):
    spec = importlib.util.spec_from_file_location(name, path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def fingerprint(app, environment):
    result = hashlib.sha256()
    for path in sorted(app.rglob('*')):
        if path.is_file():
            result.update(str(path.relative_to(app)).encode() + b'\0')
            result.update(str(stat.S_IMODE(path.stat().st_mode)).encode() + b'\0')
            result.update(path.read_bytes())
    result.update(environment.read_bytes())
    result.update(str(stat.S_IMODE(environment.stat().st_mode)).encode())
    return result.hexdigest()


class PreflightTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.workspace = tempfile.TemporaryDirectory(prefix='irice-preflight-tests-')
        cls.root = Path(cls.workspace.name)
        cls.base_repo = cls.root / 'base-repo'
        subprocess.run(['git', 'clone', '--no-checkout', '--no-hardlinks', str(REPO), str(cls.base_repo)],
                       env=ENV, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        git(cls.base_repo, 'checkout', '--detach', BASE)
        # Recreate the historical public sibling commit entirely offline.
        git(cls.base_repo, 'apply', '--index', '--unidiff-zero', str(FIXTURES / 'enamad-public.patch'))
        tree = git(cls.base_repo, 'write-tree').decode().strip()
        commit = (FIXTURES / 'enamad-public.commit').read_bytes()
        assert commit.startswith(('tree ' + tree + '\n').encode())
        assert git(cls.base_repo, 'hash-object', '-t', 'commit', '-w', '--stdin', input=commit).decode().strip() == LEGACY
        git(cls.base_repo, 'reset', '--hard', BASE)  # Temporary test fixture only.
        cls.installer = (RELEASE / 'install-release.sh').read_text()
        cls.code = re.search(r"<<'PY'\n(.*?)\nPY", cls.installer, re.S).group(1)
        assert 'env.stat().st_uid != 0' in cls.code
        # Only fixture ownership is adapted for an unprivileged test runner.
        # The delivered script retains its production root-owner condition.
        if os.getuid() != 0:
            cls.code = cls.code.replace('env.stat().st_uid != 0', 'env.stat().st_uid != os.getuid()', 1)
        cls.manifest_hash = re.search(r'^SOURCE_MANIFEST_SHA256=(\w+)$', cls.installer, re.M).group(1)
        cls.admin_patch = git(REPO, 'diff', '--binary', BASE, ADMIN)
        cls.legacy_overrides = {}
        for path in ('.env.example', 'deploy/setup.sh', 'src/components/EnamadBadge.tsx'):
            cls.legacy_overrides[path] = git(cls.base_repo, 'show', f'{LEGACY}:{path}')
        for path in ('README.md', 'src/app/layout.tsx'):
            inputs = []
            for label, ref in (('ENAMAD', LEGACY), ('BASE', BASE), ('ADMIN', ADMIN)):
                target = cls.root / (Path(path).name + '.' + label)
                target.write_bytes(git(cls.base_repo, 'show', f'{ref}:{path}'))
                inputs.append(str(target))
            merged = subprocess.run(['git', 'merge-file', '--stdout', '-L', 'ENAMAD', '-L', 'BASE', '-L', 'ADMIN', *inputs],
                                    env=ENV, capture_output=True)
            if path.endswith('layout.tsx'):
                assert merged.returncode == 0
                cls.legacy_overrides[path] = merged.stdout
            else:
                assert merged.returncode == 1
                text = merged.stdout.decode()
                conflicts = list(re.finditer(r'<<<<<<< ENAMAD\n(.*?)=======\n(.*?)>>>>>>> ADMIN\n', text, re.S))
                assert len(conflicts) == 1
                conflict = conflicts[0]
                left, right = conflict.groups()
                prefix = right.split('`ENAMAD_ID`', 1)[0].rstrip()
                suffix = left.split('accounts. ', 1)[1]
                assert prefix.endswith('and recovery credential.')
                cls.legacy_overrides[path] = (text[:conflict.start()] + prefix + ' ' + suffix + text[conflict.end():]).encode()

    @classmethod
    def tearDownClass(cls):
        cls.workspace.cleanup()

    def setUp(self):
        self.temporary = tempfile.TemporaryDirectory(prefix='irice-source-case-')
        self.addCleanup(self.temporary.cleanup)
        self.root = Path(self.temporary.name)
        self.app = self.root / 'app'
        shutil.copytree(self.base_repo, self.app)
        self.environment = self.root / 'irice.env'
        self.environment.write_text(
            f'SESSION_SECRET={SYNTHETIC_SECRETS[0]}\nADMIN_TOKEN={SYNTHETIC_SECRETS[1]}\n'
            f'DATABASE_URL=postgres://fixture:{SYNTHETIC_SECRETS[2]}@127.0.0.1:5432/unused\n'
            'SITE_URL=https://azdast.ir\n'
        )
        self.environment.chmod(0o640)

    def admin_overlay(self):
        git(self.app, 'apply', '-', input=self.admin_patch)

    def legacy_overlay(self):
        git(self.app, 'checkout', '--detach', LEGACY)
        for record in git(self.app, 'ls-tree', '-r', '--full-tree', '-z', ADMIN).split(b'\0'):
            if not record:
                continue
            header, raw_name = record.split(b'\t', 1)
            mode, kind, oid = header.decode().split(' ')
            name = raw_name.decode()
            self.assertEqual(kind, 'blob')
            target = self.app / name
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_bytes(self.legacy_overrides[name] if name in self.legacy_overrides
                               else git(self.app, 'cat-file', 'blob', oid))
            target.chmod(0o755 if mode == '100755' else 0o644)

    def inspect(self, code=None):
        before = fingerprint(self.app, self.environment)
        result = subprocess.run([
            sys.executable, '-', str(self.app), str(self.environment), str(self.root),
            str(self.root / 'backups'), str(RELEASE / 'admin-source-manifest.json'),
            PIN, self.manifest_hash,
        ], input=(code or self.code).encode(), env=ENV, capture_output=True)
        output = result.stdout.decode() + result.stderr.decode()
        for secret in SYNTHETIC_SECRETS:
            self.assertNotIn(secret, output)
        self.assertEqual(fingerprint(self.app, self.environment), before, 'Inspection changed source or settings')
        return result

    def reject(self, expected):
        result = self.inspect()
        self.assertNotEqual(result.returncode, 0)
        self.assertIn('[' + expected + ']', result.stderr.decode())

    def accept(self, recognized=None):
        result = self.inspect()
        self.assertEqual(result.returncode, 0, result.stderr.decode())
        data = json.loads(result.stdout)
        self.assertEqual(data['recognized_admin_source'], recognized)
        return data

    def test_clean_reviewed_predecessor(self):
        self.accept()

    def test_local_committed_custom_source_rejected(self):
        with (self.app / 'README.md').open('a') as file:
            file.write('\n' + SYNTHETIC_SECRETS[0] + '\n')
        git(self.app, 'add', 'README.md')
        git(self.app, '-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.invalid', 'commit', '-m', 'Private fixture change')
        self.assertEqual(git(self.app, 'status', '--porcelain').strip(), b'')
        self.reject('SOURCE_COMMIT')

    def test_hidden_assume_unchanged_edit_rejected(self):
        git(self.app, 'update-index', '--assume-unchanged', 'README.md')
        with (self.app / 'README.md').open('a') as file:
            file.write('\n' + SYNTHETIC_SECRETS[0] + '\n')
        self.assertEqual(git(self.app, 'status', '--porcelain').strip(), b'')
        self.reject('SOURCE_TREE')

    def test_admin_overlay_accepted(self):
        self.admin_overlay()
        self.accept(ADMIN)

    def test_legacy_overlay_accepted(self):
        self.legacy_overlay()
        self.accept(PROFILE)

    def test_any_legacy_override_change_rejected(self):
        self.legacy_overlay()
        for name in self.legacy_overrides:
            with self.subTest(path=name):
                path = self.app / name
                original = path.read_bytes()
                path.write_bytes(original + b'\ncustom source\n')
                self.reject('SOURCE_CHANGED')
                path.write_bytes(original)

    def test_admin_tracked_and_untracked_changes_rejected(self):
        self.admin_overlay()
        for name in ('README.md', 'deploy/admin-smoke.py'):
            with self.subTest(path=name):
                path = self.app / name
                original = path.read_bytes()
                path.write_bytes(original + b'\ncustom source\n')
                self.reject('SOURCE_CHANGED')
                path.write_bytes(original)

    def test_extra_source_rejected(self):
        self.legacy_overlay()
        (self.app / 'custom-source.ts').write_text('custom')
        self.reject('SOURCE_CHANGED')

    def test_executable_mode_change_rejected(self):
        self.legacy_overlay()
        path = self.app / 'src/app/layout.tsx'
        path.chmod(path.stat().st_mode | 0o100)
        self.reject('SOURCE_CHANGED')

    def test_unknown_ignored_log_rejected(self):
        self.admin_overlay()
        (self.app / 'build.log').write_text(SYNTHETIC_SECRETS[2])
        self.reject('IGNORED_FILE')

    def test_dotenv_not_discarded(self):
        self.admin_overlay()
        (self.app / '.env').write_text('PRIVATE=' + SYNTHETIC_SECRETS[2])
        self.reject('IGNORED_FILE')

    def test_generated_outputs_allowed(self):
        self.admin_overlay()
        for directory in ('.next', 'node_modules'):
            (self.app / directory).mkdir()
            (self.app / directory / 'fixture').write_text('generated')
        for name in ('AGENTS.md', 'CLAUDE.md', 'next-env.d.ts'):
            (self.app / name).write_text('generated')
        self.accept(ADMIN)

    def test_untracked_permission_and_env_change_detected(self):
        self.legacy_overlay()
        baseline = self.accept(PROFILE)
        (self.app / 'deploy/admin-smoke.py').chmod(0o600)
        changed = self.accept(PROFILE)
        self.assertNotEqual(changed['source_sha256'], baseline['source_sha256'])
        with self.environment.open('a') as file:
            file.write('SUPPORT_HOURS="synthetic public hours"\n')
        self.assertNotEqual(self.accept(PROFILE)['env_sha256'], changed['env_sha256'])

    def test_wrong_legacy_head_rejected(self):
        self.legacy_overlay()
        git(self.app, 'update-ref', '--no-deref', 'HEAD', BASE)
        self.reject('SOURCE_CHANGED')

    def test_invalid_settings_report_names_not_values(self):
        self.admin_overlay()
        original = self.environment.read_bytes()
        for name, data in (
            ('SITE_URL', original.replace(b'https://azdast.ir', b'https://example.invalid')),
            ('ADMIN_TOKEN', original.replace(SYNTHETIC_SECRETS[1].encode(), b'short')),
            ('ENV_FORMAT', original + b'OTHER="unclosed\n'),
        ):
            with self.subTest(setting=name):
                self.environment.write_bytes(data)
                self.reject(name)
                self.environment.write_bytes(original)

    def test_group_writable_settings_rejected(self):
        self.admin_overlay()
        self.environment.chmod(0o660)
        self.reject('ENV_PERMISSIONS')

    def test_syntax(self):
        subprocess.run(['bash', '-n', str(RELEASE / 'install-release.sh')], check=True)
        for block in re.findall(r"<<'PY'\n(.*?)\nPY", self.installer, re.S):
            ast.parse(block)


class PackageTests(unittest.TestCase):
    def test_package_is_complete_pinned_and_does_not_overwrite(self):
        builder = load_module('package_builder', REPO / 'deploy/releases/build-package.py')
        with tempfile.TemporaryDirectory(prefix='irice-package-test-') as directory:
            output = Path(directory) / 'release.tar.gz'
            builder.build_package(output)
            extracted = Path(directory) / 'extracted'
            extracted.mkdir()
            with tarfile.open(output) as archive:
                names = set(archive.getnames())
                self.assertEqual(names, {'README.md', 'install-release.sh', 'smoke-release.py',
                                         'admin-source-manifest.json', 'source.bundle', 'SHA256SUMS'})
                self.assertTrue(all(item.isfile() and item.uid == 0 for item in archive.getmembers()))
                archive.extractall(extracted, filter='data')
            for line in (extracted / 'SHA256SUMS').read_text().splitlines():
                digest, name = line.split('  ', 1)
                self.assertEqual(hashlib.sha256((extracted / name).read_bytes()).hexdigest(), digest)
            app = Path(directory) / 'app'
            subprocess.run(['git', 'clone', '--quiet', str(extracted / 'source.bundle'), str(app)],
                           env=ENV, check=True)
            self.assertEqual(git(app, 'rev-parse', 'HEAD').decode().strip(), PIN)
            self.assertTrue((app / 'public/images/rice-pattern.webp').is_file())
            before = output.read_bytes()
            with self.assertRaises(ValueError):
                builder.build_package(output)
            self.assertEqual(output.read_bytes(), before)


class SmokeTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.smoke = load_module('release_smoke', RELEASE / 'smoke-release.py')

    def test_console_uses_its_own_layout(self):
        with mock.patch.object(self.smoke, 'fetch', return_value=('text/html', 'مدیریت از دست'.encode())):
            self.smoke.page(None, '/admin/console', [], storefront=False)

    def test_storefront_requires_slogan(self):
        with mock.patch.object(self.smoke, 'fetch', return_value=('text/html', b'<h1>Wrong release</h1>')):
            with self.assertRaises(RuntimeError):
                self.smoke.page(None, '/', [])

    def test_customer_text_with_old_name_does_not_block_release(self):
        content = '<header>از دست بخرید</header><p>نظر مشتری درباره پاسپورت آیرایس</p>'.encode()
        with mock.patch.object(self.smoke, 'fetch', return_value=('text/html', content)):
            self.smoke.page(None, '/', [])

    def test_redirect_outside_loopback_rejected(self):
        redirects = self.smoke.LoopbackRedirects()
        for url in ('https://azdast.ir/', 'http://127.0.0.1:3001/', 'http://example.invalid/'):
            with self.subTest(url=url), self.assertRaises(RuntimeError):
                redirects.redirect_request(None, None, 302, '', None, url)


class RollbackTests(unittest.TestCase):
    def run_case(self, phase, *, stop_fails=False, initially_active=True,
                 readiness_fails=False, conflicting_uploads=False):
        installer = (RELEASE / 'install-release.sh').read_text()
        functions = installer[installer.index('restore_var() {'):installer.index('\non_exit() {')]
        self.assertNotRegex(functions, r'/[^\s]+/(?:systemctl|python3)')
        with tempfile.TemporaryDirectory(prefix='irice-rollback-test-') as temporary:
            root = Path(temporary)
            app, stage, previous, failed, backup = [root / name for name in ('app', 'stage', 'previous', 'failed', 'backup')]
            app.mkdir()
            stage.mkdir()
            backup.mkdir()
            (app / 'code').write_text('previous')
            (stage / 'code').write_text('new')
            (app / 'var').mkdir()
            (app / 'var/upload').write_text('latest-upload')
            if phase >= 1:
                shutil.move(app / 'var', stage / 'var')
            if phase >= 2:
                app.rename(previous)
            if phase >= 3:
                stage.rename(app)
            if conflicting_uploads:
                (previous / 'var').mkdir()
                (previous / 'var/upload').write_text('unexpected-previous-upload')
            before = {str(p.relative_to(root)): p.read_bytes() for p in root.rglob('*') if p.is_file()}
            # Shell functions shadow these commands; no real service or HTTP probe runs.
            mocks = '''
systemctl() {
  case "$1" in
    stop) if test "$STOP_FAIL" = 1; then return 1; fi; ACTIVE=0 ;;
    start) ACTIVE=1 ;;
    is-active) test "$ACTIVE" = 1 ;;
    *) return 1 ;;
  esac
}
python3() { test "$READY_FAIL" = 0; }
'''
            result = subprocess.run(['bash', '-c', 'set -u\n' + mocks + functions + '\nrollback'],
                                    env={**ENV, 'APP_DIR': str(app), 'STAGE_DIR': str(stage),
                                         'PREVIOUS_DIR': str(previous), 'FAILED_DIR': str(failed),
                                         'BACKUP_DIR': str(backup), 'ACTIVE': str(int(initially_active)),
                                         'STOP_FAIL': str(int(stop_fails)), 'READY_FAIL': str(int(readiness_fails))},
                                    capture_output=True)
            if stop_fails:
                self.assertNotEqual(result.returncode, 0)
                after = {str(p.relative_to(root)): p.read_bytes() for p in root.rglob('*')
                         if p.is_file() and p.name != 'rollback.log'}
                self.assertEqual(before, after)
            elif conflicting_uploads:
                self.assertNotEqual(result.returncode, 0)
                self.assertEqual((previous / 'var/upload').read_text(), 'unexpected-previous-upload')
                self.assertEqual((failed / 'var/upload').read_text(), 'latest-upload')
            else:
                self.assertEqual(result.returncode, int(readiness_fails), result.stderr.decode())
                self.assertEqual((app / 'code').read_text(), 'previous')
                self.assertEqual((app / 'var/upload').read_text(), 'latest-upload')
                if phase >= 3:
                    self.assertEqual((failed / 'code').read_text(), 'new')

    def test_every_rename_phase_preserves_latest_uploads(self):
        for phase in range(4):
            with self.subTest(phase=phase):
                self.run_case(phase)

    def test_stop_failure_prevents_moves_even_when_inactive(self):
        for active in (False, True):
            with self.subTest(active=active):
                self.run_case(3, stop_fails=True, initially_active=active)

    def test_readiness_failure_is_not_reported_as_success(self):
        self.run_case(3, readiness_fails=True)

    def test_conflicting_uploads_are_not_overwritten(self):
        self.run_case(3, conflicting_uploads=True)


if __name__ == '__main__':
    unittest.main()
