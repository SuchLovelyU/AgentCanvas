from pathlib import Path
root=Path(__file__).resolve().parents[1]
src=root/'design/prototype'
(root/'outputs'/'AgentCanvas-UI.html').write_text('\n'.join((src/f).read_text('utf-8-sig') for f in ('studio.html','records.html','glass.html')),encoding='utf8')
