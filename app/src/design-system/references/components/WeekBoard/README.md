# WeekBoard

Weekly calendar board: one column per day, with post cards showing platform, time, title and status.

- Provide `days` (`{label, date, today, posts:[{title, time, platform, status}]}`). Status maps to chips: Scheduled = ink, Posted = acid, Draft = outline, Review = neutral.
- Mark today with `today`: its date sits in an acid disc.
- Five to seven columns on desktop; below 720px, show one day at a time with a `SegmentedControl` above.
- Titles are the post's working title in sentence case; keep them to two lines.
