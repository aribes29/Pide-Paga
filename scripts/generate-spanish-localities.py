import collections
import hashlib
import json
import math
from pathlib import Path
import re
import sys
import unicodedata
import zipfile


def normalize(value):
    value = unicodedata.normalize('NFD', value.casefold())
    return re.sub('[^a-z0-9]', '', ''.join(c for c in value if unicodedata.category(c) != 'Mn'))


def city_aliases(cities):
    # Sidecar leaves the original geographical index untouched. An alias can
    # refer to more than one canonical key, so keep all candidates.
    aliases = collections.defaultdict(set)
    for full_key, entries in cities.items():
        for entry in entries:
            if '/' not in entry[0]:
                continue
            for alias in entry[0].split('/'):
                key = normalize(alias)
                if key and key != full_key:
                    aliases[key].add(full_key)
    return {key: sorted(targets) for key, targets in sorted(aliases.items())}


def load_index(archive):
    cities = collections.defaultdict(dict)
    postcodes = collections.defaultdict(dict)
    with zipfile.ZipFile(archive) as source:
        info = source.getinfo('ES.txt')
        if info.file_size > 5_000_000:
            raise ValueError('Unexpectedly large source')
        rows = [line.split('\t') for line in source.read(info).decode('utf-8').splitlines()]
    for row in rows:
        if len(row) != 12 or row[0] != 'ES' or not re.fullmatch(r'\d{5}', row[1]) or not row[2] or not row[5]:
            continue
        try:
            lat, lng = float(row[9]), float(row[10])
        except ValueError:
            continue
        if not (math.isfinite(lat) and math.isfinite(lng) and -90 <= lat <= 90 and -180 <= lng <= 180):
            continue
        code, name, province = row[1], row[2], row[5]
        key = (normalize(name), normalize(province))
        for table, index_key in ((cities, key[0]), (postcodes, code)):
            entry = table[index_key].setdefault(key, [(name, province), set()])
            entry[1].add((lat, lng))

    def aggregate(table):
        # Average distinct points per named locality/province rather than repeated postal records.
        return {
            key: [[*label, round(sum(x[0] for x in coords) / len(coords), 5), round(sum(x[1] for x in coords) / len(coords), 5)]
                  for label, coords in sorted(values.values(), key=lambda entry: entry[0])]
            for key, values in sorted(table.items())
        }

    return {'cities': aggregate(cities), 'postcodes': aggregate(postcodes)}


if __name__ == '__main__':
    archive = Path(sys.argv[1])
    index = load_index(archive)
    assert len(index['cities']) > 10_000 and len(index['postcodes']) > 10_000
    assert len(index['cities']['tarragona']) == 1 and len(index['cities']['reus']) == 1
    target = Path(__file__).resolve().parents[1] / 'src' / 'data' / 'es-localities.json'
    target.parent.mkdir(exist_ok=True)
    target.write_text(json.dumps(index, ensure_ascii=False, separators=(',', ':')) + '\n', encoding='utf-8')
    alias_target = target.with_name('es-locality-aliases.json')
    alias_target.write_text(json.dumps(city_aliases(index['cities']), ensure_ascii=False, separators=(',', ':')) + '\n', encoding='utf-8')
    print('GeoNames archive SHA256:', hashlib.sha256(archive.read_bytes()).hexdigest())
    print('Cities/postal codes:', len(index['cities']), len(index['postcodes']), 'bytes:', target.stat().st_size)
