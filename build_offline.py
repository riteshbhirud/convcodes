"""Build site_offline/: a copy of site/ that needs no network.

Each CDN script tag listed in LIBS is replaced by the vendored copy in vendor/, after checking that the
vendored file matches the integrity hash used on the CDN tag. Usage: python3 build_offline.py
"""
import base64, hashlib, os, re, shutil, sys

ROOT = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(ROOT, 'site')
DST = os.path.join(ROOT, 'site_offline')
LIBS = [
    ('plotly-2.3.1.min.js', 'https://cdn.plot.ly/plotly-2.3.1.min.js',
     'sha384-fMkoetP9HZmkz0eGeXFhvE5odTAs2qpzhnVsTVKgymIfX3vMB1AN2bJPdI8FD2So'),
    ('d3-7.9.0.min.js', 'https://cdn.jsdelivr.net/npm/d3@7.9.0/dist/d3.min.js',
     'sha384-CjloA8y00+1SDAUkjs099PVfnY2KmDC2BZnws9kh8D/lX1s46w6EPhpXdqMfjK6i'),
]

for fn, url, sri in LIBS:
    data = open(os.path.join(ROOT, 'vendor', fn), 'rb').read()
    got = 'sha384-' + base64.b64encode(hashlib.sha384(data).digest()).decode()
    if got != sri:
        sys.exit('vendored %s does not match the integrity hash: %s' % (fn, got))

if os.path.exists(DST):
    shutil.rmtree(DST)
shutil.copytree(SRC, DST)
os.makedirs(os.path.join(DST, 'vendor'), exist_ok=True)
changed = []
for fn, url, sri in LIBS:
    shutil.copy2(os.path.join(ROOT, 'vendor', fn), os.path.join(DST, 'vendor', fn))
    tag = re.compile(r'<script src="' + re.escape(url) + r'"[^>]*></script>')
    for dirpath, _, files in os.walk(DST):
        for f in files:
            if not f.endswith('.html'):
                continue
            p = os.path.join(dirpath, f)
            s = open(p, encoding='utf-8').read()
            if not tag.search(s):
                continue
            rel = os.path.relpath(os.path.join(DST, 'vendor', fn), dirpath).replace(os.sep, '/')
            s = tag.sub('<script src="%s" charset="utf-8"></script>' % rel, s)
            open(p, 'w', encoding='utf-8').write(s)
            changed.append('%s:%s' % (fn, os.path.relpath(p, DST)))
left = []
for d, _, fs in os.walk(DST):
    for f in fs:
        if f.endswith('.html'):
            s = open(os.path.join(d, f), encoding='utf-8').read()
            if re.search(r'<script src="https?://', s):
                left.append(os.path.relpath(os.path.join(d, f), DST))
print('vendored hashes OK; replaced:', ', '.join(sorted(changed)))
if left:
    sys.exit('CDN script tags left in: %s' % left)
