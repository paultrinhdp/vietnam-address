# Contributing

## Reporting a wrong conversion

Open an [issue](https://github.com/paultrinhdp/vietnam-address-2025/issues) with:

- the old address you entered,
- what the library returned (`npx vietnam-address-2025 --json "..."`),
- the correct new ward and how you know it (updated documents, a ward office notice, ...).

If the cause is a street name or boundary missing from OpenStreetMap, fixing it on
[openstreetmap.org](https://www.openstreetmap.org) is the best fix: the next data build picks it up.

## Development

```bash
npm install
npm test          # unit tests + accuracy guard on test/fixtures/osm-eval.json
npm run bench     # compare with vietnam-address-kit
```

Rebuilding the data:

```bash
npm run build:admin                          # data/admin.json from data-src/
pip install osmium shapely
python scripts/build_streets.py vietnam-250101.osm.pbf vietnam-latest.osm.pbf
```

Both `.osm.pbf` files come from <https://download.geofabrik.de/asia/> (about 300 MB each; the build
takes about 5 minutes and 1.5 GB of RAM).

## Releasing (maintainers)

```bash
npm version patch && git push --follow-tags
```

`npm version` creates a commit and a `vX.Y.Z` tag. Pushing the tag runs `.github/workflows/release.yml`,
which checks that the tag matches `package.json`, skips versions already on npm, runs typecheck, tests
and build, then publishes through [npm Trusted Publishing](https://docs.npmjs.com/trusted-publishers)
(no stored token, with provenance).
