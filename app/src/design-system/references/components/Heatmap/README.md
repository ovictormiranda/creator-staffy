# Heatmap

Day × time grid in the violet data ramp showing when the audience is active.

- Provide `rows` (days), `cols` (time slots), `data` (values 0–1, bucketed into four levels) and optionally `highlight` for the best slot.
- Put it inside a `Card` with an `h3` title and a one-line explanation; pair the highlighted slot with a plain sentence below ("Thursday, 10 AM–12 PM").
- The legend states the buckets in words, so colour never carries the data alone.
