from pathlib import Path
from playwright.sync_api import sync_playwright
with sync_playwright() as pw:
 b=pw.chromium.launch(channel='chrome',headless=True)
 for theme in ['light','dark']:
  p=b.new_page(color_scheme=theme,viewport={'width':340,'height':820});p.set_default_timeout(2500);errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
  p.goto((Path(__file__).resolve().parents[1]/'joho-research/research.html').as_uri());assert not errors,errors
  def submit(k,**v):
   for a,x in v.items():p.fill('#'+a,x)
   p.click('#'+k+'Form button')
  p.click('#guide summary')
  assert p.locator('#guidePick option').count()==121
  for key in p.evaluate('Object.keys(researchGuides)'):
   p.select_option('#guidePick',key)
   assert p.locator('#guideBody details a').count()==2
   assert p.locator('#guideBody details').count()==3
   assert p.evaluate('k=>document.getElementById("guideBody").textContent.includes(researchGuides[k].skill)',key)
   assert p.locator('#guideBody article').count()==6 and key in p.inner_text('#guideBody')
  p.fill('#majorSearch','080202');p.click('#majorResults button:first-child')
  assert '共用指南' in p.inner_text('#guideBody') and p.input_value('#guidePick')=='机械工程'
  p.fill('#majorSearch','0502107TK');p.click('#majorResults button:first-child')
  assert '语言智能' in p.inner_text('#guideBody') and p.input_value('#guidePick')=='语言学'
  p.fill('#majorSearch','');assert '883' in p.inner_text('#majorSummary')
  submit('project',title='A',discipline='软件工程')
  assert p.input_value('#guidePick')=='软件工程' and '用例' in p.inner_text('#guideBody')
  p.select_option('#guidePick','法学');assert p.input_value('#discipline')=='软件工程'
  p.click('#guide summary')
  submit('source',sourceTitle='测试卡',doi='https://example.org');submit('outline',chapter='章',claim='论点',evidence='证据');submit('data',varName='x',definition='单位',coding='整数',dataSource='记录')
  def bind(content):
   import hashlib
   p.set_input_files('#draftFile',{'name':'draft.txt','mimeType':'text/plain','buffer':content})
   p.click('#draftForm button');p.wait_for_function('sha=>current.draft?.sha256===sha',arg=hashlib.sha256(content).hexdigest())
  bind(b'ui-fixture-one')
  p.click('#format');p.click('#check');assert '尚未核对原文' in p.inner_text('#review')
  for t in ['similarity','aigc']:
   p.select_option('#reportType',t);submit('report',reportDate='2026-01-01',provider='UI fixture',reportUrl='local-fixture')
  for k,v in [('authors','测试'),('year','2024'),('reviewEvidence','界面测试专用')]:p.fill('[data-field='+k+']',v)
  p.click('#review button');assert not p.evaluate("assess(db,'A').ready")
  boxes=p.locator('#review input[type=checkbox]')
  for i in range(boxes.count()):boxes.nth(i).click()
  assert p.evaluate("assess(db,'A').ready"),p.inner_text('#review')
  bind(b'ui-fixture-one');assert p.evaluate("assess(db,'A').ready")
  bind(b'ui-fixture-two');assert not p.evaluate("assess(db,'A').ready")
  assert p.inner_text('#reports').count('其他版本')==2 and p.evaluate('db.reports.length===2')
  assert p.evaluate('db.formats[0].done.length===0 && db.checks[0].done.length===0')
  p.click('#review button');assert not p.evaluate("assess(db,'A').ready")
  submit('project',title='B');assert p.evaluate("assess(db,'B').counts.sources===1")
  p.click('#new');submit('project',title='C');assert p.evaluate("assess(db,'C').counts.sources===0")
  assert p.input_value('#guidePick')==''
  p.reload();p.click('#projects button:has-text("B")');assert p.evaluate("assess(db,'B').counts.formatChecks===1 && current.history.length===1 && current.draft.fileName==='draft.txt'")
  assert p.input_value('#guidePick')=='软件工程'
  submit('browser',browserPlatform='UI fixture',browserFileName='draft.txt')
  p.evaluate("() => {const q=db.browserTasks[0];q.plan={fileName:q.fileName};checkpoint(q,'planned');save()}")
  panel=p.locator('#browserTasks')
  panel.get_by_text('暂停，等待登录').click()
  p.reload();p.click('#projects button:has-text("B")')
  assert '等待登录或验证码' in panel.inner_text()
  panel.get_by_text('恢复提交前核对').click()
  assert p.evaluate("stageOf(db.browserTasks[0])==='planned'")
  p.evaluate("() => {const q=db.browserTasks[0];checkpoint(q,'sending');save()}")
  panel.get_by_text('标记执行中断').click()
  reset=panel.get_by_text('退回待准备，不自动提交');assert reset.is_disabled()
  panel.locator('input[type=checkbox]').check();reset.click()
  assert p.evaluate("stageOf(db.browserTasks[0])==='queued' && !db.browserTasks[0].plan")
  p.evaluate("() => {const q=db.browserTasks[0];checkpoint(q,'uncertain');save()}")
  panel.get_by_placeholder('已受理的平台任务号').fill('fixture-id')
  panel.get_by_text('登记已受理任务号').click()
  assert '平台任务号 fixture-id' in panel.inner_text() and panel.locator('button').count()==0
  p.click('#new');submit('project',title='policy-test')
  p.click('#policy summary');assert p.locator('#catalog article').count()==7
  assert '朱雀' not in p.locator('#similarityPlatform').text_content()
  p.select_option('#similarityPlatform','PaperYY');p.fill('#similarityLimit','20')
  p.select_option('#aigcPlatform','朱雀');p.fill('#aigcLimit','15');p.click('#policyForm button')
  bind(b'policy-one')
  for t,provider,score in [('similarity','PaperYY','20'),('aigc','朱雀','14.99')]:
   p.select_option('#reportType',t);submit('report',reportDate='2026-01-01',provider=provider,reportUrl='test-only-'+t,score=score)
  assert p.inner_text('#verdicts').count('待核对原报告')==2
  if not p.evaluate("document.getElementById('review').open"):p.click('#review summary')
  for i in range(2):p.locator('#review input[type=checkbox]').nth(i).check()
  assert 'PaperYY · 查重 · 需要修改' in p.inner_text('#verdicts')
  assert '朱雀 · AIGC · 低于上限' in p.inner_text('#verdicts')
  assert p.evaluate("assess(db,current.title).issues.some(v=>v.includes('需要修改'))")
  bind(b'policy-two');bind(b'policy-two')
  assert p.evaluate("db.browserTasks.filter(q=>q.project===current.title&&q.recheckOf&&q.reportType==='similarity').length===1")
  assert p.evaluate("db.browserTasks.filter(q=>q.project===current.title).length===1")
  assert p.inner_text('#verdicts').count('待检测')==2
  p.select_option('#reportType','similarity');submit('report',reportDate='2026-01-02',provider='PaperYY',reportUrl='no-score')
  p.locator('#review input[type=checkbox]').first.check()
  assert '缺少可比比例' in p.inner_text('#verdicts')
  assert not errors,errors
  print(theme,'PASS inclusive limits, missing score, selective retest,', 'PASS recovery, reset guard, platform ID, 120 guides, aliases, preview, review, rollback, rename, isolation, reload');p.close()
 b.close()
