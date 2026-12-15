"""Validate and render per-job exemplar case benchmarking cards (案例对标.json / 案例对标.md)."""
import argparse
import json
import re
import sys
from pathlib import Path

VALID_GRADES = ('S', 'A', 'B', 'C')
VALID_FULLTEXT = ('全文', '节选', '摘要', '模板')
VALID_VISIBILITY = ('public', 'private')
VALID_REVIEW_STATUS = ('draft', 'delivered', 'passed', 'advisor_approved')
VALID_CATEGORIES = ('thesis', 'report', 'proposal', 'journal', 'competition')

TASK_MATRIX = {
    '本科开题报告': ('proposal', ('proposal', 'thesis'), '同专业优秀开题报告、相近毕业论文'),
    '毕业论文': ('thesis', ('thesis',), '同层次优秀毕业论文全文'),
    '开题答辩PPT': ('proposal', ('proposal',), '真实开题答辩实稿、学校母版'),
    '毕业答辩PPT': ('thesis', ('thesis',), '优秀毕业设计答辩作品'),
    '课程作业': ('report', ('report',), '同课程高分作业、教师示例'),
    '实训报告': ('report', ('report',), '同专业实训报告及评分标准'),
    '调研报告': ('report', ('report',), '同类型真实调研成果'),
    '外文翻译': ('thesis', ('thesis', 'report'), '学校翻译模板及往届优秀译稿'),
    '工科毕业设计': ('thesis', ('thesis',), '相近实物项目、原理图、程序流程与测试记录'),
}

REPORT_BLOCKED_DOCTYPES = {'本科开题报告', '开题报告', '毕业论文', '工科毕业设计', '开题答辩PPT', '毕业答辩PPT'}


def infer_task_profile(job):
    t = str(job.get('type') or '').strip()
    fmt = str(job.get('format') or '').upper()
    title = str(job.get('title') or '')
    req = str(job.get('requirement') or '')
    all_text = f'{t} {title} {req}'
    is_ppt = 'PPT' in fmt or bool(re.search(r'PPT|幻灯片|演示|答辩课件', t, re.I)) or (
        not t and not re.search(r'WORD|PDF|EXCEL', fmt) and bool(re.search(r'开题答辩|毕业答辩|答辩\s*PPT|汇报\s*PPT', f'{title} {req}', re.I))
    )
    if is_ppt and '开题' in all_text:
        key = '开题答辩PPT'
    elif is_ppt and re.search(r'毕业答辩|毕业设计|毕业论文|学位答辩|毕设答辩|硕士答辩|博士答辩', all_text):
        key = '毕业答辩PPT'
    elif re.search(r'外文翻译|英文翻译|文献翻译', f'{t} {title}'):
        key = '外文翻译'
    elif re.search(r'开题报告|开题申请|开题申报', t) or ('开题' in title and not is_ppt and not re.search(r'实训|调研|作业', t)):
        key = '本科开题报告'
    elif re.search(r'实训报告|实验报告|实习报告|实训总结', f'{t} {title}') and not re.search(r'毕业论文|学位论文', t):
        key = '实训报告'
    elif re.search(r'调研报告|调查报告|社会实践报告|考察报告', f'{t} {title}') and not re.search(r'毕业论文|学位论文', t):
        key = '调研报告'
    elif re.search(r'课程作业|结课作业|课程论文|课程报告|读书报告|案例分析|作业', t) and not re.search(r'毕业论文|学位论文', t):
        key = '课程作业'
    elif re.search(r'工科毕业设计|毕业设计说明书|控制系统|单片机|STM32|FPGA|嵌入式|硬件设计|机械设计', f'{t} {title}', re.I) and re.search(r'毕业|毕设|设计', f'{t} {title}'):
        key = '工科毕业设计'
    elif re.search(r'毕业论文|学位论文|硕士论文|博士论文|本科论文', t):
        key = '毕业论文'
    else:
        key = '课程作业'
    cat, allowed, refs = TASK_MATRIX[key]
    return {'task_type': key, 'category': cat, 'allowed_categories': list(allowed), 'refs': refs}


def validate_case_item(item, profile, current_project=''):
    errors = []
    if not isinstance(item, dict):
        return ['案例记录须为对象']
    title = str(item.get('title') or '').strip()
    if not title:
        errors.append('缺少案例题名 title')
    grade = str(item.get('grade') or '').strip().upper()
    if grade not in VALID_GRADES:
        errors.append('grade 须为 S、A、B 或 C')
    full_text = str(item.get('full_text_available') or item.get('fullTextAvailable') or '').strip()
    if full_text not in VALID_FULLTEXT:
        errors.append('full_text_available 须为 全文、节选、摘要 或 模板')
    award = str(item.get('award_evidence') or item.get('awardEvidence') or '').strip()
    if grade == 'S':
        if not award:
            errors.append('S级案例缺少官方评优或获奖依据 award_evidence')
        if full_text != '全文':
            errors.append('S级案例须为完整可读全文或实稿，不可用摘要/节选/模板冒充')
    if grade == 'A' and full_text == '模板':
        errors.append('A级示范案例须含实质内容，空白模板请归为 C 级')
    vis = str(item.get('visibility') or 'public').strip()
    if vis not in VALID_VISIBILITY:
        errors.append('visibility 须为 public 或 private')
    status = str(item.get('review_status') or item.get('reviewStatus') or ('passed' if vis == 'public' else 'draft')).strip()
    if status not in VALID_REVIEW_STATUS:
        errors.append('review_status 须为 draft/delivered/passed/advisor_approved')
    sanitized = item.get('sanitized') is True
    owner = str(item.get('owner_project') or item.get('ownerProject') or '').strip()
    if vis == 'private':
        if status == 'draft':
            errors.append('普通初稿（draft）严禁作为参考范文使用')
        elif status == 'delivered':
            errors.append('仅「已交付」未确认通过的自有作品不得自动作为优秀范文')
        elif owner and current_project and owner != current_project and not sanitized:
            errors.append('跨项目引用私人历史作品必须已完成脱敏（sanitized=true）')
        elif not current_project and not sanitized:
            errors.append('私人历史作品在未指定原项目时须完成脱敏（sanitized=true）才可复用')
    else:
        src = str(item.get('source_url') or item.get('sourceUrl') or '').strip()
        if not src:
            errors.append('公开案例必须填写可核查来源 source_url')
    cat = str(item.get('category') or '').strip()
    if cat not in VALID_CATEGORIES:
        errors.append('category 须为 thesis/report/proposal/journal/competition')
    elif cat not in profile['allowed_categories']:
        errors.append(f"分类串台：当前任务属于 {profile['category']}，禁止混用 {cat} 类案例")
    doc_type = str(item.get('doc_type') or item.get('docType') or '').strip()
    if profile['task_type'] == '开题答辩PPT' and doc_type != '开题答辩PPT':
        errors.append('开题答辩PPT 只能对标开题答辩PPT实稿，不得混用毕业答辩或其他文种')
    if profile['task_type'] == '毕业答辩PPT' and doc_type != '毕业答辩PPT':
        errors.append('毕业答辩PPT 只能对标毕业答辩PPT实稿，不得混用开题答辩或其他文种')
    if profile['category'] == 'report' and doc_type in REPORT_BLOCKED_DOCTYPES:
        errors.append(f'作业/报告任务禁止混用学位论文或答辩类案例（{doc_type}）')
    for req_field, label in [
        ('structure', '章节/页面结构'),
        ('strengths', '值得借鉴的写法'),
        ('scope_limits', '适用场景与限制'),
    ]:
        val = str(item.get(req_field) or item.get(re.sub(r'_([a-z])', lambda m: m.group(1).upper(), req_field)) or '').strip()
        if not val:
            errors.append(f'缺少案例拆解字段：{label}（{req_field}）')
    return errors


def evaluate_job(job, entry, current_project=''):
    profile = infer_task_profile(job)
    cases = (entry or {}).get('cases') or []
    accepted = []
    rejected = []
    for idx, c in enumerate(cases, 1):
        errs = validate_case_item(c, profile, current_project=current_project)
        if errs:
            rejected.append({'index': idx, 'title': str(c.get('title') or f'案例{idx}'), 'errors': errs})
        else:
            accepted.append(c)
    order = {'S': 0, 'A': 1, 'B': 2, 'C': 3}
    accepted.sort(key=lambda x: (order.get(str(x.get('grade', 'C')).upper(), 9), 0 if str(x.get('full_text_available') or x.get('fullTextAvailable')) == '全文' else 1))
    quality_hits = [c for c in accepted if str(c.get('grade', '')).upper() in ('S', 'A', 'B')]
    status = 'matched' if quality_hits and not rejected else 'review'
    gaps = []
    if not quality_hits:
        gaps.append(f"缺少 S/A/B 级同类型真实案例，请按「{profile['refs']}」继续检索并补齐")
    if rejected:
        gaps.append(f'有 {len(rejected)} 条案例未通过分级、脱敏或分类隔离校验')
    return {
        'id': job['id'],
        'title': job['title'],
        'task_profile': profile,
        'status': status,
        'accepted_count': len(accepted),
        'quality_count': len(quality_hits),
        'accepted': accepted,
        'rejected': rejected,
        'gaps': gaps,
    }


def render_markdown(record):
    p = record['task_profile']
    lines = [
        f"# 案例对标与借鉴记录：{record['title']}",
        '',
        f"- 题号：`{record['id']}`",
        f"- 任务文种：`{p['task_type']}`（隔离分区：`{p['category']}`）",
        f"- 推荐参考标准：{p['refs']}",
        f"- 校验状态：`{record['status']}`（通过 {record['accepted_count']} 份，S/A/B 级 {record['quality_count']} 份，拦截 {len(record['rejected'])} 份）",
        '',
    ]
    if record['gaps']:
        lines.append('## 待补与风险提示')
        for g in record['gaps']:
            lines.append(f'- {g}')
        lines.append('')
    if record['accepted']:
        lines.append('## 采纳的优秀案例拆解')
        for i, c in enumerate(record['accepted'], 1):
            ft = c.get('full_text_available') or c.get('fullTextAvailable') or ''
            award = c.get('award_evidence') or c.get('awardEvidence') or '无官方评优证明（非S级）'
            lines.extend([
                f"### {i}. [{c.get('grade')}级] {c.get('title')}",
                f"- 基本信息：{c.get('school', '未标注')} · {c.get('major', '未标注')} · {c.get('degree', '通用')} · {c.get('year', '未知年份')} · {ft}",
                f"- 评优/来源：{award}｜{c.get('source_url') or c.get('sourceUrl') or '自有归档'}",
                f"- 章节/页面结构：{c.get('structure', '')}",
                f"- 字数与图表：{c.get('word_stats') or c.get('wordStats') or '未记录'}｜{c.get('visual_stats') or c.get('visualStats') or '未记录'}",
                f"- 可借鉴写法：{c.get('strengths', '')}",
                f"- 存在问题：{c.get('weaknesses', '无特别备注')}",
                f"- 适用与限制：{c.get('scope_limits') or c.get('scopeLimits') or ''}",
                '',
            ])
    if record['rejected']:
        lines.append('## 未通过校验被拦截的条目')
        for r in record['rejected']:
            lines.append(f"- 第 {r['index']} 条「{r['title']}」：{'；'.join(r['errors'])}")
        lines.append('')
    return '\n'.join(lines)


def main():
    parser = argparse.ArgumentParser(description='核验各题优秀案例对标记录并输出案例对标.json/.md')
    parser.add_argument('plan', type=Path)
    parser.add_argument('cases_input', type=Path)
    parser.add_argument('out_root', type=Path)
    parser.add_argument('--project', default='', help='当前项目题名，用于校验私人案例跨项目脱敏隔离')
    args = parser.parse_args()

    jobs = json.loads(args.plan.read_text(encoding='utf-8-sig'))
    entries = {e['id']: e for e in json.loads(args.cases_input.read_text(encoding='utf-8-sig'))}
    failed = []
    for job in jobs:
        rec = evaluate_job(job, entries.get(job['id']), current_project=args.project)
        folder = args.out_root / job['id']
        folder.mkdir(parents=True, exist_ok=True)
        (folder / '案例对标.json').write_text(json.dumps(rec, ensure_ascii=False, indent=2), encoding='utf8')
        (folder / '案例对标.md').write_text(render_markdown(rec), encoding='utf8')
        if rec['status'] != 'matched':
            failed.append(job['id'])
    print(json.dumps({'checked': len(jobs), 'review': failed}, ensure_ascii=False))
    sys.exit(int(bool(failed)))


if __name__ == '__main__':
    main()
