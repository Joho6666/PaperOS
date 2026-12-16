#!/usr/bin/env python3
import subprocess, json, os
base=os.path.dirname(os.path.abspath(__file__))
base_path=os.path.join(base,"main.base.js")
src=open(base_path,encoding="utf-8").read() if os.path.exists(base_path) else subprocess.check_output(["git","show","HEAD:paperos/main.js"],text=True)
a="cindy.onHostMessage(async m=>{if(m.type!=='tool-call')return;if(researchTools.has(m.tool))return runResearch(m);try{"
b="async function action(m){if(m.op==='zotero')"
a2="cindy.onHostMessage(async m=>{if(m.type!=='tool-call')return;if(m.tool==='orchbee_review'){try{return reply(m,await paperReview(m.args,m.callId))}catch(e){return cindy.send({type:'tool-result',callId:m.callId,ok:false,errorCode:'REVIEW_FAILED',message:e.message})}}if(globalThis.PaperOS3&&globalThis.PaperOS3.hasTool(m.tool))return globalThis.PaperOS3.handleTool(m);if(researchTools.has(m.tool))return runResearch(m);try{"
b2="async function action(m){if(m.op==='orchbeeReview')return paperReview(m.args);if(globalThis.PaperOS3&&globalThis.PaperOS3.isAction(m.op))return globalThis.PaperOS3.handleAction(m);if(m.op==='zotero')"
assert src.count(a)==1 and src.count(b)==1
src=src.replace(a,a2).replace(b,b2)
intel=json.load(open(os.path.join(base,"reverse-kb","lyu-reverse-intel.json"),encoding="utf-8"))
core=open(os.path.join(base,"paperos-core.js"),encoding="utf-8").read()
extra=open(os.path.join(base,"paperos-runtime-extra.js"),encoding="utf-8").read()
prefix="globalThis.P3_REVERSE_INTEL = "+json.dumps(intel,ensure_ascii=False)+";\n"
open(os.path.join(base,"main.js"),"w",encoding="utf-8").write(src.rstrip()+"\n"+prefix+core.rstrip()+"\n"+extra.rstrip()+"\n"+open(os.path.join(base,"review-bridge.js"),encoding="utf-8").read().rstrip()+"\n")
print("rebuilt main.js")

