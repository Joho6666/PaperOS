#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
全渠道开放学术文献检索与真伪自动核验脚本 (OpenAlex + Crossref + DOAJ + arXiv + Firecrawl)

用法：
1. 多库联合检索真实论文池（自动去重，含真实摘要、DOI、期刊、卷期页码）：
   python3 verify_refs.py search "algorithmic resume screening fairness" --source openalex,crossref,doaj --from-year 2021 --limit 8

2. 单篇 DOI 秒验：
   python3 verify_refs.py doi "10.1016/j.chbr.2026.101395"

3. 对开题报告/论文 .docx 中的全部参考文献联网逐篇验真：
   python3 verify_refs.py verify "/path/to/开题报告.docx"

4. 调用本机 firecrawl 抓取公开期刊/DOI页面补全摘要：
   python3 verify_refs.py scrape "https://..."

环境变量（也可写入 ~/.config/joho-thesis/config.env）：
   OPENALEX_API_KEY=...   # OpenAlex 免费 API Key (https://openalex.org/settings/api)
   CROSSREF_MAILTO=...    # Crossref Polite Pool 邮箱 (免 Key)
"""

import argparse
import difflib
import json
import os
import re
import shutil
import subprocess
import sys
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
import zipfile
from lxml import etree

W_NS = "http://schemas.openxmlformats.org/wordprocessingml/2006/main"
W = f"{{{W_NS}}}"
CN_PAT = re.compile(r"[\u4e00-\u9fff]")

OPENALEX_BASE = "https://api.openalex.org"
CROSSREF_BASE = "https://api.crossref.org"
DOAJ_BASE = "https://doaj.org/api/search/articles"
ARXIV_BASE = "https://export.arxiv.org/api/query"
CONFIG_FILE = os.path.expanduser("~/.config/joho-thesis/config.env")


def load_config():
    cfg = {
        "OPENALEX_API_KEY": os.environ.get("OPENALEX_API_KEY", "").strip(),
        "CROSSREF_MAILTO": os.environ.get("CROSSREF_MAILTO", "academic-verify@example.com").strip(),
    }
    if os.path.exists(CONFIG_FILE):
        with open(CONFIG_FILE, "r", encoding="utf-8", errors="ignore") as f:
            for line in f:
                line = line.strip()
                if not line or line.startswith("#") or "=" not in line:
                    continue
                k, v = line.split("=", 1)
                k = k.strip()
                v = v.strip().strip('"').strip("'")
                if k in cfg and not cfg[k] and v and v != "YOUR_KEY":
                    cfg[k] = v
    if cfg["OPENALEX_API_KEY"] == "YOUR_KEY":
        cfg["OPENALEX_API_KEY"] = ""
    return cfg


def http_get_raw(url, headers=None, timeout=18):
    req = urllib.request.Request(url, headers=headers or {"User-Agent": "joho-thesis-writing/1.1"})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            return resp.read(), None
    except Exception as e:
        return None, str(e)


def http_get_json(url, headers=None, timeout=18):
    raw, err = http_get_raw(url, headers=headers, timeout=timeout)
    if err or raw is None:
        return None, err
    try:
        return json.loads(raw.decode("utf-8", errors="replace")), None
    except Exception as e:
        return None, str(e)


def rebuild_abstract(inv_index):
    if not inv_index or not isinstance(inv_index, dict):
        return ""
    pos_map = {}
    for word, positions in inv_index.items():
        for p in positions:
            pos_map[p] = word
    return " ".join(pos_map[i] for i in sorted(pos_map))


def clean_title(s):
    return re.sub(r"[^a-z0-9\u4e00-\u9fff]+", "", (s or "").lower())


def norm_doi(doi):
    return re.sub(r"^(?:https?://(?:dx\.)?doi\.org/|doi:\s*)", "", (doi or "").strip(), flags=re.I).lower()


def title_similarity(a, b):
    ca, cb = clean_title(a), clean_title(b)
    if not ca or not cb:
        return 0.0
    return difflib.SequenceMatcher(None, ca, cb).ratio()


def parse_ref_line(line):
    clean = re.sub(r'^\s*\[\d+\]\s*','',line)
    doi = re.search(r'10\.\d{4,9}/[^\s，。]+',clean,re.I)
    raw = clean[:doi.start()] if doi else clean
    match = re.match(r'^(.+?)\.\s*(.+?)\s*\[([A-Z/]+)\]\s*[.。]?\s*(.*)',raw)
    author,title,typ,rest = match.groups() if match else ('',raw,'','')
    journal = re.match(r'(.+?)[,，]\s*((?:19|20)\d{2})(?:[,，]\s*(\d+))?\s*(?:[(（](\d+)[)）])?\s*(?:[:：]\s*([\w–—-]+))?',rest)
    venue,year,vol,issue,page = journal.groups('') if journal else ('',)*5
    return dict(raw=line,title=title,year=int(year) if year else None,is_cn=bool(CN_PAT.search(title)),
                author=re.split('[,，]',author)[0],journal=venue,volume=vol,issue=issue,page=page,
                doi=doi[0].rstrip('.,;').lower() if doi else '',kind=typ)


def assess(parsed, candidate):
    if not candidate:
        return 'no_match', ['没有可用候选']
    missing, conflicts = [], []
    for key in ('title','author','journal','year','doi','volume','issue','page'):
        a, b = parsed.get(key),candidate.get(key)
        if not a or not b:
            if a or key in ('title','author','journal','year','doi') or b:
                missing.append(key)
            continue
        def norm(v):
            text = str(v).strip().casefold().replace('–','-').replace('—','-')
            if key=='doi':
                return re.sub(r'^https?://(dx\.)?doi\.org/','',text)
            if key in ('title','page'):
                return re.sub(r'\s+',' ',text)
            return re.sub(r'[\s.,，]+','',text)
        if norm(a)!=norm(b):
            conflicts.append(key)
    if conflicts:
        return 'review', ['冲突 '+k for k in conflicts]+['缺项 '+k for k in missing]
    if missing or parsed.get('kind')!='J':
        return 'partial', ['缺项 '+k for k in missing] or ['非标准期刊条目']
    return 'metadata_match', ['仅核对所列题录字段及第一作者，仍需核实全部作者和原文论点']


def extract_refs_from_docx(path):
    with zipfile.ZipFile(path, "r") as z:
        root = etree.fromstring(z.read("word/document.xml"))
    body = root.find(f"{W}body")
    refs = []
    # 1. Look inside tables (opening report format)
    for tbl in body.findall(f"{W}tbl"):
        rows = tbl.findall(f"{W}tr")
        for i, row in enumerate(rows):
            cells = row.findall(f"{W}tc")
            if len(cells) == 1:
                txt = "".join(t.text or "" for t in cells[0].iter(f"{W}t")).strip()
                if "参考文献" in txt and len(txt) <= 20 and i + 1 < len(rows):
                    c = rows[i + 1].findall(f"{W}tc")[0]
                    for p in c.findall(f"{W}p"):
                        line = "".join(t.text or "" for t in p.iter(f"{W}t")).strip()
                        if line:
                            refs.append(line)
    # 2. Fallback: top-level paragraphs after a '参考文献' heading
    if not refs:
        in_refs = False
        for p in body.findall(f"{W}p"):
            line = "".join(t.text or "" for t in p.iter(f"{W}t")).strip()
            if not line:
                continue
            if re.fullmatch(r"(?:[一二三四五六七八九十0-9]+[、. ]*)?参考文献(?:目录)?",line):
                in_refs = True
                continue
            if in_refs:
                if re.match(r"^(致\s*谢|附\s*录|攻读)",line):
                    break
                refs.append(re.sub(r"^\[\d+\]\s*", "", line))
    return refs


def search_openalex(query, from_year, limit, oa_only, api_key):
    params = {"search": query, "per-page": limit}
    filters = []
    if from_year:
        filters.append(f"from_publication_date:{from_year}-01-01")
    if oa_only:
        filters.append("is_oa:true")
    if filters:
        params["filter"] = ",".join(filters)
    if api_key:
        params["api_key"] = api_key
    data, err = http_get_json(f"{OPENALEX_BASE}/works?{urllib.parse.urlencode(params)}")
    if err or not data:
        return [], err
    rows = []
    for it in data.get("results", []):
        bib = it.get("biblio") or {}
        page = bib.get("first_page") or ""
        if page and bib.get("last_page") and bib["last_page"] != page:
            page += f"-{bib['last_page']}"
        rows.append({
            "source": "OpenAlex",
            "title": it.get("display_name") or "",
            "authors": ", ".join(a.get("author", {}).get("display_name", "") for a in (it.get("authorships") or [])[:3]),
            "year": it.get("publication_year"),
            "journal": ((it.get("primary_location") or {}).get("source") or {}).get("display_name", ""),
            "volume": bib.get("volume") or "",
            "issue": bib.get("issue") or "",
            "page": page,
            "doi": norm_doi(it.get("doi")),
            "cited_by": it.get("cited_by_count", 0),
            "abstract": rebuild_abstract(it.get("abstract_inverted_index")),
        })
    return rows, None


def search_crossref(query, from_year, limit, mailto):
    params = {"query": query, "rows": limit, "mailto": mailto}
    if from_year:
        params["filter"] = f"from-pub-date:{from_year}-01-01"
    headers = {"User-Agent": f"joho-thesis-writing/1.1 (mailto:{mailto})"}
    data, err = http_get_json(f"{CROSSREF_BASE}/works?{urllib.parse.urlencode(params)}", headers=headers)
    if err or not data:
        return [], err
    rows = []
    for it in data.get("message", {}).get("items", []):
        yr = None
        for df in ("published-print", "published-online", "issued"):
            parts = it.get(df, {}).get("date-parts", [[]])
            if parts and parts[0]:
                yr = parts[0][0]
                break
        authors = ", ".join(f"{a.get('family', '')} {a.get('given', '')}".strip() for a in (it.get("author") or [])[:3])
        rows.append({
            "source": "Crossref",
            "title": (it.get("title") or [""])[0],
            "authors": authors,
            "year": yr,
            "journal": (it.get("container-title") or [""])[0],
            "volume": it.get("volume", ""),
            "issue": it.get("issue", ""),
            "page": it.get("page", "") or it.get("article-number", ""),
            "doi": norm_doi(it.get("DOI")),
            "cited_by": it.get("is-referenced-by-count", 0),
            "abstract": re.sub(r"<[^>]+>", "", it.get("abstract", "")).strip(),
        })
    return rows, None


def search_doaj(query, from_year, limit):
    q_enc = urllib.parse.quote(query, safe="")
    url = f"{DOAJ_BASE}/{q_enc}?pageSize={limit}"
    data, err = http_get_json(url)
    if err or not data:
        return [], err
    rows = []
    for it in data.get("results", []):
        bj = it.get("bibjson") or {}
        yr = None
        try:
            yr = int(bj.get("year")) if bj.get("year") else None
        except ValueError:
            yr = None
        if from_year and yr and yr < from_year:
            continue
        doi = ""
        for ident in bj.get("identifier") or []:
            if ident.get("type", "").lower() == "doi":
                doi = norm_doi(ident.get("id"))
                break
        j = bj.get("journal") or {}
        page = bj.get("start_page") or ""
        if page and bj.get("end_page") and bj["end_page"] != page:
            page += f"-{bj['end_page']}"
        rows.append({
            "source": "DOAJ",
            "title": bj.get("title") or "",
            "authors": ", ".join(a.get("name", "") for a in (bj.get("author") or [])[:3]),
            "year": yr,
            "journal": j.get("title") or "",
            "volume": j.get("volume") or "",
            "issue": j.get("number") or "",
            "page": page,
            "doi": doi,
            "cited_by": None,
            "abstract": (bj.get("abstract") or "").strip(),
        })
    return rows, None


def search_arxiv(query, from_year, limit):
    expr = " AND ".join(f'all:"{w}"' for w in query.split() if w.strip())
    params = urllib.parse.urlencode({"search_query": expr, "start": 0, "max_results": limit, "sortBy": "relevance"})
    raw, err = http_get_raw(f"{ARXIV_BASE}?{params}")
    if err or raw is None:
        return [], err
    ns = {"a": "http://www.w3.org/2005/Atom", "arxiv": "http://arxiv.org/schemas/atom"}
    try:
        root = ET.fromstring(raw)
    except ET.ParseError as e:
        return [], str(e)
    rows = []
    for entry in root.findall("a:entry", ns):
        pub = (entry.findtext("a:published", "", ns) or "")[:4]
        yr = int(pub) if pub.isdigit() else None
        if from_year and yr and yr < from_year:
            continue
        title = " ".join((entry.findtext("a:title", "", ns) or "").split())
        abstract = " ".join((entry.findtext("a:summary", "", ns) or "").split())
        authors = ", ".join((n.text or "") for n in entry.findall("a:author/a:name", ns)[:3])
        doi = norm_doi(entry.findtext("arxiv:doi", "", ns))
        rows.append({
            "source": "arXiv",
            "title": title,
            "authors": authors,
            "year": yr,
            "journal": "arXiv preprint",
            "volume": "",
            "issue": "",
            "page": "",
            "doi": doi,
            "cited_by": None,
            "abstract": abstract,
        })
    return rows, None


def dedupe_records(records):
    merged = []
    seen_doi = {}
    seen_title = {}
    for rec in records:
        doi = rec.get("doi") or ""
        tkey = clean_title(rec.get("title") or "")
        existing = None
        if doi and doi in seen_doi:
            existing = seen_doi[doi]
        elif tkey and tkey in seen_title and not (doi and seen_title[tkey].get("doi")):
            existing = seen_title[tkey]
        if existing:
            if rec["source"] not in existing["source"]:
                existing["source"] += f"+{rec['source']}"
            for k in ("abstract", "journal", "volume", "issue", "page", "doi"):
                if not existing.get(k) and rec.get(k):
                    existing[k] = rec[k]
        else:
            copy_r = dict(rec)
            merged.append(copy_r)
            if doi:
                seen_doi[doi] = copy_r
            if tkey:
                seen_title[tkey] = copy_r
    return merged


def query_crossref_verify(title, year, mailto):
    params = urllib.parse.urlencode({"query.title": title, "rows": 3, "mailto": mailto})
    headers = {"User-Agent": f"joho-thesis-writing/1.1 (mailto:{mailto})"}
    data, err = http_get_json(f"{CROSSREF_BASE}/works?{params}", headers=headers)
    if err or not data:
        return None, err
    best, best_score = None, 0.0
    for it in data.get("message", {}).get("items", []):
        cand_title = (it.get("title") or [""])[0]
        score = title_similarity(title, cand_title)
        cand_year = None
        for df in ("published-print", "published-online", "issued", "created"):
            parts = it.get(df, {}).get("date-parts", [[]])
            if parts and parts[0]:
                cand_year = parts[0][0]
                break
        if year and cand_year and abs(cand_year - year) <= 1:
            score += 0.05
        if score > best_score:
            best_score = score
            best = {
                "source": "Crossref",
                "author": ' '.join(str((it.get('author') or [{}])[0].get(k) or '') for k in ('family','given','name')).strip(),
                "score": min(round(score, 3), 1.0),
                "title": cand_title,
                "year": cand_year,
                "journal": (it.get("container-title") or [""])[0],
                "volume": it.get("volume", ""),
                "issue": it.get("issue", ""),
                "page": it.get("page", "") or it.get("article-number", ""),
                "doi": norm_doi(it.get("DOI")),
            }
    return best, None


def query_openalex_verify(title, year, api_key):
    rows, err = search_openalex(title, None, 3, False, api_key)
    if err or not rows:
        return None, err
    best, best_score = None, 0.0
    for it in rows:
        score = title_similarity(title, it["title"])
        if year and it["year"] and abs(it["year"] - year) <= 1:
            score += 0.05
        if score > best_score:
            best_score = score
            best = dict(it,author=it["authors"].split(",")[0])
            best["score"] = min(round(score, 3), 1.0)
    return best, None


def cmd_search(args, cfg):
    sources = [s.strip().lower() for s in args.source.split(",") if s.strip()]
    all_rows = []
    for src in sources:
        if src == "openalex":
            rows, err = search_openalex(args.query, args.from_year, args.limit, args.oa_only, cfg["OPENALEX_API_KEY"])
        elif src == "crossref":
            rows, err = search_crossref(args.query, args.from_year, args.limit, cfg["CROSSREF_MAILTO"])
        elif src == "doaj":
            rows, err = search_doaj(args.query, args.from_year, args.limit)
        elif src == "arxiv":
            rows, err = search_arxiv(args.query, args.from_year, args.limit)
        else:
            print(f"[WARN] 忽略未知数据源: {src}", file=sys.stderr)
            continue
        if err:
            print(f"[WARN] {src} 查询失败: {err}", file=sys.stderr)
        else:
            print(f"[{src}] 返回 {len(rows)} 条")
            all_rows.extend(rows)

    merged = dedupe_records(all_rows)
    oa_mode = "API Key 已启用" if cfg["OPENALEX_API_KEY"] else "匿名模式"
    print(f"\n=== 合并去重结果（OpenAlex: {oa_mode}，共 {len(merged)} 条）===")
    for idx, r in enumerate(merged, 1):
        cited_str = f" | 被引: {r['cited_by']}" if r.get("cited_by") is not None else ""
        print(f"\n[{idx}] [{r['source']}] {r['authors']} ({r['year']}){cited_str}")
        print(f"    题名: {r['title']}")
        loc = f"{r['journal']} {r['volume']}({r['issue']}):{r['page']}".strip()
        print(f"    出处: {loc} | DOI: {r['doi'] or '无'}")
        if r.get("abstract"):
            ab = r["abstract"]
            print(f"    摘要: {ab[:220]}{'...' if len(ab) > 220 else ''}")
    if args.out:
        with open(args.out, "w", encoding="utf-8") as f:
            json.dump(merged, f, ensure_ascii=False, indent=2)
        print(f"\n已保存文献池至: {args.out}")


def cmd_doi(args, cfg):
    d = norm_doi(args.doi)
    headers = {"User-Agent": f"joho-thesis-writing/1.1 (mailto:{cfg['CROSSREF_MAILTO']})"}
    data, err = http_get_json(f"{CROSSREF_BASE}/works/{urllib.parse.quote(d, safe='')}", headers=headers)
    if err or not data:
        print(f"[FAIL] Crossref 未查到 DOI {d}: {err}")
        sys.exit(1)
    it = data["message"]
    title = (it.get("title") or [""])[0]
    authors = ", ".join(f"{a.get('family', '')} {a.get('given', '')}".strip() for a in (it.get("author") or [])[:5])
    yr = None
    for df in ("published-print", "published-online", "issued"):
        parts = it.get(df, {}).get("date-parts", [[]])
        if parts and parts[0]:
            yr = parts[0][0]
            break
    journal = (it.get("container-title") or [""])[0]
    vol, iss, page = it.get("volume", ""), it.get("issue", ""), it.get("page", "") or it.get("article-number", "")
    print(f"Crossref DOI 题录: {d}")
    print(f"  题名: {title}")
    print(f"  作者: {authors}")
    print(f"  出处: {journal}, {yr}, {vol}({iss}): {page}")


def cmd_verify(args, cfg):
    refs = extract_refs_from_docx(args.docx_path)
    if not refs:
        sys.exit('未识别到参考文献，请检查标题与分段')
    records = []
    labels = {'metadata_match':'题录匹配','partial':'部分匹配','review':'待复核','no_match':'未匹配'}
    for idx, raw in enumerate(refs, 1):
        parsed = parse_ref_line(raw)
        candidates, errors = [], []
        if parsed['kind'] and len(parsed['title'])>2:
            for name,lookup,opt in [('OpenAlex',query_openalex_verify,'OPENALEX_API_KEY'),('Crossref',query_crossref_verify,'CROSSREF_MAILTO')]:
                hit,err = lookup(parsed['title'],parsed['year'],cfg[opt])
                if err:
                    errors.append(name+' 查询失败')
                if hit:
                    candidates.append(hit)
        else:
            errors.append('条目结构未识别，未联网')
        best = max(candidates,key=lambda c:(bool(parsed['doi']) and parsed['doi']==str(c.get('doi')).lower(),c['score']),default=None)
        status,reasons = assess(parsed,best)
        if len({str(c['doi']).lower() for c in candidates if c.get('doi') and clean_title(c['title'])==clean_title(parsed['title'])})>1:
            status='review'
            reasons.append('同名候选 DOI 冲突')
        print(f"[{idx}] {labels[status]} {parsed['title'][:80]} | {', '.join(reasons+errors)}")
        if best:
            print('    ',best['source'],best['title'],best.get('doi') or '无 DOI')
        records.append(dict(index=idx,status=status,parsed=parsed,match=best,reasons=reasons,errors=errors))
    if args.out:
        with open(args.out,'x',encoding='utf8') as f:
            json.dump(records,f,ensure_ascii=False,indent=2)
    print('仅作候选筛选，不能证明原文支持论点。中文条目另查中文库。')
    if any(r['status']!='metadata_match' for r in records):
        sys.exit(1)


def cmd_firecrawl(args, cfg):
    fc = shutil.which("firecrawl") or os.path.expanduser("~/.local/bin/firecrawl")
    if not os.path.exists(fc):
        print("[ERROR] 未找到 firecrawl CLI", file=sys.stderr)
        sys.exit(2)
    proc = subprocess.run([fc, "scrape", args.url], capture_output=True, text=True)
    if proc.returncode != 0:
        print(f"[ERROR] firecrawl 抓取失败: {proc.stderr}", file=sys.stderr)
        sys.exit(proc.returncode)
    print(proc.stdout[:4000])


def main():
    cfg = load_config()
    parser = argparse.ArgumentParser(description="全渠道开放文献检索与题录匹配工具")
    sub = parser.add_subparsers(dest="cmd", required=True)

    p_search = sub.add_parser("search", help="多库联合检索真实文献池 (openalex,crossref,doaj,arxiv)")
    p_search.add_argument("query", help="检索关键词")
    p_search.add_argument("--source", default="openalex,crossref,doaj", help="逗号分隔数据源: openalex,crossref,doaj,arxiv")
    p_search.add_argument("--from-year", type=int, default=2021, help="起始年份（默认 2021）")
    p_search.add_argument("--limit", type=int, default=5, help="每库返回条数（默认 5）")
    p_search.add_argument("--oa-only", action="store_true", help="OpenAlex 仅筛开放获取论文")
    p_search.add_argument("--out", help="可选：保存 JSON 文献池路径")

    p_doi = sub.add_parser("doi", help="按 DOI 秒验单篇论文")
    p_doi.add_argument("doi", help="论文 DOI，例如 10.1016/j.chbr.2026.101395")

    p_verify = sub.add_parser("verify", help="对 .docx 中的全部参考文献逐篇联网比对题录")
    p_verify.add_argument("docx_path", help="待检 .docx 文件路径")
    p_verify.add_argument("--out", help="可选：保存验真明细 JSON 路径")

    p_fc = sub.add_parser("scrape", help="调用本机 firecrawl 抓取公开期刊/DOI页面摘要")
    p_fc.add_argument("url", help="公开学术页面 URL")

    args = parser.parse_args()
    if args.cmd == "search":
        cmd_search(args, cfg)
    elif args.cmd == "doi":
        cmd_doi(args, cfg)
    elif args.cmd == "verify":
        cmd_verify(args, cfg)
    elif args.cmd == "scrape":
        cmd_firecrawl(args, cfg)


if __name__ == "__main__":
    main()
