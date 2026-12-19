from pathlib import Path
import sys,json,shutil,tempfile,hashlib
sys.path.insert(0,sys.argv[1]);import chapters
src=Path(sys.argv[1]);orig=json.loads((src/'example.json').read_text(encoding='utf-8'))[0];d=orig.copy();sections=d.pop('sections');d['chapters']=[dict(heading=x['heading'],evidence=True) for x in sections]
with tempfile.TemporaryDirectory() as tmp:
 root=Path(tmp);(root/'资料').mkdir();shutil.copyfile(src/'example.json',root/'资料/example.json');(root/'outline.json').write_text(json.dumps(d,ensure_ascii=False), encoding='utf-8');sources=[dict(path=str(p.relative_to(root)),sha256=hashlib.sha256(p.read_bytes()).hexdigest()) for p in (root/'资料').glob('*')]
 for i,ch in enumerate(sections,1):(root/('%02d.json'%i)).write_text(json.dumps(dict(ch,sources=sources),ensure_ascii=False), encoding='utf-8')
 out=root/'draft.json';status=chapters.assemble(root,out);print(status['issues'],status['retry']);assert json.loads(out.read_text(encoding='utf-8'))==[orig];print('Installed skill: restored',len(sections),'chapters with exact content, tables, slide notes and references')
