# StatCard

KPI tile: muted label, h2 value, and a delta line with arrow and comparison.

- Provide `label`, `value` (already formatted: "4,210", "4.8%"), and optionally `delta`, `trend` and `comparison` ("vs last month").
- Always print the arrow with the delta: `success` green sits just under 4.5:1 on paper, so colour alone must never carry the meaning.
- Lay them out three or four across with `space-4` gutters, all the same height.
