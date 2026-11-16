#!/usr/bin/env python3
"""Rebuild/check the local icon subset (requires fonttools).

Run: python scripts/build-icon-font.py [--check] [--source /path/to/full.ttf]
The pinned upstream font is downloaded to a temporary file when omitted.
"""
import argparse
from pathlib import Path
import re
import tempfile
import urllib.request

from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

ROOT = Path(__file__).resolve().parent.parent
SOURCE = 'https://raw.githubusercontent.com/google/material-design-icons/10ecc14790612ca8fd164e3f4ffe9c16fc50d5b7/variablefont/MaterialSymbolsOutlined%5BFILL,GRAD,opsz,wght%5D.ttf'
TARGET = ROOT / 'public/fonts/material-symbols-outlined-v4.ttf'


def ligatures(font):
    chars = {glyph: chr(code) for code, glyph in font.getBestCmap().items()}
    result = {}
    for lookup in font['GSUB'].table.LookupList.Lookup:
        for table in lookup.SubTable:
            table = getattr(table, 'ExtSubTable', table)
            for first, values in getattr(table, 'ligatures', {}).items():
                for value in values:
                    name = ''.join(chars.get(glyph, '') for glyph in [first] + value.Component)
                    result[name] = value.LigGlyph
    return result


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--source', type=Path)
    parser.add_argument('--check', action='store_true')
    args = parser.parse_args()
    with tempfile.TemporaryDirectory() as temporary:
        source = args.source or Path(temporary) / 'symbols.ttf'
        if not args.source:
            urllib.request.urlretrieve(SOURCE, source)
        font = TTFont(source)
        available = ligatures(font)
        # Preserve existing names, including aliases and CMS content already saved.
        required = set(ligatures(TTFont(ROOT / 'public/fonts/material-symbols-outlined-v3.ttf')))
        for path in (ROOT / 'src').rglob('*'):
            if path.suffix not in ('.ts', '.tsx'):
                continue
            text = path.read_text(encoding='utf-8')
            # Includes icon strings in arrays, ternaries, menu data and CMS defaults.
            required.update(name for name in re.findall(r"['\"`]([a-z][a-z0-9_]*)['\"`]", text) if name in available)
            required.update(re.findall(r'material-symbols-outlined[^>]*>\s*([a-z][a-z0-9_]*)\s*<', text))
            required.update(re.findall(r"\bicon\s*[:=]\s*['\"]([a-z][a-z0-9_]*)['\"]", text))
        unknown = required - available.keys()
        if unknown:
            raise SystemExit('Unknown icon names: ' + ', '.join(sorted(unknown)))
        if not args.check:
            font = instantiateVariableFont(font, {'FILL': 0, 'GRAD': 0, 'opsz': 24, 'wght': 400}, inplace=True)
            chars = {glyph: chr(code) for code, glyph in font.getBestCmap().items()}
            # Remove other substitutions before closure; otherwise the alphabet
            # used by these names pulls every icon back into the subset.
            for lookup in font['GSUB'].table.LookupList.Lookup:
                for table in lookup.SubTable:
                    table = getattr(table, 'ExtSubTable', table)
                    for first, values in getattr(table, 'ligatures', {}).items():
                        table.ligatures[first] = [value for value in values if ''.join(chars.get(glyph, '') for glyph in [first] + value.Component) in required]
            options = subset.Options()
            options.layout_features = ['*']
            builder = subset.Subsetter(options=options)
            # Include icon glyphs and the characters needed for their ligatures.
            builder.populate(text=''.join(sorted(required)), glyphs=[available[name] for name in sorted(required)])
            builder.subset(font)
            font.save(TARGET)
        supported = ligatures(TTFont(TARGET))
        missing = required - supported.keys()
        if missing:
            raise SystemExit('Missing icons: ' + ', '.join(sorted(missing)))
        print(f'OK: {len(required)} required icon names, {len(supported)} supported; {TARGET.stat().st_size:,} bytes')


if __name__ == '__main__':
    main()
