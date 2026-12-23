# site

Static page for the results of [nyc-cre-signal](https://github.com/BenediktTuT/nyc-cre-signal): how far public sale and lot records get in pricing a Manhattan building. Plain HTML, CSS and JavaScript with a small WebGL renderer, no build step, nothing loaded from other hosts.

```bash
make data      # copy the latest export from ../nyc-cre-signal
make serve     # http://localhost:8000
make test
```

- `js/city.js` draws every Manhattan lot as a line, as tall as its floors. The positions and heights come from PLUTO (`data/city.bin`, 8 bytes per lot).
- `js/flow.js` is the animated flowchart. A dot's lane decides at which check it leaves, so the split on screen is the real one.
- All numbers come from `data/manhattan.json`. Prices are neighborhood medians, never single sales.

The tests fail if a headline no longer matches the data or if anything finer than a neighborhood shows up in it.
