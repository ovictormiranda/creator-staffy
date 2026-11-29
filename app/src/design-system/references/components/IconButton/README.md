# IconButton

Round icon button on paper with an optional danger count badge, for the top bar (messages, notifications) and compact toolbars.

- Provide `icon`, `label` (the accessible name and tooltip, e.g. "Notificações") and `onClick`; `count` shows the badge (hidden at 0, "99+" above 99).
- **Sizes.** `size="auto"`: 48px below 1200px, 40px from 1200px up. `lg` forces 48px, `md` (default) is 40px for mouse only. `variant="ghost"` drops the border for toolbars inside cards.
- The badge is the only place `danger` appears as a fill. Its 2px `ground` ring separates it from the button.
- Keep two or three in a row with `space-2` gaps, left of the account `Avatar`.
