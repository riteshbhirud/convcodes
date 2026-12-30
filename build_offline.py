"""Build site_offline/: a copy of site/ that needs no network.

The CDN script tag for Plotly 2.3.1 is replaced by vendor/plotly-2.3.1.min.js, after checking that the
vendored file matches the integrity hash used on the CDN tag. Usage: python3 build_offline.py
"""
import base64, hashlib, os, re, shutil, sys

ROOT = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(ROOT, 'site')
DST = os.path.join(ROOT, 'site_offline')
VENDOR = os.path.join(ROOT, 'vendor', 'plotly-2.3.1.min.js')
SRI = 'sha384-fMkoetP9HZmkz0eGeXFhvE5odTAs2qpzhnVsTVKgymIfX3vMB1AN2bJPdI8FD2So'
TAG = re.compile(r'<script src="https://cdn\.plot\.ly/plotly-2\.3\.1\.min\.js"[^>]*></script>')

data = open(VENDOR, 'rb').read()
got = 'sha384-' + base64.b64encode(hashlib.sha384(data).digest()).decode()
if got != SRI:
    sys.exit('vendored Plotly does not match the integrity hash: %s' % got)

if os.path.exists(DST):
    shutil.rmtree(DST)
shutil.copytree(SRC, DST)
os.makedirs(os.path.join(DST, 'vendor'), exist_ok=True)
shutil.copy2(VENDOR, os.path.join(DST, 'vendor', 'plotly-2.3.1.min.js'))

changed = []
for dirpath, _, files in os.walk(DST):
    for fn in files:
        if not fn.endswith('.html'):
            continue
        p = os.path.join(dirpath, fn)
        s = open(p, encoding='utf-8').read()
        if not TAG.search(s):
            continue
        rel = os.path.relpath(os.path.join(DST, 'vendor', 'plotly-2.3.1.min.js'), dirpath).replace(os.sep, '/')
        s = TAG.sub('<script src="%s" charset="utf-8"></script>' % rel, s)
        open(p, 'w', encoding='utf-8').write(s)
        changed.append(os.path.relpath(p, DST))
left = [os.path.relpath(os.path.join(d, f), DST) for d, _, fs in os.walk(DST) for f in fs
        if f.endswith('.html') and 'cdn.plot.ly/plotly' in open(os.path.join(d, f), encoding='utf-8').read()
        and '<script src="https://cdn.plot.ly' in open(os.path.join(d, f), encoding='utf-8').read()]
print('vendored Plotly hash OK; script tag replaced in:', ', '.join(sorted(changed)))
if left:
    sys.exit('CDN script tags left in: %s' % left)
