from pathlib import Path
from bs4 import BeautifulSoup
from markdown import markdown
from html import escape
import re,json
root=Path(__file__).resolve().parents[1];out=root/'outputs';parts=[];toc=[];sources=[]
for i,(key,name) in enumerate([('PRD','产品总纲'),('MVP','首版规格与验收')]):
 s=(root/'docs/product'/f'AgentCanvas-{key}.md').read_text('utf-8-sig');sources.append(s)
 doc=BeautifulSoup(markdown(s,extensions=['tables','fenced_code']),'html.parser')
 toc.append(f'<a class="part" href="#{key}">{name}</a>');doc.h1['id']=key
 for j,h in enumerate(doc.select('h2')):
  h['id']=f'{key}{j}';toc.append(f'<a href="#{key}{j}">{escape(h.text)}</a>')
 for a in doc.select('a'):a['href']='#'+a['href'].split('-')[1][:-3]
 for table in doc.select('table'):
  assert len(set(len(r.select('td,th')) for r in table.select('tr')))==1
  table.wrap(doc.new_tag('div',attrs={'class':'table'}))
 parts.append(str(doc))
assert len(re.findall(r'^\| T\d{2}',sources[1],re.M))==21
json.loads(re.search(r'```json\s*([\s\S]+?)```',sources[1]).group(1))
html='''<!doctype html><html lang=zh-CN><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><title>AgentCanvas 需求文档</title><style>
*{box-sizing:border-box}body{margin:0;color:#212832;font:15px/1.85 'Segoe UI','Microsoft YaHei',sans-serif;--nav:276px;--accent:#4457bd}aside{position:fixed;width:var(--nav);height:100vh;overflow:auto;background:#f6f7fa;padding:25px 18px;border-right:1px solid #e6e8ed}nav a{display:block;padding:4px 10px;color:#596270;font-size:13px;border-radius:7px;text-decoration:none}a{color:var(--accent);text-underline-offset:4px}nav .part{color:#182239;font-weight:bold;margin-top:15px;font-size:14px}nav a:hover,.on{background:#e6eafb;color:var(--accent)}strong{color:#192337}aside b{font:650 21px 'Segoe UI';letter-spacing:-.6px;padding:0 10px}aside b span{color:var(--accent)}main{margin-left:var(--nav)}article{max-width:1040px;margin:auto;padding:5px 5vw 100px}header{position:sticky;top:0;background:#fffffff5;display:flex;align-items:center;gap:12px;padding:10px 4vw;border-bottom:1px solid #e6e8ed;font-size:13px;color:#697085}button{color:#3448a4;font:inherit;padding:6px 12px;background:#eff2ff;border:none;border-radius:7px;cursor:pointer}#menu{display:none}h1,h2{scroll-margin-top:80px;line-height:1.4;letter-spacing:-.6px}h1{font-size:32px;margin:40px 0 7px}h1+p{font-size:13px;color:#687284;margin-top:0}h2{margin:45px 0 15px;border-top:1px solid #e5e9f1;padding-top:24px;font-size:23px;color:#172e52}h3{font-size:18px;margin-top:28px}blockquote{margin:16px 0;padding:2px 20px;border-left:3px solid #7483d4;background:#f6f7fe}pre,code{font:14px/1.75 Consolas,'Microsoft YaHei',monospace;background:#f4f6fa;padding:2px 4px;border-radius:5px}pre{overflow:auto;padding:18px}pre code{padding:0}table{border-collapse:collapse;font-size:14px;width:100%;min-width:560px}th,td{text-align:left;padding:10px 12px;vertical-align:top;border-bottom:1px solid #e6e9f0}th{background:#eef1f8;color:#243555}td:first-child{width:22%;font-weight:500}tr:nth-child(even){background:#fafbfd}li{margin:7px 0}.table{overflow:auto}#MVP{margin-top:95px}textarea{width:100%;height:170px} @media(max-width:880px){aside{display:none;z-index:5;top:56px;height:calc(100vh - 56px)}aside.open,#menu{display:block}main{margin:0}h1{font-size:24px}h2{font-size:20px}header span{display:none}article{padding:6px 16px 80px}}@media print{aside,header{display:none}main{margin:0}article{padding:0}h1,h2,h3{break-after:avoid}tr{break-inside:avoid}#MVP{break-before:page}pre{white-space:pre-wrap}}
</style><aside><b>Agent<span>Canvas</span></b><nav>'''+''.join(toc)+'''</nav></aside><main><header><button id=menu>目录</button><span>产品需求文档　/　修订 0.2</span><i style="flex:1"></i><button id=copy>复制新对话背景</button><button onclick="print()">打印</button></header><article><textarea hidden id=source readonly>'''+escape(sources[0].split('## 02')[0])+'''</textarea>'''+''.join(parts)+'''</article></main><script>
const get=s=>document.querySelector(s),links=[...document.querySelectorAll('nav a')],sections=links.map(a=>get(a.hash));function mark(){let n=sections.findLastIndex(h=>h.getBoundingClientRect().top<115);links.forEach((a,i)=>a.classList.toggle('on',i===Math.max(n,0)))}mark();window.onscroll=mark;get('#menu').onclick=()=>get('aside').classList.toggle('open');get('nav').onclick=()=>get('aside').classList.remove('open');get('#copy').onclick=async e=>{let s=get('#source');try{await navigator.clipboard.writeText(s.value);e.target.textContent='已复制背景'}catch{ s.hidden=false;s.select();s.scrollIntoView({block:'center'});e.target.textContent='已选中，请手动复制'}setTimeout(()=>e.target.textContent='复制新对话背景',2000)}
</script></html>'''
page=out/'AgentCanvas-Reader.html';page.write_text(html,encoding='utf-8');print(len(toc),len(html))

