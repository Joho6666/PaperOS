#!/usr/bin/env python3
import subprocess, json, os
base=os.path.dirname(os.path.abspath(__file__))
base_path=os.path.join(base,"main.base.js")
src=open(base_path,encoding="utf-8").read() if os.path.exists(base_path) else subprocess.check_output(["git","show","HEAD:paperos/main.js"],text=True)
a="cindy.onHostMessage(async m=>{if(m.type!=='tool-call')return;if(researchTools.has(m.tool))return runResearch(m);try{"
b="async function action(m){if(m.op==='zotero')"
a2="cindy.onHostMessage(async m=>{if(m.type!=='tool-call')return;if(m.tool==='orchbee_review'){try{return reply(m,await paperReview(m.args,m.callId))}catch(e){return cindy.send({type:'tool-result',callId:m.callId,ok:false,errorCode:'REVIEW_FAILED',message:e.message})}}if(m.tool==='paper_layout_acceptance'){try{return reply(m,await paperLayout(m.args,m.callId))}catch(e){return cindy.send({type:'tool-result',callId:m.callId,ok:false,errorCode:'LAYOUT_FAILED',message:e.message})}}if(globalThis.PaperOS3&&globalThis.PaperOS3.hasTool(m.tool))return globalThis.PaperOS3.handleTool(m);if(researchTools.has(m.tool))return runResearch(m);try{"
b2="async function action(m){if(m.op==='orchbeeReview')return paperReview(m.args);if(globalThis.PaperOS3&&globalThis.PaperOS3.isAction(m.op))return globalThis.PaperOS3.handleAction(m);if(m.op==='zotero')"
assert src.count(a)==1 and src.count(b)==1
src=open(os.path.join(base,'experience.js'),encoding='utf-8').read()+"\n"+src
src=src.replace(a,a2).replace(b,b2)
src=src.replace("if(m.type!=='tool-call')return;", """if(m.type!=='tool-call')return;try{if(m.tool==='project_history')return await reply(m,await archive.history(m.args,m));await archive.start()}catch(e){return cindy.send({type:'tool-result',callId:m.callId,ok:false,errorCode:'ARCHIVE_FAILED',message:e.message})}""")
assert src.count('async function action(m){')==1
src=src.replace('async function action(m){',"async function action(m){if(m.op.startsWith('archive'))return archive.action(m);await archive.start();")
src=open(os.path.join(base,'history-core.js')).read()+chr(10)+src
intel=json.load(open(os.path.join(base,"reverse-kb","lyu-reverse-intel.json"),encoding="utf-8"))
with open(os.path.join(base,"paperos-reverse-intel.js"),"w",encoding="utf-8") as web_intel:
    web_intel.write("window.PAPEROS_REVERSE_INTEL = "+json.dumps(intel,ensure_ascii=False,indent=2)+";\n")
core=open(os.path.join(base,"paperos-core.js"),encoding="utf-8").read()
extra=open(os.path.join(base,"paperos-runtime-extra.js"),encoding="utf-8").read()
prefix="globalThis.P3_REVERSE_INTEL = "+json.dumps(intel,ensure_ascii=False)+";\n"
open(os.path.join(base,"main.js"),"w",encoding="utf-8").write(src.rstrip()+"\n"+prefix+core.rstrip()+"\n"+extra.rstrip()+"\n"+open(os.path.join(base,"review-bridge.js"),encoding="utf-8").read().rstrip()+"\n")
print("rebuilt main.js")


path=os.path.join(base,'main.js')
code=open(path,encoding='utf8').read()
anchor="if(m.type!=='tool-call')return;"
assert code.count(anchor)==1
code=code.replace(anchor,anchor+"if(m.tool==='plan_literature_search' && m.args && 'tikhub' in m.args)return paperTikHub({callId:m.callId,args:m.args.jobs?{}:m.args.tikhub});")
open(path,'w',encoding='utf8').write(open(os.path.join(base,'tikhub.js'),encoding='utf8').read()+chr(10)+code)
