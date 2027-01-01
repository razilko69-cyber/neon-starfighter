"""Bundle the local ES modules into one offline HTML file using an import map."""
import base64
import json
from pathlib import Path
import re
import sys

root = Path(__file__).resolve().parents[1]
output = Path(sys.argv[1]) if len(sys.argv) > 1 else root / 'dist' / 'neon-starfighter.html'
output.parent.mkdir(parents=True, exist_ok=True)
imports = {}
for path in sorted((root / 'src').glob('*.js')):
    source = path.read_text(encoding='utf-8')
    source = re.sub(r"""from (['"])\./""", r'from \1neon/', source)
    data = base64.b64encode(source.encode()).decode()
    imports['neon/' + path.name] = 'data:text/javascript;base64,' + data

page = (root / 'index.html').read_text(encoding='utf-8')
style = (root / 'style.css').read_text(encoding='utf-8')
license_text = (root / 'LICENSE').read_text(encoding='utf-8')
page = page.replace('<link rel="stylesheet" href="style.css" />', f'<style>{style}</style>')
page = re.sub(r'<script>.*?</script>', '', page, flags=re.S)
loader = f"""<!-- {license_text} -->
  <script type="importmap">{json.dumps({'imports': imports})}</script>
  <script type="module">import 'neon/main.js';</script>"""
page = re.sub(r'<script type="module">.*?</script>', lambda _: loader, page, flags=re.S)
page = page.replace('<head>', '<head>\n  <meta name="neon-offline" content="true">')
output.write_text(page, encoding='utf-8')
