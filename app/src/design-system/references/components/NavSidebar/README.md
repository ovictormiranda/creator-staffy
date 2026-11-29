# NavSidebar

Left app navigation on paper: product name, uppercase section titles, icon + label items, and a pinned footer.

- Provide `sections` (`{title, items:[{label, icon, active, badge, onClick}]}`), optional `brand` and `footer`.
- Exactly one item `active`. It gets a `fill-subtle` wash and 500 weight; no coloured bars or borders.
- `badge` adds a small `danger` dot for "something new": at most one or two.
- Section titles are short nouns ("Overview", "Plan & create", "Results", "Workspace"). Width 232px; the page content sits on `ground` to its right.
- `footer` is for a single upgrade or help card (`Card` with a `primary` sm button).
- `collapse="auto"` makes it responsive: full 232px from 1200px up, an 80px icon rail with 48px targets from 720 to 1199px (iPad), hidden below 720px, where `TabBar` takes over. Labels become tooltips in the rail.
