# Icon

Small set of thin outline glyphs (1.5px stroke, 20px grid) drawn for this system, inheriting `currentColor`.

- Give it `name` (`home`, `calendar`, `chart`, `users`, `settings`, `plus`, `bell`, `message`, `edit`, `spark`, `close`, `bag`); `size="sm"` for 16px inside buttons and fields.
- Decorative by default; pass `label` when the icon stands alone and carries meaning.
- Colour comes from the parent: `ink` or `muted` on paper, `on-panel` on panels, `on-acid` on acid.
- Intentional addition: the reference shows icons but ships none, so these stand in. For anything missing, use Lucide at `strokeWidth={1.5}`.
