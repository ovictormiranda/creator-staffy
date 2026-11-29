# Button

Pill-shaped action in four variants: ink `primary`, acid `accent`, hairline `secondary` and text-only `ghost`.

- Give it `children` (a short verb-first label in sentence case: "Usar este plano", "Aprovar") and an `onClick`; `icon` adds a leading icon, `iconRight` a trailing arrow, `block` makes it full width.
- **Sizes and touch.** `size="auto"` is the default to use in app screens: 48px (`lg`) below 1200px, 40px (`md`) from 1200px up. Force `lg` (48px) on touch-only screens, `md` (40px) only where there is a mouse, `sm` (32px) only inside dense desktop cards. Never below 44px on a touch screen.
- One `primary` per view for the thing the screen is for. `accent` (acid) is the loudest thing on the page: use it at most once, usually the decision itself ("Aprovar", "Abrir teleprompter"). Never put `accent` and `primary` side by side.
- `secondary` with `iconRight` is the pattern for a suggested question or "see more" link ("Is my reach going up? →").
- On an ink panel, use `accent` or `secondary`; `primary` disappears there.
- `auto` reads the width of the nearest `cs-frame` (put that class on the app root).
