check: app-check worker-check db-test

app-check:
	cd app && npm run check && npm run build && npm run check:bundle

worker-check:
	cd worker && uv run pytest && uv run ruff check . && uv run ruff format --check .

db-test:
	cd supabase && npm ci --silent && npm test

.PHONY: check app-check worker-check db-test
