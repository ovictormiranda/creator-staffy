Creator Staffy is a calm, confident workspace for social-commerce creators: lots of off-white air, deep ink type, and one shot of acid lime that marks what matters right now. Build every screen from these rules.

## Content fundamentals

- **Talk to the creator as "you"; the product speaks as "we" sparingly or not at all.** "Your week, scheduled." not "The user's schedule has been created."
- **Short, plain sentences.** Headlines are a statement or a question, under eight words: "Who's watching, and when." "Half the steps."
- **Split headlines in weight.** Set the lead phrase in 700 and the rest in 400 inside the same `h1` or `display` line: **Your week,** scheduled.
- **Sentence case everywhere** (headings, buttons, chips). The only uppercase is the `eyebrow` kicker.
- **Numbers carry the message.** Lead with the figure ("41% of weekly views in 9 hours"), then the plain-language reason.
- **Buttons are verbs:** "Use this plan", "Approve draft", "Schedule". Suggested questions end with an arrow: "Is my reach going up? →".
- No emoji in UI copy. No exclamation marks.
- **Product copy is Brazilian Portuguese**, sentence case: "Aprovar", "Copiar legenda + hashtags", "8 de 15 gravados", "Faltam 40 vídeos aprovados". Numbers in pt-BR format ("1,2 GB", "R$ 39").

## Visual foundations

**Color.** The page is `ground`; content sits on `paper` cards. Text is `ink`, supporting lines `text-2`, metadata `muted`. `acid` is the single accent: use it for one hero stat card, the one `accent` button, active `StepBadge`s and "in use" `Chip`s. Never set text in acid on paper, and never use acid for more than roughly a tenth of a screen. Hero panels (one per screen), the steps strip and the mobile tab bar sit on `panel` with `on-panel` text and `acid` highlights. Text on acid is always `on-acid`. The `violet-*` ramp is for charts only (bars, heatmaps), never for UI chrome. `success` and `danger` appear only in deltas and count badges, always with an arrow or number beside them.

**Themes.** Two themes, Light and Dark, with the same token names. Dark puts the page on a very deep violet `ground` almost at the brand ink, cards on a slightly raised violet `paper`, and `panel` on a brighter violet so hero panels still stand out. `ink` flips to near-white text, so ink-filled controls (primary button, avatar, selected pill) invert to light fills with `paper` text. `acid` stays the same in both. Never hard-code a hex: always reference tokens so both themes work.

**Type.** One family, `sans`: Satoshi (Fontshare, free licence), shipped in `fonts/` as woff2 at 400 (`Satoshi-Regular`), 500 (`Satoshi-Medium`) and 700 (`Satoshi-Bold`), declared with `@font-face` and `font-display: swap` in `tokens.css`. The stack falls back to Figtree, then `system-ui`, while the files load. Don't use weights other than 400, 500 and 700: there are no files for them and the browser would fake them. Use `display-xl` for the one hero number on a screen, `display` for section heroes, `h1` for page titles, `h2` for card headlines and KPI values, `h3` for card and step titles, `body` for UI text, `body-sm` for card descriptions, `label` for chips, small buttons and KPI labels, `caption` for metadata in `muted`, and `eyebrow` (uppercase, wide tracking) above a heading. Large sizes get negative tracking (already in the styles); never track body text.

**Spacing and layout.** 4px base: `space-1` … `space-8`. Cards pad `space-5` (hero panels `space-6`), grids gutter `space-4`, page sections are `space-6`–`space-7` apart. Dashboards use a left sidebar, a top bar with the `SearchField` and the account `Avatar`, and a content column of cards on `ground`.

**Shape.** Everything is soft: cards `radius-lg`, hero panels `radius-xl`, buttons, chips, search and segment pills `radius-pill`, step markers full circles. No sharp corners anywhere.

**Borders and shadows.** Cards get a 1px `line` hairline plus `shadow-card`; floating layers (menus, the app frame on marketing pages) get `shadow-float`. No coloured borders, no left-border accent cards, no gradients.

**States.** Hover darkens borders to `muted` or adds a `fill-subtle` wash. Selected segment pills turn `ink` with `paper` text. Focus is a 2px solid `focus-ring` outline with 2px offset: ink in Light, acid in Dark, and acid on `panel` in both. Disabled is 45% opacity.

**Motion.** Quiet: 150ms ease on colour, border, opacity and the Teleprompter bars. The only loop is the spinner on "Gerando…" and "Carregando…", turned off with reduced motion. No bouncing, no parallax, no confetti.

**Imagery.** Product screens shown as clean device mockups on neutral, monochrome backdrops. No stock people photos, no illustrations.

## Responsive and touch

The creator works on three screens at once: the iPhone records, the iPad (the main one) guides her next to it, the desktop is for planning. Every screen works in all three.

- **Mark the app root with `cs-frame`.** Components read its width (container queries) and switch layout at the breakpoint tokens.
- **Breakpoints:** below `bp-tablet` (720px) phone: one column, `TabBar` at the bottom (`responsive`). From 720 to 1199px iPad: two columns where it helps, `NavSidebar collapse="auto"` as an 80px icon rail. From `bp-desktop` (1200px) desktop: full `NavSidebar`. `VideoReviewPlayer` and `Teleprompter` put their side panel next to the main area from `bp-split` (1000px).
- **Touch targets:** at least `touch-target` (44px) below 1200px, and on any touch screen (`pointer: coarse`, e.g. iPad Pro landscape at 1366px). This covers buttons, icon buttons, checkboxes and radios (the whole label row is the hit area, never less than 44 × 44px), switches, segment pills, reason chips, version arrows and menu items. Use `size="auto"` on `Button` and `IconButton`: `lg` (`control-lg`, 48px) below 1200px, `md` (`control-md`, 40px) only with a mouse. `sm` (`control-sm`, 32px) only inside dense desktop cards. Form fields follow the same rule, with 16px text below 1200px so iOS does not zoom.
- **Thumb reach:** on the phone the main decision sits in a fixed bottom bar (`ActionBar`, or the built-in bar of `VideoReviewPlayer`), with the main action last. Sheets put their actions at the bottom, full width.
- **Never** cut content or cause horizontal scroll: long words wrap, text truncates with an ellipsis only in file names, rows stack below 720px.
- **Acid is still the only highlight:** at most about a tenth of any screen, one `accent` button per screen, never text in acid on paper.

## The signature: steps

The recurring motif is a row of numbered discs (`StepBadge`): grey `fill-subtle` discs for a long or generic sequence, `acid` discs on an `ink` panel for "the Creator Staffy way". Use it to explain flows, onboarding and weekly routines.

## Iconography

Use the `Icon` component: a small set of thin outline glyphs on a 20px grid with a 1.5px stroke, 16px in buttons and fields and 18–20px in navigation, coloured `ink` or `muted` (`on-panel` on panels). It now covers player, upload, script and gamification glyphs (`play`, `pause`, `mute`, `download`, `copy`, `upload`, `grip`, `flame`, `trophy`, `lock`…); for anything missing use Lucide at `strokeWidth={1.5}`, which matches. Platform logos (TikTok, Instagram, YouTube) appear only as small 24px rounded-square marks beside data rows.

## Logo

There is no Creator Staffy logo yet. Set the name in `sans` at 700, `ink` on light grounds and `paper` on ink, until a mark is supplied.

## Components

All on `window.CreatorStaffy`.

- **Actions:** `Button`, `IconButton` (with count badge)
- **Display:** `Chip` (incl. `success` / `danger` review results), `StepBadge`, `Avatar`, `Icon`
- **Layout:** `Card`, `NavSidebar` (desktop), `TabBar` (mobile, below 720px)
- **Data:** `StatCard`, `ProgressBar`, `Heatmap`, `WeekBoard`
- **Inputs:** `SegmentedControl`, `SearchField`
- **Feedback:** `InsightBanner`, `Modal` (sheet on phone), `Toast` + `ToastViewport` + `toast()`, `EmptyState`
- **Forms:** `TextField`, `TextArea`, `Select`, `DatePicker`, `Checkbox`, `RadioGroup`, `Switch`, `Stepper`
- **Upload:** `UploadDropzone`, `UploadProgress`
- **Production:** `VideoReviewPlayer` (9:16 review, uses `VersionedField`), `Teleprompter` (always dark), `ScriptItemCard` + `ScriptItemList`, `SourceTag`, `Menu`, `ActionBar`
- **Scoreboard and gamification:** `TimerCard`, `Scoreboard`, `StreakBadge`, `GoalRing`, `LevelProgress`, `AchievementCard`

Example screens: `ExampleReview` (video review, iPad landscape), `ExampleTeleprompter` (iPad portrait), `ExampleScriptPrep` (script preparation, iPhone).

A dashboard page is `NavSidebar` on the left; a top bar with `SearchField`, `IconButton`s and `Avatar`; then on `ground` an `InsightBanner`, an `h1`, a hero row (one `Card` tone ink or acid), a row of `StatCard`s, and data cards (`Heatmap`, `ProgressBar`, `WeekBoard`). Read each component's guidelines before using it.
