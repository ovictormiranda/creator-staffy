check: app-check worker-check db-test migracao-check

app-check:
	cd app && npm run check && npm run build && npm run check:bundle

worker-check:
	cd worker && uv run pytest && uv run ruff check . && uv run ruff format --check .

db-test:
	cd supabase && npm ci --silent && npm test

migracao-check:
	cd migracao && npm ci --silent && npm run check

.PHONY: check app-check worker-check db-test migracao-check
