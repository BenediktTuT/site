PY ?= python3

.PHONY: data serve test

data:
	mkdir -p data
	cp ../nyc-cre-signal/data/processed/dashboard.json data/manhattan.json
	cp ../nyc-cre-signal/data/processed/city.bin data/city.bin

serve:
	$(PY) -m http.server 8000 --bind 127.0.0.1

test:
	$(PY) -m unittest discover -s tests
