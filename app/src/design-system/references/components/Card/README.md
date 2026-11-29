# Card

The container for everything: paper on ground with a `line` hairline and `shadow-card`.

- Provide `children`; use `Card.Title` (h3) and `Card.Text` (body-sm, text-2) for the standard title + description.
- `tone="ink"` is the dark hero panel: at most one per screen, for the key message or the active step. `tone="acid"` holds one big number (`display-xl`) and nothing else loud.
- `hero` switches to `radius-xl` and `space-6` padding for those hero panels.
- Default padding `space-5`, radius `radius-lg`. Don't add coloured left borders or tinted backgrounds beyond these three tones.
