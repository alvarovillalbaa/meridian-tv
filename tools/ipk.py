#!/usr/bin/env python3
"""Build a Developer Mode IPK with LG's CLI, or package offline with Python 3.9+."""
import argparse
import gzip
import io
import json
from pathlib import Path, PurePosixPath
import re
import shutil
import struct
import subprocess
import tarfile
import tempfile
from html.parser import HTMLParser

ROOT = Path(__file__).resolve().parents[1]
DIST = ROOT / 'dist'
APP_ID = 'com.alvarovillalbaa.meridian'
APP_DIR = f'usr/palm/applications/{APP_ID}/'
PKG_INFO = f'usr/palm/packages/{APP_ID}/packageinfo.json'


def require(valid, message):
    if not valid:
        raise ValueError(message)


class Resources(HTMLParser):
    """Check that the TV can load the entry point directly from file://."""
    def __init__(self):
        super().__init__()
        self.files = set()
        self.scripts = []

    def handle_starttag(self, tag, attrs):
        values = dict(attrs)
        if tag == 'script':
            require(values.get('type') != 'module', 'Compile modules to a classic script for file://')
            self.scripts.append(str(PurePosixPath(values.get('src', ''))))
        if tag in ('script', 'img', 'link'):
            url = values.get('href' if tag == 'link' else 'src')
            if url and not url.startswith('data:'):
                self.files.add(str(PurePosixPath(url)))


def validate(files):
    info = json.loads(files['appinfo.json'])
    for key, expected in {
        'id': APP_ID, 'type': 'web', 'main': 'index.html', 'resolution': '1920x1080',
        'disableBackHistoryAPI': True, 'handlesRelaunch': False,
    }.items():
        require(info[key] == expected, f'Invalid appinfo.{key}')
    require(info['vendor'] and info['title'], 'Missing vendor or title')
    # Match the LG CLI's three decimal components and ASCII-only opkg paths.
    component = r'(?:0|[1-9][0-9]{0,8})'
    require(re.fullmatch(r'\.'.join([component] * 3), info['version']), 'Invalid version')
    require(all(name.isascii() for name in files), 'Use ASCII filenames for webOS')
    png = files[info['icon']]
    require(png.startswith(b'\x89PNG\r\n\x1a\n') and
            struct.unpack('>II', png[16:24]) == (80, 80), 'Expected an 80x80 PNG icon')
    html = Resources()
    html.feed(files[info['main']].decode())
    for name in html.files:
        require(files.get(name), f'Missing or non-local resource: {name}')
    require(len(html.scripts) > 1 and html.scripts[0] == 'webOSTV.js' and
            b'platformBack' in files['webOSTV.js'], 'Load webOS before the application script')
    return info['version']


def tar_bytes(files):
    """Use deterministic ustar archives compatible with webOS opkg."""
    buf = io.BytesIO()
    directories = {p.as_posix() for name in files for p in PurePosixPath(name).parents if p.parts}
    with tarfile.open(fileobj=buf, mode='w', format=tarfile.USTAR_FORMAT) as tar:
        for directory in sorted(directories):
            entry = tarfile.TarInfo(directory)
            entry.type, entry.mode = tarfile.DIRTYPE, 0o755
            tar.addfile(entry)
        for name, body in sorted(files.items()):
            entry = tarfile.TarInfo(name)
            entry.size, entry.mode = len(body), 0o644
            tar.addfile(entry, io.BytesIO(body))
    return gzip.compress(buf.getvalue(), mtime=0)


def package_offline(files, version, path):
    data = {APP_DIR + name: body for name, body in files.items()}
    data[PKG_INFO] = json.dumps({'id': APP_ID, 'version': version, 'app': APP_ID}).encode()
    control = (
        f'Package: {APP_ID}\nVersion: {version}\nSection: misc\nPriority: optional\n'
        f'Architecture: all\nInstalled-Size: {sum(map(len, data.values()))}\n'
        'Maintainer: Meridian TV\nDescription: Meridian TV for LG webOS\n'
        'webOS-Package-Format-Version: 2\nwebOS-Packager-Version: 0.2.0\n'
    )
    with path.open('wb') as archive:
        archive.write(b'!<arch>\n')
        for name, body in [('debian-binary', b'2.0\n'),
                           ('control.tar.gz', tar_bytes({'control': control.encode()})),
                           ('data.tar.gz', tar_bytes(data))]:
            header = f'{name:<16}{0:<12}{0:<6}{0:<6}100644  {len(body):<10}`\n'
            archive.write(header.encode('ascii') + body)
            if len(body) % 2:
                archive.write(b'\n')


def ar_parts(path):
    with path.open('rb') as stream:
        require(stream.read(8) == b'!<arch>\n', 'Expected ar file')
        for expected in ('debian-binary', 'control.tar.gz', 'data.tar.gz'):
            header = stream.read(60)
            require(header[58:] == b'`\n' and header[:16].decode().strip().rstrip('/') == expected,
                    f'Invalid archive member, expected {expected}')
            size = int(header[48:58])
            body = stream.read(size)
            require(len(body) == size, f'Truncated {expected}')
            if size % 2:
                require(stream.read(1) == b'\n', 'Invalid ar alignment')
            yield body
        require(not stream.read(1), 'Unexpected archive member')


def untar(blob):
    with tarfile.open(fileobj=io.BytesIO(blob), mode='r:gz') as tar:
        files = {}
        for member in tar:
            name = PurePosixPath(member.name)
            require(not name.is_absolute() and '..' not in name.parts, f'Invalid path {name}')
            if member.isdir():
                continue
            require(member.isfile() and str(name) not in files, f'Invalid entry {name}')
            files[str(name)] = tar.extractfile(member).read()
        return files


def verify(path):
    debian, control, data = ar_parts(path)
    require(debian == b'2.0\n', 'Unexpected Debian package format')
    fields = dict(line.split(': ', 1) for line in untar(control)['control'].decode().splitlines() if line)
    files = untar(data)
    version = validate({key[len(APP_DIR):]: val for key, val in files.items() if key.startswith(APP_DIR)})
    pkg = json.loads(files[PKG_INFO])
    require(fields['Package'] == pkg['id'] == pkg['app'] == APP_ID and
            fields['Version'] == pkg['version'] == version, 'Package and app identities disagree')
    require(fields['Architecture'] == 'all' and fields['webOS-Package-Format-Version'] == '2',
            'Unexpected webOS package format')
    print(f'Verified {path.name} ({path.stat().st_size} bytes, {len(files)} files)')


def build(args):
    local = ROOT / 'node_modules/.bin/ares-package'
    ares = local if local.exists() else shutil.which('ares-package')
    require(ares or not args.require_ares, 'Install @webos-tools/cli before running --require-ares')
    source = DIST / 'webos'
    require((source / 'index.html').is_file(), 'Build the TV app in dist/webos first')
    with tempfile.TemporaryDirectory(dir=DIST) as tmp:
        app = Path(tmp) / 'app'
        shutil.copytree(source, app)
        sdk = ROOT / 'node_modules/webostvjs'
        if (sdk / 'webOSTV.js').is_file():
            shutil.copyfile(sdk / 'webOSTV.js', app / 'webOSTV.js')
            shutil.copyfile(sdk / 'LICENSE', app / 'webOSTV-LICENSE.txt')
        else:
            require(not args.require_ares, 'Install webostvjs for release builds')
            print('Using the development Back bridge without the full webOS SDK')
        files = {f.relative_to(app).as_posix(): f.read_bytes() for f in app.rglob('*') if f.is_file()}
        version = validate(files)
        output = Path(tmp) / f'{APP_ID}_{version}_all.ipk'
        if ares and not args.offline:
            subprocess.run([ares, '--no-minify', '--outdir', tmp, app], check=True)
        else:
            print('Using the offline packager. Validate installation on the target TV.')
            package_offline(files, version, output)
        verify(output)
        output.replace(DIST / output.name)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument('--offline', action='store_true', help='Force the Python packager')
    mode.add_argument('--require-ares', action='store_true', help='Require LG CLI and SDK')
    mode.add_argument('--verify', type=Path, help='Validate a previously built IPK')
    args = parser.parse_args()
    try:
        if args.verify:
            verify(args.verify)
        else:
            build(args)
    except (OSError, KeyError, ValueError, EOFError, tarfile.TarError, subprocess.CalledProcessError) as error:
        parser.exit(1, f'IPK error: {error}\n')
