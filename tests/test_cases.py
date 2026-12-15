import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'paperos/skills/paperos-sources'))
import cases


class TestCasesValidator(unittest.TestCase):
    def setUp(self):
        self.stm_job = {
            'id': '01',
            'title': '基于STM32的智能鞋柜控制系统设计',
            'type': '开题答辩PPT',
            'format': 'PPT',
        }
        self.report_job = {
            'id': '02',
            'title': '桂林东博会旅游展区劳动力市场调研实训报告',
            'type': '实训报告',
            'format': 'WORD',
        }
        self.valid_stm_case = {
            'title': '基于STM32的智能温室监控系统开题答辩实稿',
            'category': 'proposal',
            'doc_type': '开题答辩PPT',
            'school': '示范工科高校',
            'major': '电子信息工程',
            'degree': '本科',
            'year': '2025',
            'source_url': 'https://example.edu.cn/stm32-proposal',
            'full_text_available': '全文',
            'grade': 'S',
            'award_evidence': '2025届机电学院优秀开题答辩公示第1名',
            'structure': '7页：选题→现状→方案→3页试验计划→框架进度',
            'word_stats': '7页精简要点',
            'visual_stats': '2张框图+1张计划表',
            'strengths': '将来时清晰，未虚构样机与实测曲线',
            'weaknesses': '进度表较简略',
            'scope_limits': '仅借鉴结构逻辑',
            'visibility': 'public',
            'review_status': 'passed',
        }
        self.valid_report_case = {
            'title': '广西会展经济调研实训报告范文',
            'category': 'report',
            'doc_type': '实训报告',
            'school': '示范商学院',
            'major': '旅游管理',
            'degree': '本科',
            'year': '2025',
            'source_url': 'https://example.edu.cn/report-s',
            'full_text_available': '全文',
            'grade': 'A',
            'award_evidence': '教研室公开示范报告',
            'structure': '任务→调研方法→统计结果→建议→实训日志',
            'strengths': '数据口径清楚',
            'scope_limits': '仅限经管类实训报告',
            'visibility': 'public',
            'review_status': 'passed',
        }

    def test_s_grade_and_isolation_rules(self):
        prof = cases.infer_task_profile(self.stm_job)
        self.assertEqual(prof['task_type'], '开题答辩PPT')
        self.assertEqual(cases.validate_case_item(self.valid_stm_case, prof), [])

        bad_award = dict(self.valid_stm_case, award_evidence='')
        self.assertTrue(any('award_evidence' in e for e in cases.validate_case_item(bad_award, prof)))

        bad_ft = dict(self.valid_stm_case, full_text_available='摘要')
        self.assertTrue(any('全文' in e for e in cases.validate_case_item(bad_ft, prof)))

        bad_phase = dict(self.valid_stm_case, category='thesis', doc_type='毕业答辩PPT')
        errs = cases.validate_case_item(bad_phase, prof)
        self.assertTrue(any('分类串台' in e for e in errs))

        rep_prof = cases.infer_task_profile(self.report_job)
        self.assertEqual(rep_prof['task_type'], '实训报告')
        self.assertTrue(any('分类串台' in e for e in cases.validate_case_item(self.valid_stm_case, rep_prof)))
        self.assertTrue(any('分类串台' in e for e in cases.validate_case_item(self.valid_report_case, prof)))

        draft_priv = dict(self.valid_stm_case, visibility='private', review_status='draft', sanitized=True)
        self.assertTrue(any('普通初稿' in e for e in cases.validate_case_item(draft_priv, prof)))

        unsan_priv = dict(
            self.valid_stm_case,
            visibility='private',
            review_status='advisor_approved',
            sanitized=False,
            owner_project='其他同学项目',
        )
        self.assertTrue(any('脱敏' in e for e in cases.validate_case_item(unsan_priv, prof, current_project=self.stm_job['title'])))

    def test_cli_output(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            plan = root / 'plan.json'
            inp = root / 'cases.json'
            out = root / '交付'
            plan.write_text(json.dumps([self.stm_job, self.report_job], ensure_ascii=False), encoding='utf8')
            inp.write_text(json.dumps([
                {'id': '01', 'cases': [self.valid_stm_case]},
                {'id': '02', 'cases': [self.valid_report_case]},
            ], ensure_ascii=False), encoding='utf8')
            res = subprocess.run(
                [sys.executable, str(ROOT / 'paperos/skills/paperos-sources/cases.py'), str(plan), str(inp), str(out)],
                capture_output=True, text=True, check=False,
            )
            self.assertEqual(res.returncode, 0, res.stdout + res.stderr)
            c1 = json.loads((out / '01/案例对标.json').read_text(encoding='utf8'))
            c2 = json.loads((out / '02/案例对标.json').read_text(encoding='utf8'))
            self.assertEqual(c1['status'], 'matched')
            self.assertEqual(c2['status'], 'matched')
            self.assertIn('基于STM32的智能温室监控系统开题答辩实稿', (out / '01/案例对标.md').read_text(encoding='utf8'))
            self.assertIn('广西会展经济调研实训报告范文', (out / '02/案例对标.md').read_text(encoding='utf8'))


if __name__ == '__main__':
    unittest.main()
