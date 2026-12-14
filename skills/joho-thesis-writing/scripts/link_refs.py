"""Link plain, standalone [n] citations in a clean DOCX copy. Never edit the input."""
import argparse
import io
import re
from zipfile import ZipFile
from lxml import etree as ET
from word_audit import W, xml, visible, audit


def require(ok, msg):
    if not ok:
        raise ValueError(msg)


def field(run, code, value, raised):
    parent = run.getparent()
    index = parent.index(run)
    old = run.find(W+'rPr')
    parent.remove(run)
    for offset, (kind, text) in enumerate([('begin',''),('instrText',code),('separate',''),('t',value),('end','')]):
        r = ET.Element(W+'r')
        parent.insert(index+offset,r)
        style = xml(ET.tostring(old)) if old is not None else ET.Element(W+'rPr')
        r.append(style)
        for v in style.findall(W+'vertAlign'):
            style.remove(v)
        ET.SubElement(style,W+'vertAlign').set(W+'val','superscript' if raised else 'baseline')
        if text:
            node = ET.SubElement(r,W+kind)
            node.set('{http://www.w3.org/XML/1998/namespace}space','preserve')
            node.text = text
        else:
            ET.SubElement(r,W+'fldChar').set(W+'fldCharType',kind)
    return parent,index


def convert(source, dest):
    entries, hits, order = {}, [], []
    with ZipFile(source) as z:
        root = xml(z.read('word/document.xml'))
        require(not any(True for _ in root.iter(W+'ins',W+'del',W+'moveFrom',W+'moveTo')), '先处理修订')
        body = root.find(W+'body')
        heading = None
        for p in body:
            line = visible(p).strip()
            if p.tag != W+'p':
                require(not re.search(r'\[\d+',line),'表格等非正文区域含引用')
                continue
            if re.sub(r'\s','',line)=='参考文献':
                require(heading is None,'多个参考文献标题')
                heading = p
                continue
            if heading is not None and re.match(r'^(致\s*谢|附\s*录|攻读)',line):
                break
            if heading is None and not re.search(r'\[\d+',line):
                continue
            require(not any(True for _ in p.iter(W+'fldSimple',W+'fldChar',W+'bookmarkStart',W+'bookmarkEnd',W+'hyperlink',W+'numPr')), '含域、书签、超链接或自动列表，须保留并单独处理')
            if heading is not None:
                m = re.fullmatch(r'\[(\d+)\]\s*(.+)',line)
                require(m and int(m[1]) not in entries and int(m[1])>0,'书目需连续单段且有唯一显式编号')
                require(p.find('.//'+W+'sectPr') is None,'书目含分节符')
                entries[int(m[1])] = p
            else:
                found = []
                for r in p.findall(W+'r'):
                    m = re.fullmatch(r'\[(\d+)\]',visible(r))
                    if m:
                        require(all(e.tag in (W+'rPr',W+'t') for e in r),'引用包含额外对象')
                        n = int(m[1])
                        hits.append((r,n))
                        found.append(n)
                        if n not in order:
                            order.append(n)
                require(len(found)==len(re.findall(r'\[\d+',line)), '每个引用需独立为一个纯文本 run，组合引用需手工处理')
        require(order and set(order)==set(entries),'存在未引用、越界或未识别条目')
        seq = [body.index(p) for p in entries.values()]
        require(seq==list(range(body.index(heading)+1,body.index(heading)+1+len(seq))), '书目之间含非段落对象')
        start = max([int(b.get(W+'id')) for b in root.iter(W+'bookmarkStart')]+[0])+1
        names = {n:f'JohoRef_{start+i}' for i,n in enumerate(order)}
        require(not set(names.values()).intersection(b.get(W+'name') for b in root.iter(W+'bookmarkStart')), '书签名冲突')
        for r,n in hits:
            field(r,' REF '+names[n]+r' \h ',f'[{order.index(n)+1}]',True)
        for p in entries.values():
            body.remove(p)
        for i,n in enumerate(order):
            p = entries[n]
            body.insert(body.index(heading)+1+i,p)
            r = p.find(W+'r')
            require(r is not None and visible(r)==f'[{n}]' and all(e.tag in (W+'rPr',W+'t') for e in r),'文末 [n] 也需单独占首个 run')
            _, pos = field(r,r' SEQ JohoBib \* ARABIC ',str(i+1),False)
            for index,char in [(pos,'['),(pos+6,']')]:
                rr=ET.Element(W+'r')
                ET.SubElement(rr,W+'t').text=char
                p.insert(index,rr)
            b = ET.Element(W+'bookmarkStart')
            b.set(W+'name',names[n])
            b.set(W+'id',str(start+i))
            p.insert(pos,b)
            end = ET.Element(W+'bookmarkEnd')
            end.set(W+'id',str(start+i))
            p.insert(pos+8,end)
        buf = io.BytesIO()
        with ZipFile(buf,'w') as out:
            for item in z.infolist():
                out.writestr(item, ET.tostring(root,encoding='UTF-8',xml_declaration=True) if item.filename=='word/document.xml' else z.read(item))
    result = audit(buf,dynamic=True)
    require(not result['待复核'],str(result['待复核']))
    with open(dest,'xb') as f:
        f.write(buf.getvalue())
    return {old:new for new,old in enumerate(order,1)}


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source')
    parser.add_argument('dest')
    args = parser.parse_args()
    try:
        print('原编号 → 新编号',convert(args.source,args.dest))
    except (ValueError,FileExistsError) as exc:
        parser.error(str(exc))
