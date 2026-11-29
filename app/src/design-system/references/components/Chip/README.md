# Chip

Small pill label for status, qualifiers and "this is in use" markers.

- `tone="acid"` with `dot` marks what the plan is currently using ("Used in this week's plan"). One or two per screen.
- `tone="ink"` is a post status ("Scheduled", "Posted").
- `tone="outline"` is a quiet qualifier next to a title ("First time only").
- `tone="neutral"` for plain tags and filters that are not interactive.
- `tone="success"` and `tone="danger"` are review results ("Aprovado", "Reprovado · Áudio"): paper chip, ink text, with a check or x icon in the status colour, so the meaning never rests on colour alone.
- `icon` adds any `Icon` name before the text (e.g. `lock` for "Obrigatório").
- Text is one to four words, sentence case. Chips are not buttons: for choices use `SegmentedControl`.
