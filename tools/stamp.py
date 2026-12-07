"""Cache-busting: stamp every local CSS/JS link and import with ?v=<timestamp>,
so browsers fetch fresh files after each deploy (GitHub Pages caches ~10 min).
Run before every commit: python3 tools/stamp.py"""
import re, time, pathlib
root = pathlib.Path(__file__).resolve().parent.parent
v = time.strftime('%Y%m%d%H%M%S')
pat_html = re.compile(r'((?:href|src)="(?:css|js)/[^"?]+\.(?:css|js))(?:\?v=\d+)?"')
pat_js = re.compile(r"""((?:from|import)\s*\(?\s*['"]\.{1,2}/[^'"?]+\.js)(?:\?v=\d+)?(['"])""")
idx = root / 'index.html'
idx.write_text(pat_html.sub(lambda m: f'{m.group(1)}?v={v}"', idx.read_text()))
for f in (root / 'js').rglob('*.js'):
    s = f.read_text()
    f.write_text(pat_js.sub(lambda m: f'{m.group(1)}?v={v}{m.group(2)}', s))
print('stamped', v)
