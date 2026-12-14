#!/usr/bin/env python3
# 指标终检。用法: python3 metrics.py <in.txt> [human-sample.txt]
import re, sys
from collections import Counter

def stats(path):
    t = open(path, encoding="utf8").read()
    paras = [p for p in t.split("\n\n") if len(p.strip()) >= 30 and re.search(r'[\u4e00-\u9fff]', p)]
    body = "".join(paras)
    sents = len(re.findall(r'[。！？]', body)) or 1
    commas = body.count("，") + body.count("、")
    seg_lens = [len(re.findall(r'[\u4e00-\u9fff]', s)) for s in re.split(r'[，、；]', body) if s.strip()]
    end4 = re.findall(r'[\u4e00-\u9fff]{4,8}(?=[。，；])', body)
    dups = [(w, c) for w, c in Counter(end4).most_common(8) if c >= 4]
    openers = Counter()
    for p in paras:
        m = re.match(r'^(顺着|落到|承接|先看|至于|接下来|此外)', p.strip())
        if m: openers[m.group(1)] += 1
    return {
        "字数": len(body), "分号": body.count("；"), "破折号": body.count("——"),
        "逗号/句": round(commas / sents, 2),
        "片段均长": round(sum(seg_lens) / max(len(seg_lens), 1), 1),
        "高频短语≥4": dups or "无",
        "传统字": len(re.findall(r'[實際顯餘擴確後為續們]', body)),
        "模板腔": body.count("综上所述") + body.count("值得注意的是") + body.count("总而言之"),
        "破损拼接": len(re.findall(r'这一点[从在]这一点|就是就是|于就是|在就是就', body)),
        "段首词分布": dict(openers),
    }

target = stats(sys.argv[1])
print("== 目标文件 ==")
for k, v in target.items(): print(f"  {k}: {v}")
if len(sys.argv) > 2:
    human = stats(sys.argv[2])
    print("== 真人样本基线 ==")
    for k in ["分号", "破折号", "逗号/句", "片段均长"]:
        print(f"  {k}: {human[k]}")
    warn = []
    if target["分号"] > human["分号"] + 5: warn.append("分号显著多于真人")
    if target["破折号"] > human["破折号"] + 5: warn.append("破折号显著多于真人")
    if target["高频短语≥4"] != "无": warn.append(f"存在重复短语 {target['高频短语≥4']}")
    if target["破损拼接"]: warn.append("存在破损拼接")
    if target["传统字"]: warn.append("存在繁体字")
    print("== 结论 ==")
    print("  ⚠️ " + "；".join(warn) if warn else "  ✅ 指标与真人签名对齐")
