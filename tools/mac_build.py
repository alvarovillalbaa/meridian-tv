"""Reproduce the standalone demonstration IPK without Node or a network."""
import hashlib
import json
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

from ipk import ROOT, DIST

JSC = '/System/Library/Frameworks/JavaScriptCore.framework/Versions/A/Helpers/jsc'
COMPILER = ROOT / '.cache/typescript-5.6.3.js'
EXPECTED = 'f316520790d4db220a10d890c5f85310e26a1bd3c104b8d3b5eb62ba0491651b'


def main():
    if not COMPILER.is_file() or hashlib.sha256(COMPILER.read_bytes()).hexdigest() != EXPECTED:
        sys.exit('Expected microsoft/TypeScript v5.6.3 lib/typescript.js in ' + str(COMPILER))
    files = [str(p.relative_to(ROOT)) for base in ['apps/tv/src', 'packages', 'services/feeds', 'docs/examples']
             for p in (ROOT / base).rglob('*') if p.suffix in ('.ts', '.json') and 'node_modules' not in p.parts]
    DIST.mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory(dir=DIST) as tmp:
        target = Path(tmp) / 'webos'
        shutil.copytree(ROOT / 'apps/tv/public', target)
        html = (ROOT / 'apps/tv/index.html').read_text()
        (target / 'index.html').write_text(html.replace('type="module" src="./src/main.ts"', 'defer src="./app.js"'))
        with (target / 'app.js').open('wb') as bundle:
            subprocess.run([JSC, COMPILER, 'tools/mac-build.js', '--', json.dumps(files)],
                           cwd=ROOT, stdout=bundle, check=True)
        if (DIST / 'webos').exists():
            (DIST / 'webos').rename(Path(tmp) / 'previous')
        target.rename(DIST / 'webos')
    subprocess.run([sys.executable, '-B', 'tools/ipk.py', '--offline'], cwd=ROOT, check=True)


if __name__ == '__main__':
    main()
