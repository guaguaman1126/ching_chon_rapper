"""Optional offline provenance check against a locally supplied workbook."""
from pathlib import Path
import csv, sys
from tbcl import extract
d = extract(sys.argv[1])
errors = []
n = 0
with (Path(__file__).resolve().parent.parent/'data'/'words.tsv').open(encoding='utf-8-sig') as f:
    for row in csv.DictReader(f,delimiter='\t'):
        if row['來源'].startswith('TBCL-'):
            n += 1
            if d.get(row['詞條'],{}).get(row['注音']) != row['來源'][5:]:
                errors.append(row['id'])
print('TBCL checked:',n,'mismatches:',errors)
if errors: sys.exit(1)

