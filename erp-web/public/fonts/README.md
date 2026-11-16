# Material Symbols

`material-symbols-outlined-v4.ttf` is a modified, static subset of Google
Material Symbols Outlined, licensed under Apache 2.0 (see `LICENSE.txt`).
The subset keeps the previous v3 names and icon names referenced by application
source, including CMS defaults and internal menus. Axes: FILL=0, GRAD=0,
opsz=24, wght=400. The versioned URL avoids stale immutable browser caches.

Regenerate with Python and `fonttools` installed:

```sh
python scripts/build-icon-font.py
python scripts/build-icon-font.py --check
```

The script pins the upstream source revision. Use `--source /path/to/full.ttf`
to rebuild or check offline. Regenerate after adding icon names to source;
icons entered manually in CMS must also be included before use.
