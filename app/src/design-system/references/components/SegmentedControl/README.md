# SegmentedControl

Row of pill toggles for filters and view switches; the selected one turns ink.

- Provide `options` (strings or `{value,label}`) and either `value` + `onChange` (controlled) or `defaultValue`.
- Use for 2–6 short options ("Week / Month", platform filters). More than six: use a menu.
- Unselected options are plain text-2 and get a fill-subtle hover; don't add borders around the group.
- Pills have 44px (`touch-target`) below 1200px and on touch screens; 32px only on desktop with a mouse.
