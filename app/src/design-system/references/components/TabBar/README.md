# TabBar

Mobile bottom navigation: a floating panel pill with icon + label tabs; the current tab sits on an acid tile.

- Provide `items` (`{value, label, icon}`, four or five) and `value` + `onChange` or `defaultValue`.
- Float it `space-4` above the bottom edge with `shadow-float`; it replaces `NavSidebar` below 720px.
- Labels are one short word ("Home", "Plan", "Create", "Results", "More").
- `responsive` hides it from 720px up, so the same screen can carry both `TabBar` and `NavSidebar collapse="auto"`.
- Tabs are at least 44px tall; keep them that way.
