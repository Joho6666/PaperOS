const fs = require("node:fs");
const vm = require("node:vm");
const assert = require("node:assert/strict");
const store = new Map();
globalThis.localStorage = {
  getItem: k => store.has(k) ? store.get(k) : null,
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: k => store.delete(k)
};
const sent = []; let created = 0, dispatched = 0;
globalThis.cindy = {
  send: msg => sent.push(msg),
  tasks: {
    create: async ({title}) => ({taskId:"task-"+(++created), revision:1, title}),
    send: async () => ({runId:"run-"+(++dispatched), status:"queued"}),
    getRun: async () => ({status:"completed", outputMessageId:"out-1"}),
    readMessages: async () => ({items:[{id:"out-1", content:JSON.stringify(["因此，结果重要[1]。"])}], nextCursor:null})
  }
};
globalThis.PaperOSCore = require("../paperos-core.js");
globalThis.P3_REVERSE_INTEL = JSON.parse(fs.readFileSync(__dirname + "/../reverse-kb/lyu-reverse-intel.json", "utf8"));
vm.runInThisContext(fs.readFileSync(__dirname + "/../paperos-runtime-extra.js", "utf8"));
assert.ok(globalThis.PaperOS3.hasTool("refine_document"));
(async () => {
  await globalThis.PaperOS3.handleTool({callId:"c1", tool:"refine_document", args:{text:"综上所述，结果非常重要[1]。"}});
  let r = sent.pop(); assert.equal(r.ok, true); assert.ok(r.result.revised.includes("[1]"));
  await globalThis.PaperOS3.handleTool({callId:"c2", tool:"create_articles", args:{titles:["题目A","题目B"], variants:1}});
  r = sent.pop(); assert.equal(r.result.drafts.length, 2);
  await globalThis.PaperOS3.handleTool({callId:"c3", tool:"manage_templates", args:{action:"save", name:"测试模板", type:"taskbook", content:"一、题目"}});
  r = sent.pop(); assert.ok(r.result.templates.length >= 10);
  await globalThis.PaperOS3.handleTool({callId:"c4", tool:"manage_templates", args:{action:"list"}});
  r = sent.pop(); assert.ok(r.result.templates.length >= 10);
  await globalThis.PaperOS3.handleTool({callId:"c5", tool:"usage_summary", args:{}});
  r = sent.pop(); assert.ok(r.result.totalEvents >= 2);
  const start = await globalThis.PaperOS3.handleAction({op:"p3RefineStart", paragraphs:["综上所述，结果非常重要[1]。"]});
  assert.ok(start.jobId);
  const same = await globalThis.PaperOS3.handleAction({op:"p3RefineStart", requestKey:"req-same", paragraphs:["综上所述，结果非常重要[1]。"]});
  assert.ok(same.jobId);
  const again = await globalThis.PaperOS3.handleAction({op:"p3RefineStart", requestKey:"req-same", paragraphs:["综上所述，结果非常重要[1]。"]});
  assert.equal(again.jobId, same.jobId);
  assert.equal(created, 2); assert.equal(dispatched, 2);
  const creator = await globalThis.PaperOS3.handleAction({op:"p3CreatorStart", requestKey:"creator-req", titles:["题目A"], length:600});
  assert.ok(creator.jobId && creator.jobId !== same.jobId);
  const poll = await globalThis.PaperOS3.handleAction({op:"p3RefinePoll", jobId:start.jobId});
  assert.equal(poll.status, "completed");
  assert.ok(Array.isArray(poll.revised));
  await globalThis.PaperOS3.handleTool({callId:"c6", tool:"reverse_reference", args:{query:"改写", limit:5}});
  r = sent.pop(); assert.ok(r.ok); assert.ok(r.result.modules.length >= 1 || r.result.apis.length >= 1);
  await globalThis.PaperOS3.handleTool({callId:"c7", tool:"reverse_reference", args:{query:"第四轮任务状态", limit:5}});
  r = sent.pop(); assert.ok(r.ok); assert.equal(r.result.round4.confirmed.taskLifecycle.statusCodes.SUCCESS, 1);
  const pollAgain=()=>PaperOS3.handleAction({op:'p3RefinePoll',jobId:start.jobId});
  cindy.tasks.readMessages=async()=>({items:[{id:'old',content:'["此前回复"]'}]});
  await assert.rejects(pollAgain,/完整回复/);
  cindy.tasks.getRun=async()=>({status:'completed',preview:{text:'仅进度'}});
  await assert.rejects(pollAgain,/最终消息/);
  cindy.tasks.getRun=async()=>({status:'completed',outputMessageId:'final'});
  for(const content of ['[]','[""]','["一","二"]','消息未完成']){
    cindy.tasks.readMessages=async()=>({items:[{id:'final',content}]});
    await assert.rejects(pollAgain,/段落/);
  }
  cindy.tasks.readMessages=async({after})=>after?{items:[{id:'final',content:'["正确结果"]'}]}:{items:[],nextCursor:'next'};
  assert.deepEqual((await pollAgain()).revised,['正确结果']);
  cindy.tasks.readMessages=async()=>({items:[{id:'final',content:'[{}]'}]});
  await assert.rejects(()=>PaperOS3.handleAction({op:'p3CreatorPoll',jobId:creator.jobId}),/正文/);
  for(const [tool,args] of [['refine_document',{text:' '}],['create_articles',{titles:[' ']}]]){
    await PaperOS3.handleTool({tool,args});assert.equal(sent.pop().ok,false);
  }
  await PaperOS3.handleTool({tool:'usage_summary',args:{project:'未使用的项目'}});
  const empty=sent.pop().result;
  assert.deepEqual([empty.refineJobs,empty.creatorJobs,empty.totalEvents],[0,0,0]);
  console.log("runtime-extra tests: OK");
})().catch(e => { console.error(e); process.exit(1); });

