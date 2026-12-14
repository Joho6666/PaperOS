"""Descriptive statistics for explicitly selected columns, without imputation."""
import argparse, csv, hashlib, io, json, math, statistics
from collections import Counter, defaultdict
from pathlib import Path


def read_table(raw, suffix, sheet, encoding):
    if suffix == '.xlsx':
        try:
            from openpyxl import load_workbook
        except ImportError:
            raise ValueError('XLSX 需要 openpyxl，或另存为 CSV')
        book = load_workbook(io.BytesIO(raw), read_only=True, data_only=False)
        try:
            if not sheet and len(book.sheetnames) > 1:
                raise ValueError('多工作表请指定 sheet')
            ws = book[sheet] if sheet else book.worksheets[0]
            for row in ws.rows:
                if any(c.data_type in ('f','e') for c in row):
                    raise ValueError('工作表有公式或错误值，请核对后导出纯值副本')
                yield ['' if c.value is None else str(c.value) for c in row]
        finally:
            book.close()
    elif suffix == '.csv' and not sheet:
        if encoding not in ('utf-8-sig','gb18030'):
            raise ValueError('编码仅支持 utf-8-sig 或 gb18030')
        yield from csv.reader(io.StringIO(raw.decode(encoding), newline=''), strict=True)
    else:
        raise ValueError('仅支持 CSV 和 XLSX，CSV 请勿指定 sheet')


def describe(values, missing):
    valid, bad = [], []
    absent = 0
    for index, value in enumerate(values, 2):
        if value in missing:
            absent += 1
            continue
        try:
            number = float(value)
            if not math.isfinite(number):
                raise ValueError
            valid.append(number)
        except ValueError:
            bad.append(index)
    return dict(n=len(valid), missing=absent, invalid=len(bad), invalidRows=bad,
                mean=statistics.mean(valid) if valid else None,
                median=statistics.median(valid) if valid else None,
                sampleSD=statistics.stdev(valid) if len(valid)>1 else None,
                minimum=min(valid,default=None), maximum=max(valid,default=None))


def analyze(path, numeric=(), categorical=(), group=None, cross=(), id_column=None,
            missing=(), sheet=None, encoding='utf-8-sig'):
    path = Path(path)
    raw = path.read_bytes()
    rows = read_table(raw, path.suffix.lower(), sheet, encoding)
    header = [s.strip() for s in next(rows, [])]
    if not header or '' in header or len(set(header)) != len(header):
        raise ValueError('列名重复或为空')
    if any(not isinstance(x,(list,tuple)) for x in (numeric,categorical,cross,missing)):
        raise ValueError('列清单和缺失编码须用数组')
    if cross and (len(cross)!=2 or cross[0]==cross[1]):
        raise ValueError('交叉表需两个不同列名')
    cols = set(numeric)|set(categorical)|set(cross)|{x for x in (group,id_column) if x}
    if not cols or cols-set(header):
        raise ValueError('未选择列或列名不存在 '+str(sorted(cols-set(header))))
    missing = {str(v).strip() for v in missing}|{''}
    data, blank = [], 0
    for i, row in enumerate(rows, 2):
        if not any(v.strip() for v in row):
            blank += 1
            continue
        if len(row)!=len(header):
            raise ValueError('记录列数不符 '+str(i))
        data.append((i,dict(zip(header, (v.strip() for v in row)))))
    if not data:
        raise ValueError('无有效数据行')
    def stats(records):
        result = {}
        for col in numeric:
            item = describe((r[col] for _,r in records), missing)
            item['invalidRows'] = [records[i-2][0] for i in item['invalidRows']]
            result[col] = item
        return result
    out = dict(sha256=hashlib.sha256(raw).hexdigest(), rows=len(data), skippedBlank=blank,
               missingCodes=sorted(missing), numeric=stats(data), categorical={}, warnings=[])
    if any(x['invalid'] or not x['n'] for x in out['numeric'].values()):
        out['warnings'].append('存在无效数值或整列无有效值，请检查 numeric')
    if id_column:
        ids = Counter(r[id_column] for _,r in data if r[id_column] not in missing)
        out['id'] = dict(unique=len(ids), missing=len(data)-sum(ids.values()),
                         duplicateRows=[i for i,r in data if ids[r[id_column]]>1])
        if len(ids)!=len(data):
            out['warnings'].append('ID 有重复或缺失，统计保留所有记录')
    for col in categorical:
        counts = Counter(r[col] for _,r in data if r[col] not in missing)
        n = sum(counts.values())
        out['categorical'][col] = dict(n=n, missing=len(data)-n, counts=counts,
                                      proportions={k:v/n for k,v in counts.items()})
    if group:
        groups = defaultdict(list)
        for i,r in data:
            if r[group] not in missing:
                groups[r[group]].append((i,r))
        out['groups'] = {k:dict(rows=len(v), numeric=stats(v)) for k,v in groups.items()}
        out['missingGroup'] = len(data)-sum(map(len,groups.values()))
    if cross:
        a,b = cross
        table = defaultdict(Counter)
        n = 0
        for _,r in data:
            if r[a] not in missing and r[b] not in missing:
                table[r[a]][r[b]] += 1
                n += 1
        out['cross'] = dict(columns=cross, n=n, missing=len(data)-n, counts=table)
    return out


if __name__=='__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('input')
    parser.add_argument('options',help='JSON options file')
    args = parser.parse_args()
    print(json.dumps(analyze(args.input, **json.loads(Path(args.options).read_text('utf8'))),
                     ensure_ascii=False, indent=2, allow_nan=False))
