# Memory cost of heralded entanglement with optical delay lines: project site

A small static site that presents checked results of a study of how many quantum memories two nodes need to share entangled pairs at 1% error per pair, comparing one-way codes on a photon held in an optical delay line with a delay line with confirmation and with multiplexed architectures (ZALM).

Status: work in progress. Every value on the pages is taken from the checked results frozen on 29 December 2026, with its conditions stated next to it.

## Layout

- `site/`: the pages (plain HTML, CSS and JavaScript, no build step).
  - `index.html` overview, `storage.html` storage requirement, `delay-line.html` delay line and ZALM, `codes.html` code families, `explorer.html` a note on the interactive explorer (to be added later), `memory-wall.html`, `about.html`.
  - `data/`: small extracts of the checked result files used by the interactive charts (`.json`, and the same content as `.js` so the pages also work when opened from disk).
  - `img/`: checked figures.
- `vendor/plotly-2.3.1.min.js`: the plotting library for the offline build, identical to the CDN file (checked against the integrity hash).
- `build_offline.py`: builds `site_offline/`, a copy of `site/` that loads Plotly from `vendor/` instead of the CDN.
- `.github/workflows/pages.yml`: GitHub Pages deployment of `site/` on push to `main`.

## Viewing

Open `site/index.html` in a browser, or serve the folder:

    cd site && python3 -m http.server 8000

The interactive charts load Plotly 2.3.1 from `cdn.plot.ly` with a subresource integrity hash. For a copy that needs no network:

    python3 build_offline.py
    # then open site_offline/index.html

All links and asset paths are relative, so the site works under a project path such as `/convcodes/`.

## Deployment

The workflow publishes `site/` with `actions/upload-pages-artifact` and `actions/deploy-pages` on every push to `main`. In the repository settings, Pages must use "GitHub Actions" as its source. Every page carries `<meta name="robots" content="noindex, nofollow">`, which asks search engines not to index it; it does not make the pages private.

## Licences

Plotly.js is distributed under the MIT licence.
