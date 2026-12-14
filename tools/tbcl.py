"""Read the first sheet of the TBCL 2026 workbook locally (Python 3.10+)."""
import json, re, sys, zipfile
from pathlib import Path
from xml.etree import ElementTree as ET

def extract(file):
    with zipfile.ZipFile(file) as z:
        strings = ["".join(node.itertext()) for node in ET.fromstring(z.read("xl/sharedStrings.xml"))]
        rows = ET.fromstring(z.read("xl/worksheets/sheet1.xml")).findall(".//{*}row")
    items = {}
    for row in rows:
        data = {}
        for cell in row:
            s = cell.findtext("{*}v")
            if s:
                data[cell.get('r')[0]] = strings[int(s)] if cell.get("t")=="s" else s
        if row.get('r')=='1':
            if data.get('B')!='詞語' or data.get('D')!='注音':
                raise ValueError('主詞表欄位與預期不同')
            continue
        words = re.split(r'[/／]',data.get('B',''))
        sounds = re.split(r'[/／]',data.get('D',''))
        if len(words)!=len(sounds): continue
        for w,s in zip(words,sounds):
            w = re.sub('[0-9⁰¹²³⁴⁵⁶⁷⁸⁹]+$','',w.strip())
            a = s.split()
            if len(a)!=len(w) or not re.fullmatch('[㐀-鿿]+',w): continue
            if any(not re.fullmatch('[˙ㄅ-ㄩˊˇˋ]+',v) for v in a): continue
            items.setdefault(w, {})[' '.join(a)] = data['A']
    return items

if __name__ == '__main__':
    if len(sys.argv)!=3:
        sys.exit("python tools/tbcl.py <TBCL.xlsx> <reference.json>")
    items = extract(sys.argv[1])
    Path(sys.argv[2]).write_text(json.dumps(items, ensure_ascii=False,indent=1), encoding='utf-8')
    print(len(items), "entries")

