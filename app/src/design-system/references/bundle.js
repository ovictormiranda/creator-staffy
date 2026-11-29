/* @ds-bundle: {"format":4,"namespace":"CreatorStaffy","components":[{"name":"Button"},{"name":"Chip"},{"name":"StepBadge"},{"name":"Card"},{"name":"StatCard"},{"name":"ProgressBar"},{"name":"SegmentedControl"},{"name":"SearchField"},{"name":"Avatar"},{"name":"Icon"},{"name":"IconButton"},{"name":"NavSidebar"},{"name":"InsightBanner"},{"name":"Heatmap"},{"name":"WeekBoard"},{"name":"TabBar"},{"name":"TextField"},{"name":"TextArea"},{"name":"Select"},{"name":"DatePicker"},{"name":"Checkbox"},{"name":"RadioGroup"},{"name":"Switch"},{"name":"Stepper"},{"name":"Modal"},{"name":"Toast"},{"name":"UploadDropzone"},{"name":"UploadProgress"},{"name":"EmptyState"},{"name":"SourceTag"},{"name":"ScriptItemCard"},{"name":"VideoReviewPlayer"},{"name":"Teleprompter"},{"name":"TimerCard"},{"name":"Scoreboard"},{"name":"StreakBadge"},{"name":"GoalRing"},{"name":"LevelProgress"},{"name":"AchievementCard"}]} */
(function () {
  var R = window.React, h = R.createElement;
  function cx() { return Array.prototype.filter.call(arguments, Boolean).join(" "); }
  function omit(p, keys) { var o = {}; for (var k in p) if (keys.indexOf(k) < 0) o[k] = p[k]; return o; }

  function Arrow(props) {
    var d = props.dir === "down" ? "M6 2v8M2.5 6.5 6 10l3.5-3.5" : props.dir === "right" ? "M2 8h12M9 3.5 13.5 8 9 12.5" : "M6 10V2M2.5 5.5 6 2l3.5 3.5";
    var vb = props.dir === "right" ? "0 0 16 16" : "0 0 12 12";
    return h("svg", { viewBox: vb, fill: "none", stroke: "currentColor", strokeWidth: 1.5, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true }, h("path", { d: d }));
  }

  function Button(p) {
    var variant = p.variant || "secondary", size = p.size || "md";
    var rest = omit(p, ["variant", "size", "iconRight", "icon", "block", "className", "children"]);
    return h("button", Object.assign({ type: "button" }, rest, {
      className: cx("cs-btn", "cs-btn-" + variant, size !== "md" && "cs-btn-" + size, p.block && "cs-btn-block", p.className)
    }), p.icon ? h(Icon, { name: p.icon, size: "sm" }) : null, p.children, p.iconRight ? h(Arrow, { dir: "right" }) : null);
  }

  function Chip(p) {
    var tone = p.tone || "neutral";
    var ic = p.icon || (tone === "success" ? "check" : tone === "danger" ? "close" : null);
    return h("span", { className: cx("cs-chip", "cs-chip-" + tone, p.className) },
      p.dot ? h("span", { className: "cs-chip-dot", "aria-hidden": true }) : null,
      ic ? h(Icon, { name: ic, size: "sm" }) : null, p.children);
  }

  function StepBadge(p) {
    return h("span", { className: cx("cs-step", "cs-step-" + (p.tone || "neutral"), p.size === "lg" && "cs-step-lg", p.className), "aria-label": p.label || ("Step " + p.n) }, p.n);
  }

  function Card(p) {
    var tone = p.tone || "paper";
    var rest = omit(p, ["tone", "hero", "className", "children", "as"]);
    return h(p.as || "div", Object.assign({}, rest, {
      className: cx("cs-card", tone !== "paper" && "cs-card-" + tone, p.hero && "cs-card-hero", p.className)
    }), p.children);
  }
  Card.Title = function (p) { return h("h3", { className: "cs-card-title" }, p.children); };
  Card.Text = function (p) { return h("p", { className: "cs-card-text" }, p.children); };

  function StatCard(p) {
    var trend = p.trend || "up";
    return h(Card, { className: cx("cs-stat", p.className) },
      h("span", { className: "cs-stat-label" }, p.label),
      h("span", { className: "cs-stat-value" }, p.value),
      p.delta != null ? h("span", { className: "cs-stat-foot" },
        h("span", { className: cx("cs-stat-delta", "cs-stat-" + trend) }, h(Arrow, { dir: trend }), p.delta),
        p.comparison || null) : null);
  }

  function ProgressBar(p) {
    var max = p.max || 100, pct = Math.max(0, Math.min(100, (p.value / max) * 100));
    return h("div", { className: cx("cs-bar", p.className), role: "meter", "aria-valuemin": 0, "aria-valuemax": max, "aria-valuenow": p.value, "aria-label": p.label },
      h("span", { className: "cs-bar-label" }, p.icon || null, p.label),
      h("span", { className: "cs-bar-track" }, h("span", { className: "cs-bar-fill", style: { width: pct + "%", display: "block" } })),
      h("span", { className: "cs-bar-value" }, p.display != null ? p.display : Math.round(pct) + "%"));
  }

  function SegmentedControl(p) {
    var opts = p.options || [];
    var st = R.useState(p.defaultValue != null ? p.defaultValue : (opts[0] && (opts[0].value || opts[0])));
    var value = p.value != null ? p.value : st[0];
    return h("div", { className: cx("cs-seg", p.className), role: "group", "aria-label": p.label },
      opts.map(function (o) {
        var v = o.value || o, l = o.label || o;
        return h("button", {
          key: v, type: "button", className: "cs-seg-opt", "aria-pressed": v === value ? "true" : "false",
          onClick: function () { st[1](v); if (p.onChange) p.onChange(v); }
        }, l);
      }));
  }

  function SearchField(p) {
    var rest = omit(p, ["shortcut", "className"]);
    return h("label", { className: cx("cs-search", p.className) },
      h("svg", { viewBox: "0 0 16 16", fill: "none", stroke: "currentColor", strokeWidth: 1.5, strokeLinecap: "round", "aria-hidden": true },
        h("circle", { cx: 7, cy: 7, r: 4.5 }), h("path", { d: "m10.5 10.5 3 3" })),
      h("input", Object.assign({ type: "search", "aria-label": p.placeholder || "Search" }, rest)),
      p.shortcut ? h("kbd", { className: "cs-kbd" }, p.shortcut) : null);
  }

  function Avatar(p) {
    var initials = p.initials || (p.name || "").split(/\s+/).map(function (w) { return w[0]; }).join("").slice(0, 2).toUpperCase();
    var disc = h("span", { className: cx("cs-avatar", p.size === "lg" && "cs-avatar-lg"), "aria-label": p.name, role: "img" }, initials);
    if (!p.showName) return disc;
    return h("span", { className: "cs-avatar-wrap" }, disc, h("span", { className: "cs-avatar-name" }, p.name));
  }


  var ICONS = {
    home: "M3.5 9 10 3.5 16.5 9v7a1 1 0 0 1-1 1h-3v-5h-5v5h-3a1 1 0 0 1-1-1z",
    calendar: "M4 5.5h12a1 1 0 0 1 1 1V16a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V6.5a1 1 0 0 1 1-1zM3 9h14M7 3.5v3M13 3.5v3",
    chart: "M4 16.5V10M8.5 16.5V6M13 16.5v-4M17 16.5V3.5M3 16.5h15",
    users: "M7.5 9.5a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM2.5 16.5c.5-2.8 2.5-4.5 5-4.5s4.5 1.7 5 4.5M13 4a2.6 2.6 0 0 1 0 5M14.5 12.2c1.6.5 2.7 2 3 4.3",
    settings: "M10 12.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM10 2.5v2M10 15.5v2M2.5 10h2M15.5 10h2M4.7 4.7l1.4 1.4M13.9 13.9l1.4 1.4M4.7 15.3l1.4-1.4M13.9 6.1l1.4-1.4",
    plus: "M10 4v12M4 10h12",
    bell: "M5 13.5V9a5 5 0 0 1 10 0v4.5l1.5 2h-13zM8.5 17.5h3",
    message: "M3.5 5a1.5 1.5 0 0 1 1.5-1.5h10A1.5 1.5 0 0 1 16.5 5v7a1.5 1.5 0 0 1-1.5 1.5H8l-4.5 3z",
    edit: "M12.5 4.5l3 3L7 16H4v-3zM11 6l3 3",
    spark: "M10 3v4M10 13v4M3 10h4M13 10h4M5.5 5.5l2 2M12.5 12.5l2 2M5.5 14.5l2-2M12.5 7.5l2-2",
    close: "M5 5l10 10M15 5 5 15",
    bag: "M4.5 7h11l-.8 9.2a1 1 0 0 1-1 .8H6.3a1 1 0 0 1-1-.8zM7.5 7V6a2.5 2.5 0 0 1 5 0v1",
    play: "M6.5 4.2v11.6a.6.6 0 0 0 .9.5l9.3-5.8a.6.6 0 0 0 0-1L7.4 3.7a.6.6 0 0 0-.9.5z",
    pause: "M7 4v12M13 4v12",
    volume: "M3.5 7.5h3l4-3.5v12l-4-3.5h-3zM13.5 7.5a3.5 3.5 0 0 1 0 5M15.5 5a7 7 0 0 1 0 10",
    mute: "M3.5 7.5h3l4-3.5v12l-4-3.5h-3zM13.5 8l4 4M17.5 8l-4 4",
    chevronLeft: "M12.5 4.5 7 10l5.5 5.5",
    chevronRight: "M7.5 4.5 13 10l-5.5 5.5",
    chevronDown: "M5 7.5l5 5 5-5",
    check: "M4 10.5l4 4 8-9",
    more: "M4.6 10h.8M9.6 10h.8M14.6 10h.8",
    download: "M10 3.5v9M6 9l4 4 4-4M4 16.5h12",
    copy: "M7.5 7.5h8v9h-8zM4.5 12.5v-9h8",
    upload: "M10 13V4M6 7.5 10 3.5l4 4M4 16.5h12",
    link: "M8.5 11.5a3 3 0 0 0 4.2 0l2.6-2.6a3 3 0 0 0-4.2-4.2l-1 1M11.5 8.5a3 3 0 0 0-4.2 0l-2.6 2.6a3 3 0 0 0 4.2 4.2l1-1",
    minus: "M4 10h12",
    clock: "M10 17a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM10 6v4l2.5 2",
    flame: "M10 17.5c3 0 5-2 5-5 0-3.5-3-5-3.5-8.5C9 6 8 8 8.5 10 7 9.5 6.5 8 6.5 7 5.5 8.5 5 10.5 5 12.5c0 3 2 5 5 5z",
    trophy: "M6.5 3.5h7v4a3.5 3.5 0 0 1-7 0zM6.5 5H4a2.5 2.5 0 0 0 2.6 3M13.5 5H16a2.5 2.5 0 0 1-2.6 3M10 11v3M7 16.5h6",
    lock: "M5.5 9h9a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1h-9a1 1 0 0 1-1-1v-6a1 1 0 0 1 1-1zM7 9V6.5a3 3 0 0 1 6 0V9",
    grip: "M7.2 5h.6M12.2 5h.6M7.2 10h.6M12.2 10h.6M7.2 15h.6M12.2 15h.6",
    video: "M3.5 5.5h9a1 1 0 0 1 1 1v7a1 1 0 0 1-1 1h-9a1 1 0 0 1-1-1v-7a1 1 0 0 1 1-1zM13.5 9l4-2.5v7l-4-2.5",
    alert: "M10 3.5l7 12.5H3zM10 8.5v3.5M10 14.2h.01",
    info: "M10 17a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM10 9v4.5M10 6.5h.01",
    refresh: "M16 10a6 6 0 1 1-1.8-4.3M16 3.5v3h-3",
    list: "M7 5.5h9.5M7 10h9.5M7 14.5h9.5M3.5 5.5h.01M3.5 10h.01M3.5 14.5h.01",
    trash: "M4 6h12M8 6V4.5h4V6M5.5 6l.7 10a1 1 0 0 0 1 .9h5.6a1 1 0 0 0 1-.9l.7-10",
    arrowUp: "M10 16V4M5.5 8.5 10 4l4.5 4.5",
    arrowDown: "M10 4v12M5.5 11.5 10 16l4.5-4.5",
    textSmall: "M4 15l3.5-9 3.5 9M5.2 12h4.6M13 15h4",
    textLarge: "M3 16l4.5-12 4.5 12M4.6 12h5.8M14 10h4M16 8v4",
    exit: "M8 4.5H5a1 1 0 0 0-1 1v9a1 1 0 0 0 1 1h3M12 6.5l3.5 3.5-3.5 3.5M15.5 10H8"
  };
  function Icon(p) {
    return h("svg", { className: cx("cs-icon", p.size === "sm" && "cs-icon-sm", p.className), viewBox: "0 0 20 20", fill: "none", stroke: "currentColor", strokeWidth: 1.5, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": p.label ? undefined : true, role: p.label ? "img" : undefined, "aria-label": p.label },
      h("path", { d: ICONS[p.name] || ICONS.spark }));
  }
  Icon.names = Object.keys(ICONS);

  function IconButton(p) {
    var rest = omit(p, ["icon", "count", "label", "className", "size", "variant"]);
    return h("button", Object.assign({ type: "button", "aria-label": p.label + (p.count ? ", " + p.count + " novas" : ""), title: p.label }, rest, {
      className: cx("cs-iconbtn", p.size && p.size !== "md" && "cs-iconbtn-" + p.size, p.variant === "ghost" && "cs-iconbtn-ghost", p.className) }),
      h(Icon, { name: p.icon, size: p.size === "lg" || p.size === "auto" ? undefined : "sm" }),
      p.count ? h("span", { className: "cs-count", "aria-hidden": true }, p.count > 99 ? "99+" : p.count) : null);
  }

  function NavSidebar(p) {
    return h("nav", { className: cx("cs-nav", p.collapse === "auto" && "cs-nav-auto", p.className), "aria-label": p.label || "Principal" },
      p.brand ? h("div", { className: "cs-nav-brand" }, p.brand) : null,
      (p.sections || []).map(function (sec, i) {
        return h("div", { key: i, className: "cs-nav-section" },
          sec.title ? h("div", { className: "cs-nav-title" }, sec.title) : null,
          sec.items.map(function (it) {
            return h("button", { key: it.label, type: "button", className: "cs-nav-item", title: it.label, "aria-current": it.active ? "page" : undefined, onClick: it.onClick },
              it.icon ? h(Icon, { name: it.icon }) : null, h("span", { className: "cs-nav-label" }, it.label),
              it.badge ? h("span", { className: "cs-nav-dot", "aria-label": "new" }) : null);
          }));
      }),
      p.footer ? h("div", { className: "cs-nav-foot" }, p.footer) : null);
  }

  function InsightBanner(p) {
    var st = R.useState(true);
    if (!st[0]) return null;
    return h("div", { className: cx("cs-insight", p.className), role: "status" },
      p.badge ? h(Chip, { tone: "acid" }, p.badge) : null,
      h("span", { className: "cs-insight-text" }, p.children),
      p.action ? h(Button, { variant: "secondary", size: "sm", iconRight: true, onClick: p.onAction }, p.action) : null,
      p.dismissible !== false ? h("button", { type: "button", className: "cs-insight-x", "aria-label": "Dismiss", onClick: function () { st[1](false); if (p.onDismiss) p.onDismiss(); } }, h(Icon, { name: "close", size: "sm" })) : null);
  }

  function Heatmap(p) {
    var cols = p.cols || [], rows = p.rows || [], data = p.data || [];
    var hl = p.highlight || [];
    function lvl(v) { return v >= 0.7 ? 3 : v >= 0.4 ? 2 : v >= 0.15 ? 1 : 0; }
    var grid = [h("span", { key: "c" })].concat(cols.map(function (c) { return h("span", { key: "h" + c, className: "cs-heat-col" }, c); }));
    rows.forEach(function (r, ri) {
      grid.push(h("span", { key: "r" + r, className: "cs-heat-row" }, r));
      cols.forEach(function (c, ci) {
        var v = (data[ri] || [])[ci] || 0;
        grid.push(h("span", { key: r + c, className: "cs-heat-cell cs-heat-l" + lvl(v), "data-hl": hl[0] === ri && hl[1] === ci ? "true" : undefined, title: r + " " + c + ": " + Math.round(v * 100) + "%" }));
      });
    });
    return h("div", { className: p.className },
      p.legend !== false ? h("div", { className: "cs-heat-legend" },
        h("span", null, h("i", { className: "cs-heat-l1" }), "Under 40%"),
        h("span", null, h("i", { className: "cs-heat-l2" }), "40–70%"),
        h("span", null, h("i", { className: "cs-heat-l3" }), "Over 70%")) : null,
      h("div", { className: "cs-heat", role: "img", "aria-label": p.label || "Activity heatmap", style: { gridTemplateColumns: "40px repeat(" + cols.length + ", 1fr)" } }, grid));
  }

  var STATUS_TONE = { scheduled: "ink", posted: "acid", draft: "outline", review: "neutral" };
  function WeekBoard(p) {
    var days = p.days || [];
    return h("div", { className: cx("cs-week", p.className), style: { gridTemplateColumns: "repeat(" + days.length + ", minmax(0, 1fr))" } },
      days.map(function (d, i) {
        return h("div", { key: i, className: "cs-week-day", "data-today": d.today ? "true" : undefined },
          h("div", { className: "cs-week-head" }, h("b", null, d.date), d.label),
          h("div", { className: "cs-week-col" },
            (d.posts && d.posts.length) ? d.posts.map(function (post, j) {
              return h("div", { key: j, className: "cs-post" },
                h("div", { className: "cs-post-top" }, h("span", null, post.platform + " · " + post.time),
                  post.status ? h(Chip, { tone: STATUS_TONE[post.status.toLowerCase()] || "neutral" }, post.status) : null),
                h("p", { className: "cs-post-title" }, post.title));
            }) : h("span", { className: "cs-week-empty" }, p.emptyText || "Nothing planned")));
      }));
  }

  function TabBar(p) {
    var items = p.items || [];
    var st = R.useState(p.defaultValue || (items[0] && items[0].value));
    var value = p.value != null ? p.value : st[0];
    return h("nav", { className: cx("cs-tabbar", p.responsive && "cs-tabbar-auto", p.className), "aria-label": p.label || "Principal" },
      items.map(function (it) {
        return h("button", { key: it.value, type: "button", className: "cs-tab", "aria-current": it.value === value ? "page" : undefined,
          onClick: function () { st[1](it.value); if (p.onChange) p.onChange(it.value); } },
          h(Icon, { name: it.icon }), it.label);
      }));
  }


  /* ---------- helpers ---------- */
  var useState = R.useState, useEffect = R.useEffect, useRef = R.useRef;
  var uid = 0;
  function useId(prefix) { var r = useRef(null); if (r.current == null) r.current = (prefix || "cs") + "-" + (++uid); return r.current; }
  function fmtClock(sec) {
    sec = Math.max(0, Math.floor(sec || 0));
    var hh = Math.floor(sec / 3600), mm = Math.floor((sec % 3600) / 60), ss = sec % 60;
    var p2 = function (n) { return (n < 10 ? "0" : "") + n; };
    return hh > 0 ? hh + ":" + p2(mm) + ":" + p2(ss) : mm + ":" + p2(ss);
  }
  function fmtDur(sec) {
    sec = Math.max(0, Math.round(sec || 0));
    var hh = Math.floor(sec / 3600), mm = Math.floor((sec % 3600) / 60);
    if (hh) return hh + "h " + (mm < 10 ? "0" : "") + mm + "min";
    if (mm) return mm + "min";
    return sec + "s";
  }
  function fmtBytes(b) {
    if (b == null) return "";
    var u = ["B", "KB", "MB", "GB"], i = 0;
    while (b >= 1024 && i < u.length - 1) { b /= 1024; i++; }
    return (i >= 2 ? b.toFixed(1) : Math.round(b)).toString().replace(".", ",") + " " + u[i];
  }
  function fmtEta(sec) {
    if (sec == null) return "";
    if (sec < 60) return "menos de 1 min restante";
    var m = Math.round(sec / 60);
    return m >= 60 ? fmtDur(sec) + " restantes" : m + " min restantes";
  }

  /* ---------- Field family ---------- */
  function FieldShell(p, control) {
    return h("div", { className: cx("cs-field", p.className) },
      p.label ? h("label", { className: "cs-field-label", htmlFor: p.id }, p.label, p.optional ? h("em", null, " (opcional)") : null) : null,
      control,
      (p.error || p.help || p.counter) ? h("div", { className: "cs-field-help", id: p.id + "-help" },
        p.error ? h("span", { className: "cs-field-error" }, h(Icon, { name: "alert", size: "sm" }), p.error) : h("span", null, p.help || ""),
        p.counter || null) : null);
  }
  function TextField(p) {
    var id = useId("tf"); id = p.id || id;
    var rest = omit(p, ["label", "help", "error", "icon", "className", "optional", "id"]);
    return FieldShell(Object.assign({}, p, { id: id }),
      h("div", { className: "cs-control", "data-invalid": p.error ? "true" : undefined, "data-disabled": p.disabled ? "true" : undefined },
        p.icon ? h(Icon, { name: p.icon }) : null,
        h("input", Object.assign({ id: id, type: "text", "aria-invalid": p.error ? true : undefined, "aria-describedby": (p.error || p.help) ? id + "-help" : undefined }, rest))));
  }
  function TextArea(p) {
    var id = useId("ta"); id = p.id || id;
    var st = useState(p.defaultValue || "");
    var value = p.value != null ? p.value : st[0];
    var over = p.maxLength && value.length > p.maxLength;
    var rest = omit(p, ["label", "help", "error", "className", "optional", "id", "maxLength", "value", "defaultValue", "onChange"]);
    var err = p.error || (over ? "Passou do limite de " + p.maxLength + " caracteres" : null);
    return FieldShell(Object.assign({}, p, { id: id, error: err, counter: p.maxLength ? h("span", { "aria-live": "polite" }, value.length + "/" + p.maxLength) : null }),
      h("div", { className: "cs-control cs-control-area", "data-invalid": err ? "true" : undefined, "data-disabled": p.disabled ? "true" : undefined },
        h("textarea", Object.assign({ id: id, rows: p.rows || 4, value: value, "aria-invalid": err ? true : undefined, "aria-describedby": id + "-help",
          onChange: function (e) { st[1](e.target.value); if (p.onChange) p.onChange(e); } }, rest))));
  }
  function Select(p) {
    var id = useId("sel"); id = p.id || id;
    var rest = omit(p, ["label", "help", "error", "className", "optional", "id", "options", "placeholder"]);
    return FieldShell(Object.assign({}, p, { id: id }),
      h("div", { className: "cs-control", "data-invalid": p.error ? "true" : undefined, "data-disabled": p.disabled ? "true" : undefined },
        h("select", Object.assign({ id: id, "aria-invalid": p.error ? true : undefined }, rest),
          p.placeholder ? h("option", { value: "", disabled: true }, p.placeholder) : null,
          (p.options || []).map(function (o) { var v = o.value != null ? o.value : o; return h("option", { key: v, value: v }, o.label || o); })),
        h(Icon, { name: "chevronDown" })));
  }
  function DatePicker(p) {
    var id = useId("dt"); id = p.id || id;
    var rest = omit(p, ["label", "help", "error", "className", "optional", "id"]);
    return FieldShell(Object.assign({}, p, { id: id }),
      h("div", { className: "cs-control", "data-invalid": p.error ? "true" : undefined, "data-disabled": p.disabled ? "true" : undefined },
        h("input", Object.assign({ id: id, type: "date", "aria-invalid": p.error ? true : undefined }, rest)),
        h(Icon, { name: "calendar" })));
  }
  function Checkbox(p) {
    var rest = omit(p, ["label", "help", "className", "size"]);
    return h("label", { className: cx("cs-check", p.size === "lg" && "cs-check-lg", p.className), "data-disabled": p.disabled ? "true" : undefined },
      h("input", Object.assign({ type: "checkbox" }, rest)),
      h("span", { className: "cs-check-box", "aria-hidden": true }, h(Icon, { name: "check" })),
      p.label != null ? h("span", { className: "cs-check-text" }, p.label, p.help ? h("small", null, p.help) : null) : null);
  }
  function RadioGroup(p) {
    var name = useId("rg");
    var st = useState(p.defaultValue);
    var value = p.value != null ? p.value : st[0];
    return h("fieldset", { className: cx("cs-radiogroup cs-field", p.className), disabled: p.disabled },
      p.label ? h("legend", { className: "cs-field-label" }, p.label) : null,
      (p.options || []).map(function (o) {
        var v = o.value != null ? o.value : o;
        return h("label", { key: v, className: "cs-check cs-check-radio", "data-disabled": (p.disabled || o.disabled) ? "true" : undefined },
          h("input", { type: "radio", name: p.name || name, value: v, checked: value === v, disabled: o.disabled,
            onChange: function () { st[1](v); if (p.onChange) p.onChange(v); } }),
          h("span", { className: "cs-check-box", "aria-hidden": true }),
          h("span", { className: "cs-check-text" }, o.label || o, o.help ? h("small", null, o.help) : null));
      }),
      p.error ? h("div", { className: "cs-field-help" }, h("span", { className: "cs-field-error" }, h(Icon, { name: "alert", size: "sm" }), p.error)) : null);
  }
  function Switch(p) {
    var rest = omit(p, ["label", "help", "className"]);
    return h("label", { className: cx("cs-switch", p.className), "data-disabled": p.disabled ? "true" : undefined },
      h("span", { className: "cs-check-text" }, p.label, p.help ? h("small", null, p.help) : null),
      h("input", Object.assign({ type: "checkbox", role: "switch" }, rest)),
      h("span", { className: "cs-switch-track", "aria-hidden": true }));
  }
  function Stepper(p) {
    var id = useId("st");
    var min = p.min != null ? p.min : 0, max = p.max != null ? p.max : 999, step = p.step || 1;
    var st = useState(p.defaultValue != null ? p.defaultValue : min);
    var value = p.value != null ? p.value : st[0];
    function set(v) { v = Math.max(min, Math.min(max, v)); st[1](v); if (p.onChange) p.onChange(v); }
    return FieldShell(Object.assign({}, p, { id: id }),
      h("div", { className: "cs-stepper", "data-disabled": p.disabled ? "true" : undefined },
        h("button", { type: "button", className: "cs-stepper-btn", "aria-label": "Diminuir", disabled: p.disabled || value <= min, onClick: function () { set(value - step); } }, h(Icon, { name: "minus" })),
        h("input", { id: id, className: "cs-stepper-value", type: "text", inputMode: "numeric", value: value, disabled: p.disabled, "aria-valuemin": min, "aria-valuemax": max,
          onChange: function (e) { var n = parseInt(e.target.value.replace(/\D/g, ""), 10); set(isNaN(n) ? min : n); } }),
        h("button", { type: "button", className: "cs-stepper-btn", "aria-label": "Aumentar", disabled: p.disabled || value >= max, onClick: function () { set(value + step); } }, h(Icon, { name: "plus" }))));
  }

  /* ---------- Modal / Sheet ---------- */
  function Modal(p) {
    var ref = useRef(null), tid = useId("dlg");
    useEffect(function () {
      if (!p.open) return;
      var prev = document.activeElement;
      var el = ref.current;
      var f = el && el.querySelector("textarea, input, select, button:not([data-close])");
      if (f && p.autoFocus !== false) f.focus({ preventScroll: true });
      function onKey(e) { if (e.key === "Escape" && p.onClose) p.onClose(); }
      document.addEventListener("keydown", onKey);
      return function () { document.removeEventListener("keydown", onKey); if (prev && prev.focus) prev.focus({ preventScroll: true }); };
    }, [p.open]);
    if (!p.open) return null;
    var variant = p.variant || "auto";
    return h("div", { className: cx("cs-overlay", "cs-overlay-" + variant, p.contained && "cs-contained"),
      onMouseDown: function (e) { if (e.target === e.currentTarget && p.onClose) p.onClose(); } },
      h("div", { ref: ref, className: "cs-dialog", role: "dialog", "aria-modal": "true", "aria-labelledby": tid },
        h("span", { className: "cs-dialog-handle", "aria-hidden": true }),
        h("div", { className: "cs-dialog-head" },
          h("div", { style: { flex: 1 } }, h("h2", { id: tid, className: "cs-dialog-title" }, p.title), p.description ? h("p", { className: "cs-dialog-desc" }, p.description) : null),
          p.onClose ? h(IconButton, { icon: "close", label: "Fechar", variant: "ghost", size: "auto", "data-close": true, onClick: p.onClose }) : null),
        h("div", { className: "cs-dialog-body" }, p.children),
        p.actions ? h("div", { className: "cs-dialog-actions" }, p.actions) : null));
  }

  /* ---------- Toast ---------- */
  var toastList = [], toastSubs = [], toastSeq = 0;
  function toastEmit() { toastSubs.forEach(function (f) { f(toastList.slice()); }); }
  function dismissToast(id) { toastList = toastList.filter(function (t) { return t.id !== id; }); toastEmit(); }
  function toast(opts) {
    if (typeof opts === "string") opts = { message: opts };
    var t = Object.assign({ id: ++toastSeq, tone: "info", duration: 5000 }, opts);
    toastList = toastList.concat([t]).slice(-3);
    toastEmit();
    if (t.duration) setTimeout(function () { dismissToast(t.id); }, t.duration);
    return t.id;
  }
  var TOAST_ICON = { success: "check", error: "alert", info: "info" };
  function Toast(p) {
    var tone = p.tone || "info";
    return h("div", { className: cx("cs-toast", "cs-toast-" + tone, p.className), role: tone === "error" ? "alert" : "status" },
      h(Icon, { name: TOAST_ICON[tone] || "info" }),
      h("span", { className: "cs-toast-msg" }, p.message || p.children),
      p.action ? h("button", { type: "button", className: "cs-toast-action", onClick: p.onAction }, p.action) : null,
      p.onClose ? h("button", { type: "button", className: "cs-toast-x", "aria-label": "Fechar aviso", onClick: p.onClose }, h(Icon, { name: "close", size: "sm" })) : null);
  }
  function ToastViewport(p) {
    var st = useState(toastList.slice());
    useEffect(function () { toastSubs.push(st[1]); return function () { toastSubs = toastSubs.filter(function (f) { return f !== st[1]; }); }; }, []);
    return h("div", { className: cx("cs-toasts", p.contained && "cs-contained"), "aria-live": "polite" },
      st[0].map(function (t) {
        return h(Toast, { key: t.id, tone: t.tone, message: t.message, action: t.action,
          onAction: function () { if (t.onAction) t.onAction(); dismissToast(t.id); },
          onClose: function () { dismissToast(t.id); } });
      }));
  }

  /* ---------- Upload ---------- */
  function UploadDropzone(p) {
    var id = useId("up");
    var over = useState(false), err = useState(null);
    var maxSize = p.maxSize || 3 * 1024 * 1024 * 1024;
    function take(list) {
      var files = Array.prototype.slice.call(list || []);
      var bad = files.filter(function (f) { return f.size > maxSize || (p.accept === "video/*" && f.type && f.type.indexOf("video/") !== 0); });
      if (bad.length) { err[1](bad[0].size > maxSize ? "“" + bad[0].name + "” passa de " + fmtBytes(maxSize) + "." : "“" + bad[0].name + "” não é um vídeo."); }
      else err[1](null);
      var ok = files.filter(function (f) { return bad.indexOf(f) < 0; });
      if (ok.length && p.onFiles) p.onFiles(ok);
    }
    var error = p.error || err[0];
    return h("div", { className: cx("cs-drop", p.className), "data-over": over[0] ? "true" : undefined, "data-invalid": error ? "true" : undefined, "data-disabled": p.disabled ? "true" : undefined,
      onDragOver: function (e) { if (p.disabled) return; e.preventDefault(); over[1](true); },
      onDragLeave: function () { over[1](false); },
      onDrop: function (e) { e.preventDefault(); over[1](false); if (!p.disabled) take(e.dataTransfer.files); } },
      h("span", { className: "cs-drop-icon" }, h(Icon, { name: "upload" })),
      h("p", { className: "cs-drop-title" },
        h("span", { className: "cs-drop-hint-mouse" }, p.titleMouse || "Arraste os vídeos para cá"),
        h("span", { className: "cs-drop-hint-touch" }, p.titleTouch || "Envie seus vídeos")),
      h("p", { className: "cs-drop-help" }, p.help || "MP4 ou MOV, até " + fmtBytes(maxSize) + " por arquivo"),
      h("input", { id: id, type: "file", accept: p.accept || "video/*", multiple: p.multiple !== false, disabled: p.disabled, onChange: function (e) { take(e.target.files); e.target.value = ""; } }),
      h("label", { htmlFor: id, className: "cs-btn cs-btn-primary cs-btn-auto", style: { cursor: p.disabled ? "not-allowed" : "pointer" } }, h(Icon, { name: "upload", size: "sm" }), p.buttonLabel || "Selecionar vídeos"),
      error ? h("span", { className: "cs-field-error", role: "alert", style: { fontSize: "13px" } }, h(Icon, { name: "alert", size: "sm" }), error) : null);
  }
  function UploadProgress(p) {
    var status = p.status || "uploading";
    var pct = p.size ? Math.min(100, Math.round((p.loaded || 0) / p.size * 100)) : Math.round((p.progress || 0) * 100);
    var meta;
    if (status === "done") meta = [h(Chip, { key: "c", tone: "success" }, "Enviado"), h("span", { key: "s" }, fmtBytes(p.size))];
    else if (status === "error") meta = [h("span", { key: "e", className: "cs-field-error" }, h(Icon, { name: "alert", size: "sm" }), p.error || "Falha no envio"), h("span", { key: "s" }, pct + "% enviado")];
    else meta = [h("b", { key: "p" }, pct + "%"), h("span", { key: "s" }, fmtBytes(p.loaded) + " de " + fmtBytes(p.size)),
      h("span", { key: "t" }, status === "paused" ? "Pausado" : fmtEta(p.eta))];
    var acts = [];
    if (status === "uploading") acts.push(h(IconButton, { key: "pa", icon: "pause", label: "Pausar envio", size: "auto", variant: "ghost", onClick: p.onPause }));
    if (status === "paused") acts.push(h(IconButton, { key: "re", icon: "play", label: "Retomar envio", size: "auto", variant: "ghost", onClick: p.onResume }));
    if (status === "error") acts.push(h(Button, { key: "rt", variant: "secondary", size: "auto", icon: "refresh", onClick: p.onRetry }, "Tentar de novo"));
    if (status !== "done") acts.push(h(IconButton, { key: "ca", icon: "close", label: "Cancelar envio", size: "auto", variant: "ghost", onClick: p.onCancel }));
    return h("div", { className: cx("cs-up", p.className), "data-status": status },
      h("span", { className: "cs-up-thumb" }, h(Icon, { name: "video" })),
      h("div", { className: "cs-up-main" },
        h("span", { className: "cs-up-name", title: p.name }, p.name),
        status !== "done" ? h("span", { className: "cs-up-track", role: "progressbar", "aria-valuenow": pct, "aria-valuemin": 0, "aria-valuemax": 100, "aria-label": "Envio de " + p.name },
          h("span", { className: "cs-up-fill", style: { width: pct + "%" } })) : null,
        h("span", { className: "cs-up-meta" }, meta)),
      h("div", { className: "cs-up-actions" }, acts));
  }

  /* ---------- EmptyState ---------- */
  function EmptyState(p) {
    return h("div", { className: cx("cs-empty", p.className) },
      h("span", { className: "cs-empty-icon" }, h(Icon, { name: p.icon || "spark" })),
      h("h3", { className: "cs-empty-title" }, p.title),
      p.text ? h("p", { className: "cs-empty-text" }, p.text) : null,
      p.action ? h(Button, { variant: p.actionVariant || "primary", size: "auto", onClick: p.onAction, icon: p.actionIcon }, p.action) : null);
  }

  /* ---------- SourceTag ---------- */
  var SRC = {
    ref: { label: "Ref", icon: "play", title: "Veio de um viral de referência" },
    padrao: { label: "Padrão", icon: null, title: "Texto padrão do modelo" },
    ia: { label: "IA", icon: "spark", title: "Gerado pela IA" },
    editado: { label: "Editado", icon: "edit", title: "Editado pela creator" },
    comentario: { label: "Comentário", icon: "message", title: "Veio de um comentário do público" }
  };
  function SourceTag(p) {
    var key = (p.source || "padrao").normalize ? (p.source || "padrao").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase() : p.source;
    var s = SRC[key] || SRC.padrao;
    var tag = h("span", { className: cx("cs-src", "cs-src-" + (SRC[key] ? key : "padrao"), p.className), title: s.title },
      s.icon ? h(Icon, { name: s.icon, size: "sm" }) : null, p.children || s.label);
    if (!p.inUse) return tag;
    return h("span", { className: "cs-src-group" }, tag, h(Chip, { tone: "acid", dot: true }, "Em uso"));
  }

  /* ---------- Menu (… button) ---------- */
  function Menu(p) {
    var open = useState(!!p.defaultOpen), ref = useRef(null);
    useEffect(function () {
      if (!open[0]) return;
      function close(e) { if (ref.current && !ref.current.contains(e.target)) open[1](false); }
      function key(e) { if (e.key === "Escape") open[1](false); }
      document.addEventListener("pointerdown", close); document.addEventListener("keydown", key);
      return function () { document.removeEventListener("pointerdown", close); document.removeEventListener("keydown", key); };
    }, [open[0]]);
    return h("div", { className: cx("cs-menu-wrap", p.className), ref: ref },
      h(IconButton, { icon: "more", label: p.label || "Mais ações", size: "auto", variant: "ghost", "aria-haspopup": "menu", "aria-expanded": open[0], onClick: function () { open[1](!open[0]); } }),
      open[0] ? h("div", { className: cx("cs-menu", p.up && "cs-menu-up"), role: "menu" },
        p.items.map(function (it, i) {
          return h("button", { key: i, type: "button", role: "menuitem", className: "cs-menu-item", disabled: it.disabled,
            onClick: function () { open[1](false); if (it.onClick) it.onClick(); } },
            it.icon ? h(Icon, { name: it.icon }) : null, it.label, it.note ? h("small", null, it.note) : null);
        })) : null);
  }

  /* ---------- ScriptItemCard ---------- */
  var KIND = { gancho: "Gancho", modulo: "Módulo", cta: "CTA" };
  function ScriptItemCard(p) {
    var vs = useState(p.versions || [{ text: "" }]);
    var idx = useState(p.defaultIndex || 0);
    var editing = useState(false), draft = useState(null), gen = useState(false);
    var versions = vs[0], i = Math.min(idx[0], versions.length - 1), v = versions[i] || {};
    var isHook = (p.kind || "gancho") === "gancho";
    var generating = gen[0] || p.state === "generating";
    function go(d) { idx[1]((i + d + versions.length) % versions.length); }
    function startEdit() { draft[1]({ text: v.text || "", headline: v.headline || "", firstSecond: v.firstSecond || "" }); editing[1](true); }
    function save() {
      var nv = versions.slice(); nv[i] = Object.assign({}, v, draft[0], { source: "editado" });
      vs[1](nv); editing[1](false); if (p.onChange) p.onChange(nv, i);
    }
    function generate() {
      if (generating) return;
      gen[1](true);
      var done = function (nvItem) {
        var nv = versions.concat([Object.assign({ source: "ia" }, nvItem)]);
        vs[1](nv); idx[1](nv.length - 1); gen[1](false); if (p.onChange) p.onChange(nv, nv.length - 1);
      };
      var r = p.onGenerate ? p.onGenerate(v, i) : null;
      if (r && r.then) r.then(done, function () { gen[1](false); });
      else setTimeout(function () { done({ text: "Nova versão: " + (v.text || ""), headline: v.headline, firstSecond: v.firstSecond }); }, 1400);
    }
    var editingNow = editing[0] || p.state === "editing";
    var d = draft[0] || { text: v.text || "", headline: v.headline || "", firstSecond: v.firstSecond || "" };
    function setD(k) { return function (e) { var o = Object.assign({}, d); o[k] = e.target.value; draft[1](o); }; }
    var menuItems = [
      { label: "Editar", icon: "edit", onClick: startEdit },
      { label: "Gerar nova versão com IA", icon: "spark", onClick: generate, disabled: generating },
      { label: "Mover para cima", icon: "arrowUp", onClick: p.onMoveUp, disabled: !p.onMoveUp },
      { label: "Mover para baixo", icon: "arrowDown", onClick: p.onMoveDown, disabled: !p.onMoveDown },
      { label: "Remover", icon: "trash", onClick: p.onRemove, disabled: p.required || !p.onRemove, note: p.required ? "Obrigatório" : null }
    ];
    return h("article", Object.assign({ className: cx("cs-script", p.className), "aria-label": (p.label || KIND[p.kind || "gancho"]) + (p.title ? ": " + p.title : "") }, p.dragProps || {}),
      h("button", Object.assign({ type: "button", className: "cs-script-grip", "aria-label": "Arrastar para reordenar" }, p.gripProps || {}), h(Icon, { name: "grip" })),
      h("div", { className: "cs-script-main" },
        h("div", { className: "cs-script-head" },
          h("div", { className: "cs-script-titles" },
            h("span", { className: "cs-script-kind" }, p.label || KIND[p.kind || "gancho"]),
            p.title ? h("h3", { className: "cs-script-title" }, p.title) : null),
          h("div", { className: "cs-script-tags" },
            p.required ? h(Chip, { tone: "outline", icon: "lock" }, "Obrigatório") : null,
            h(SourceTag, { source: v.source || "padrao", inUse: p.inUse }))),
        generating ? h("div", { className: "cs-script-gen", role: "status" }, h(Icon, { name: "refresh", className: "cs-spin" }), "Gerando nova versão…") : null,
        editingNow ? h("div", { className: "cs-script-edit" },
          h(TextArea, { label: "Texto", value: d.text, onChange: setD("text"), rows: 4 }),
          isHook ? h(TextField, { label: "Headline", value: d.headline, onChange: setD("headline") }) : null,
          isHook ? h(TextField, { label: "Ação do 1º segundo", value: d.firstSecond, onChange: setD("firstSecond") }) : null,
          h("div", { className: "cs-script-edit-actions" },
            h(Button, { variant: "ghost", size: "auto", onClick: function () { editing[1](false); } }, "Cancelar"),
            h(Button, { variant: "primary", size: "auto", onClick: save }, "Salvar versão")))
        : h(React.Fragment, null,
          h("p", { className: "cs-script-text" }, v.text),
          (isHook && (v.headline || v.firstSecond)) ? h("div", { className: "cs-script-meta" },
            v.headline ? h("div", null, h("span", null, "Headline"), v.headline) : null,
            v.firstSecond ? h("div", null, h("span", null, "Ação do 1º segundo"), v.firstSecond) : null) : null,
          p.reference ? h("a", { className: "cs-script-ref", href: p.reference.href || "#", target: "_blank", rel: "noreferrer" }, h(Icon, { name: "link", size: "sm" }), p.reference.label || "Ver vídeo de referência") : null),
        h("div", { className: "cs-script-foot" },
          h("div", { className: "cs-script-versions" },
            h(Button, { variant: "ghost", size: "auto", disabled: versions.length < 2 || editingNow, onClick: function () { go(-1); }, "aria-label": "Versão anterior" }, h(Icon, { name: "chevronLeft", size: "sm" }), h("span", { className: "cs-wide-only" }, "Anterior")),
            h("span", { className: "cs-script-vcount", "aria-live": "polite" }, "versão " + (i + 1) + " de " + versions.length),
            h(Button, { variant: "ghost", size: "auto", disabled: versions.length < 2 || editingNow, onClick: function () { go(1); }, "aria-label": "Trocar versão" }, h("span", { className: "cs-wide-only" }, "Trocar"), h(Icon, { name: "chevronRight", size: "sm" }))),
          h("div", { className: "cs-script-actions" },
            h(Button, { variant: "secondary", size: "auto", icon: "edit", disabled: editingNow, onClick: startEdit }, "Editar"),
            h(Button, { variant: "secondary", size: "auto", icon: "spark", disabled: generating || editingNow, onClick: generate }, generating ? "Gerando…" : "IA"),
            p.onRemove || p.required ? h(IconButton, { icon: "trash", label: p.required ? "Obrigatório, não pode remover" : "Remover", size: "auto", variant: "ghost", disabled: p.required, onClick: p.onRemove }) : null),
          h(Menu, { className: "cs-script-menu", items: menuItems, up: p.menuUp, label: "Mais ações" }))));
  }

  function ScriptItemList(p) {
    var st = useState(p.items || []), drag = useState(null), over = useState(null);
    var items = st[0];
    function move(from, to) {
      if (to < 0 || to >= items.length || from === to) return;
      var n = items.slice(); var it = n.splice(from, 1)[0]; n.splice(to, 0, it);
      st[1](n); if (p.onReorder) p.onReorder(n);
    }
    function remove(i) { var n = items.slice(); n.splice(i, 1); st[1](n); if (p.onReorder) p.onReorder(n); }
    return h("ol", { className: cx("cs-scriptlist", p.className), "aria-label": p.label || "Roteiro" },
      items.map(function (it, i) {
        return h("li", { key: it.id || i },
          h(ScriptItemCard, Object.assign({}, it, {
            "data-dragging": drag[0] === i ? "true" : undefined,
            onMoveUp: i > 0 ? function () { move(i, i - 1); } : null,
            onMoveDown: i < items.length - 1 ? function () { move(i, i + 1); } : null,
            onRemove: it.required ? null : function () { remove(i); },
            menuUp: i === items.length - 1 && items.length > 1,
            gripProps: {
              draggable: true,
              onDragStart: function (e) { drag[1](i); e.dataTransfer.effectAllowed = "move"; try { e.dataTransfer.setData("text/plain", String(i)); } catch (x) {} },
              onDragEnd: function () { drag[1](null); over[1](null); },
              onKeyDown: function (e) { if (e.key === "ArrowUp") { e.preventDefault(); move(i, i - 1); } if (e.key === "ArrowDown") { e.preventDefault(); move(i, i + 1); } }
            },
            dragProps: {
              "data-over": over[0] === i && drag[0] !== null && drag[0] !== i ? "true" : undefined,
              "data-dragging": drag[0] === i ? "true" : undefined,
              onDragOver: function (e) { if (drag[0] !== null) { e.preventDefault(); over[1](i); } },
              onDrop: function (e) { e.preventDefault(); if (drag[0] !== null) move(drag[0], i); drag[1](null); over[1](null); }
            }
          })));
      }));
  }

  /* ---------- VersionedField (used by VideoReviewPlayer) ---------- */
  function normV(v) { return typeof v === "string" ? { text: v } : Object.assign({ text: "" }, v); }
  function VersionedField(p) {
    var vs = useState((p.versions || [""]).map(normV)), idx = useState(p.defaultIndex || 0), ed = useState(false), draft = useState(""), gen = useState(false);
    var versions = vs[0], i = Math.min(idx[0], versions.length - 1), cur = versions[i] || { text: "" }, text = cur.text || "";
    var generating = gen[0] || p.state === "generating";
    useEffect(function () { if (p.onValue) p.onValue(text); }, [text]);
    function go(d) { idx[1]((i + d + versions.length) % versions.length); }
    function startEdit() { draft[1](text); ed[1](true); }
    function generate() {
      if (generating) return;
      gen[1](true); ed[1](false);
      var done = function (r) {
        var nv = versions.concat([Object.assign({ source: "ia" }, normV(r))]);
        vs[1](nv); idx[1](nv.length - 1); gen[1](false); if (p.onChange) p.onChange(nv, nv.length - 1);
      };
      var r = p.onGenerate ? p.onGenerate(text, i) : null;
      if (r && r.then) r.then(done, function () { gen[1](false); });
      else setTimeout(function () {
        if (p.hashtags) { var t = text.split(/\s+/).filter(Boolean); done(t.slice(1).concat(t.slice(0, 1)).join(" ")); }
        else done("Nova versão: " + text);
      }, 1400);
    }
    var tags = p.hashtags ? text.split(/\s+/).filter(Boolean) : null;
    var hasSource = versions.some(function (v) { return v.source; });
    var canEdit = !p.readOnly && !ed[0];
    return h("section", { className: "cs-vf", "aria-label": p.label, "aria-busy": generating ? "true" : undefined },
      h("div", { className: "cs-vf-head" },
        h("span", { className: "cs-vf-label" }, p.label),
        hasSource ? h(SourceTag, { source: cur.source || "padrao" }) : null,
        p.readOnly ? null : ed[0]
          ? h(IconButton, { icon: "close", label: "Cancelar edição de " + p.label, size: "auto", variant: "ghost", onClick: function () { ed[1](false); } })
          : h(React.Fragment, null,
            h("div", { className: "cs-vf-actions" },
              h(IconButton, { icon: "edit", label: "Editar " + p.label, size: "auto", variant: "ghost", disabled: generating, onClick: startEdit }),
              h(Button, { variant: "secondary", size: "auto", icon: "spark", disabled: generating, onClick: generate, "aria-label": "Gerar " + p.label + " com IA" }, generating ? "Gerando…" : "IA")),
            h(Menu, { className: "cs-vf-menu", label: "Ações de " + p.label, defaultOpen: p.menuOpen, items: [
              { label: "Editar", icon: "edit", onClick: startEdit, disabled: generating },
              { label: generating ? "Gerando…" : "Gerar com IA", icon: "spark", onClick: generate, disabled: generating }] }))),
      generating ? h("div", { className: "cs-script-gen", role: "status" }, h(Icon, { name: "refresh", className: "cs-spin" }), "Gerando nova versão…") : null,
      ed[0] ? h("div", { className: "cs-script-edit" },
          h(TextArea, { "aria-label": p.label, value: draft[0], onChange: function (e) { draft[1](e.target.value); }, rows: p.hashtags ? 2 : 3, maxLength: p.maxLength }),
          h("div", { className: "cs-script-edit-actions" },
            h(Button, { variant: "primary", size: "auto", onClick: function () { var n = versions.slice(); n[i] = Object.assign({}, cur, { text: draft[0], source: hasSource ? "editado" : cur.source }); vs[1](n); ed[1](false); if (p.onChange) p.onChange(n, i); } }, "Salvar")))
        : tags ? h("div", { className: "cs-vf-tags" }, tags.map(function (t, k) { return h(Chip, { key: k, tone: "neutral" }, t); }))
        : h("p", { className: cx("cs-vf-text", p.headline && "cs-vf-text-h") }, text),
      (!p.readOnly && versions.length > 1 && !ed[0]) ? h("div", { className: "cs-vf-foot" },
        h(IconButton, { icon: "chevronLeft", label: "Versão anterior de " + p.label, size: "auto", variant: "ghost", disabled: generating, onClick: function () { go(-1); } }),
        h("span", { className: "cs-script-vcount", "aria-live": "polite" }, "versão " + (i + 1) + " de " + versions.length),
        h(IconButton, { icon: "chevronRight", label: "Trocar versão de " + p.label, size: "auto", variant: "ghost", disabled: generating, onClick: function () { go(1); } })) : null);
  }

  /* ---------- VideoReviewPlayer ---------- */
  var REASONS = ["Corte errado", "Áudio", "Gancho fraco", "Repetiu assunto", "Outro"];
  function VideoReviewPlayer(p) {
    var status = useState(p.status || "pendente"), reason = useState(null);
    var playing = useState(false), time = useState(p.startTime || 0), muted = useState(true);
    var sheet = useState(false), picks = useState([]), note = useState("");
    var vRef = useRef(null), sx = useRef(null), texts = useRef({});
    var duration = p.duration || 34;
    var s = status[0], loading = p.loading || s === "carregando", archived = s === "arquivado";
    useEffect(function () { status[1](p.status || "pendente"); }, [p.status]);
    useEffect(function () {
      if (!playing[0] || p.src) return;
      var t = setInterval(function () { time[1](function (x) { if (x + 0.25 >= duration) { playing[1](false); return duration; } return x + 0.25; }); }, 250);
      return function () { clearInterval(t); };
    }, [playing[0], p.src]);
    function togglePlay() {
      if (loading || archived) return;
      var v = vRef.current;
      if (v) { if (v.paused) v.play(); else v.pause(); }
      else { if (time[0] >= duration) time[1](0); playing[1](!playing[0]); }
    }
    function seek(e) {
      var r = e.currentTarget.getBoundingClientRect(), f = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
      time[1](f * duration); if (vRef.current) vRef.current.currentTime = f * duration;
    }
    function seekKey(e) {
      var d = e.key === "ArrowRight" ? 5 : e.key === "ArrowLeft" ? -5 : 0;
      if (d) { e.preventDefault(); var t = Math.max(0, Math.min(duration, time[0] + d)); time[1](t); if (vRef.current) vRef.current.currentTime = t; }
    }
    function nav(d) { playing[1](false); time[1](0); var f = d < 0 ? p.onPrev : p.onNext; if (f) f(); }
    function approve() { status[1]("aprovado"); if (p.onApprove) p.onApprove(); toast({ tone: "success", message: "Vídeo aprovado", action: "Desfazer", onAction: function () { status[1]("pendente"); } }); }
    var needText = picks[0].indexOf("Outro") >= 0;
    var canReject = picks[0].length > 0 && (!needText || note[0].trim().length > 2);
    function confirmReject() {
      var r = picks[0].filter(function (x) { return x !== "Outro"; }).concat(needText ? [note[0].trim()] : []).join(", ");
      reason[1]({ label: picks[0][0] === "Outro" ? note[0].trim() : picks[0][0], text: r, note: needText ? "" : note[0].trim() });
      status[1]("reprovado"); sheet[1](false); picks[1]([]); note[1]("");
      if (p.onReject) p.onReject({ reasons: picks[0], note: note[0] });
      toast({ tone: "info", message: "Vídeo reprovado", action: "Desfazer", onAction: function () { status[1]("pendente"); } });
    }
    function copy() {
      var txt = (texts.current.caption || "") + "\n\n" + (texts.current.hashtags || "");
      try { navigator.clipboard && navigator.clipboard.writeText(txt); } catch (x) {}
      if (p.onCopy) p.onCopy(txt);
      toast({ tone: "success", message: "Legenda e hashtags copiadas" });
    }
    function save() {
      if (p.onSave) p.onSave();
      else if (p.src) { var a = document.createElement("a"); a.href = p.src; a.download = (p.title || "video") + ".mp4"; a.click(); }
      toast({ tone: "success", message: "Download iniciado. O vídeo vai para a galeria." });
    }
    var rr = reason[0] || (p.rejectReason ? { label: p.rejectReason, text: p.rejectReason } : null);
    var badge = s === "aprovado" ? h(Chip, { tone: "success" }, "Aprovado")
      : s === "reprovado" ? h(Chip, { tone: "danger" }, "Reprovado" + (rr ? " · " + rr.label : ""))
      : archived ? h(Chip, { tone: "neutral", icon: "lock" }, "Arquivado")
      : loading ? h(Chip, { tone: "outline" }, "Carregando")
      : h(Chip, { tone: "outline" }, "Aguardando revisão");
    var f = p.fields || {};
    var field = function (key, label, extra) {
      if (loading) return h("div", { key: key, className: "cs-vf" }, h("span", { className: "cs-vf-label" }, label), h("span", { className: "cs-vr-skel", style: { width: "90%" } }), h("span", { className: "cs-vr-skel", style: { width: "60%" } }));
      return h(VersionedField, Object.assign({ key: key + (p.index || 0), label: label, versions: f[key] || [""], readOnly: archived,
        onValue: function (t) { texts.current[key] = t; },
        onGenerate: p.onGenerate ? function (t, vi) { return p.onGenerate(key, t, vi); } : undefined,
        state: p.generating === key ? "generating" : undefined, menuOpen: p.openMenu === key }, extra));
    };
    var pct = duration ? time[0] / duration * 100 : 0;
    return h("div", { className: cx("cs-vr", p.className) },
      h("div", { className: "cs-vr-left" },
        h("div", { className: "cs-vr-player" },
          h("div", { className: "cs-vr-video", "data-playing": playing[0] ? "true" : undefined,
            onPointerDown: function (e) { sx.current = e.clientX; },
            onPointerUp: function (e) { if (sx.current == null) return; var dx = e.clientX - sx.current; sx.current = null; if (Math.abs(dx) > 60) nav(dx < 0 ? 1 : -1); } },
            (p.src && !archived && !loading) ? h("video", { ref: vRef, src: p.src, poster: p.poster, muted: muted[0], playsInline: true,
              onPlay: function () { playing[1](true); }, onPause: function () { playing[1](false); }, onTimeUpdate: function (e) { time[1](e.target.currentTime); } })
              : p.poster ? h("img", { src: p.poster, alt: "" })
              : h("div", { className: "cs-vr-poster" }, h(Icon, { name: loading ? "refresh" : "video", className: loading ? "cs-spin" : undefined }), h("span", null, loading ? "Carregando vídeo…" : (p.title || "Capa do vídeo"))),
            h("span", { className: "cs-vr-badge" }, badge),
            (!loading && !archived) ? h("button", { type: "button", className: "cs-vr-play", "aria-label": playing[0] ? "Pausar" : "Reproduzir", onClick: togglePlay }, h(Icon, { name: playing[0] ? "pause" : "play" })) : null),
          (!archived) ? h("div", { className: "cs-vr-controls" },
            h("span", { className: "cs-vr-time" }, fmtClock(time[0]) + " / " + fmtClock(duration)),
            h("div", { className: "cs-vr-seek", role: "slider", tabIndex: 0, "aria-label": "Posição do vídeo", "aria-valuemin": 0, "aria-valuemax": Math.round(duration), "aria-valuenow": Math.round(time[0]), "aria-valuetext": fmtClock(time[0]), onClick: seek, onKeyDown: seekKey },
              h("span", { className: "cs-vr-seek-fill", style: { width: pct + "%" } })),
            h("button", { type: "button", className: "cs-vr-ctl", "aria-label": muted[0] ? "Ativar som" : "Silenciar", onClick: function () { muted[1](!muted[0]); } }, h(Icon, { name: muted[0] ? "mute" : "volume" }))) : null),
        h("div", { className: "cs-vr-nav" },
          h(IconButton, { icon: "chevronLeft", label: "Vídeo anterior", size: "auto", disabled: !p.onPrev && !(p.index > 1), onClick: function () { nav(-1); } }),
          h("span", { className: "cs-vr-count", "aria-live": "polite" }, "Vídeo " + (p.index || 1) + " de " + (p.total || 1)),
          h(IconButton, { icon: "chevronRight", label: "Próximo vídeo", size: "auto", disabled: !p.onNext && !(p.index < p.total), onClick: function () { nav(1); } }))),
      h("div", { className: "cs-vr-right" },
        h("div", { className: "cs-vr-head" }, h("h2", null, p.title || "Revisão"), badge),
        s === "reprovado" && rr ? h("p", { className: "cs-vr-note" }, "Motivo: " + rr.text + (rr.note ? " — " + rr.note : "")) : null,
        archived ? h("p", { className: "cs-vr-note" }, "Este vídeo foi arquivado. O arquivo não está mais disponível, mas a capa e os textos ficam guardados.") : null,
        field("headline", "Headline", { headline: true }),
        field("caption", "Legenda", { maxLength: 2200 }),
        field("hashtags", "Hashtags", { hashtags: true }),
        h("div", { className: "cs-vr-secondary" },
          !archived ? h(Button, { variant: "secondary", size: "auto", icon: "download", disabled: loading, onClick: save }, "Salvar no aparelho") : null,
          h(Button, { variant: "secondary", size: "auto", icon: "copy", disabled: loading, onClick: copy }, "Copiar legenda + hashtags")),
        archived ? null : (s === "pendente" || loading) ? h("div", { className: "cs-vr-actions" },
            h(Button, { variant: "secondary", size: "auto", disabled: loading, onClick: function () { sheet[1](true); } }, "Reprovar"),
            h(Button, { variant: "accent", size: "auto", disabled: loading, onClick: approve }, "Aprovar"))
          : h("div", { className: "cs-vr-actions cs-vr-actions-one" },
            h(Button, { variant: "ghost", size: "auto", onClick: function () { status[1]("pendente"); } }, s === "aprovado" ? "Desfazer aprovação" : "Desfazer reprovação"))),
      h(Modal, { open: sheet[0], contained: p.contained, title: "Por que reprovar?", description: "Escolha pelo menos um motivo. Isso ajuda a gerar versões melhores.",
        onClose: function () { sheet[1](false); },
        actions: [h(Button, { key: "c", variant: "secondary", size: "auto", onClick: function () { sheet[1](false); } }, "Cancelar"),
          h(Button, { key: "o", variant: "primary", size: "auto", disabled: !canReject, onClick: confirmReject }, "Confirmar reprovação")] },
        h("div", { className: "cs-reasons", role: "group", "aria-label": "Motivos" },
          REASONS.map(function (r) {
            var on = picks[0].indexOf(r) >= 0;
            return h("button", { key: r, type: "button", className: "cs-reason", "aria-pressed": on ? "true" : "false",
              onClick: function () { picks[1](on ? picks[0].filter(function (x) { return x !== r; }) : picks[0].concat([r])); } }, on ? h(Icon, { name: "check" }) : null, r);
          })),
        h(TextArea, { label: needText ? "Descreva o motivo" : "Detalhes", optional: !needText, value: note[0], onChange: function (e) { note[1](e.target.value); }, rows: 3, maxLength: 280,
          placeholder: "Ex.: o corte entra antes da frase terminar", help: needText ? "Obrigatório quando o motivo é “Outro”" : null })));
  }

  /* ---------- Teleprompter (always dark) ---------- */
  function Teleprompter(p) {
    var scenes = p.scenes || [];
    var cur = useState(p.defaultScene || 0), done = useState(scenes.map(function (s) { return !!s.done; }));
    var size = useState(p.fontSize || 40), speed = useState(p.speed || 3), mode = useState(p.mode || "auto");
    var running = useState(false), chrome = useState(true), elapsed = useState(p.elapsed || 0), line = useState(0), drawer = useState(false);
    var sRef = useRef(null), hideT = useRef(null), raf = useRef(null), acc = useRef(0);
    var scene = scenes[cur[0]] || { text: "" };
    var lines = (scene.text || "").split(/\n+/).map(function (x) { return x.trim(); }).filter(Boolean);
    var doneCount = done[0].filter(Boolean).length;
    function poke() {
      chrome[1](true);
      clearTimeout(hideT.current);
      hideT.current = setTimeout(function () { chrome[1](false); }, p.hideAfter || 2500);
    }
    useEffect(function () { if (!running[0]) { clearTimeout(hideT.current); chrome[1](true); } else poke(); return function () { clearTimeout(hideT.current); }; }, [running[0]]);
    useEffect(function () { if (!running[0]) return; var t = setInterval(function () { elapsed[1](function (x) { return x + 1; }); }, 1000); return function () { clearInterval(t); }; }, [running[0]]);
    useEffect(function () {
      if (!running[0] || mode[0] !== "auto") return;
      var last = performance.now();
      function step(now) {
        var el = sRef.current; if (!el) return;
        acc.current += speed[0] * 0.018 * (now - last) * (size[0] / 40); last = now;
        if (acc.current >= 1) { var px = Math.floor(acc.current); el.scrollTop += px; acc.current -= px; }
        if (el.scrollTop + el.clientHeight >= el.scrollHeight - 2) { running[1](false); return; }
        raf.current = requestAnimationFrame(step);
      }
      raf.current = requestAnimationFrame(step);
      return function () { cancelAnimationFrame(raf.current); };
    }, [running[0], mode[0], speed[0], size[0]]);
    useEffect(function () { if (sRef.current) sRef.current.scrollTop = 0; line[1](0); }, [cur[0]]);
    function onScroll() {
      var el = sRef.current; if (!el) return;
      var mark = el.scrollTop + el.clientHeight * 0.38, best = 0;
      Array.prototype.forEach.call(el.querySelectorAll(".cs-tp-line"), function (n, k) { if (n.offsetTop <= mark) best = k; });
      if (best !== line[0]) line[1](best);
    }
    function tapStage() {
      if (mode[0] === "auto") running[1](!running[0]);
      poke();
    }
    function toggleDone(k) { var d = done[0].slice(); d[k] = !d[k]; done[1](d); if (p.onToggleDone) p.onToggleDone(k, d[k]); }
    function pick(k) { cur[1](k); running[1](false); drawer[1](false); }
    var list = h(React.Fragment, null,
      h("div", { className: "cs-tp-sidehead" },
        h("div", { className: "cs-tp-sidehead-row" }, h("span", null, doneCount + " de " + scenes.length + " gravados"),
          drawer[0] ? h("button", { type: "button", className: "cs-tp-btn", "aria-label": "Fechar roteiro", onClick: function () { drawer[1](false); } }, h(Icon, { name: "close" })) : null),
        h("div", { className: "cs-tp-prog", role: "progressbar", "aria-valuenow": doneCount, "aria-valuemin": 0, "aria-valuemax": scenes.length, "aria-label": "Cenas gravadas" },
          h("i", { style: { width: (scenes.length ? doneCount / scenes.length * 100 : 0) + "%" } }))),
      h("div", { className: "cs-tp-list", role: "list" },
        scenes.map(function (sc, k) {
          return h("div", { key: k, role: "listitem", className: "cs-tp-item", "aria-current": k === cur[0] ? "true" : undefined, "data-done": done[0][k] ? "true" : undefined },
            h(Checkbox, { size: "lg", checked: !!done[0][k], onChange: function () { toggleDone(k); }, "aria-label": "Marcar " + sc.label + " como gravado" }),
            h("button", { type: "button", className: "cs-tp-item-btn", onClick: function () { pick(k); } }, h("b", null, sc.label), h("span", null, sc.title)));
        })));
    return h("div", { className: cx("cs-tp", p.className), "data-theme": "dark", "data-chrome": chrome[0] ? "shown" : "hidden", onPointerMove: running[0] ? poke : undefined },
      h("aside", { className: "cs-tp-side", "aria-label": "Roteiro" }, list),
      h("div", { className: "cs-tp-stage" },
        h("div", { className: "cs-tp-top" },
          h("button", { type: "button", className: "cs-tp-btn cs-tp-listbtn", "aria-label": "Abrir roteiro", onClick: function () { drawer[1](true); } }, h(Icon, { name: "list" })),
          h("div", { className: "cs-tp-scene" }, h("b", null, scene.label), h("span", null, scene.title)),
          h("span", { className: "cs-tp-timer", "data-on": running[0] ? "true" : "false", "aria-label": "Tempo de gravação " + fmtClock(elapsed[0]) }, h("span", { className: "cs-tp-rec" }), fmtClock(elapsed[0])),
          h("button", { type: "button", className: "cs-tp-btn", onClick: p.onExit }, h(Icon, { name: "exit" }), "Sair")),
        h("div", { ref: sRef, className: "cs-tp-scroll", onScroll: onScroll, onClick: tapStage, style: { fontSize: size[0] + "px" }, "aria-live": "off" },
          h("div", { className: "cs-tp-spacer", "aria-hidden": true }),
          lines.map(function (l, k) { return h("p", { key: k, className: cx("cs-tp-line", k === line[0] && "is-current") }, l); }),
          h("div", { className: "cs-tp-spacer-end", "aria-hidden": true })),
        h("div", { className: "cs-tp-bottom" },
          h("div", { className: "cs-tp-group", role: "group", "aria-label": "Tamanho do texto" },
            h("button", { type: "button", className: "cs-tp-btn", "aria-label": "Diminuir texto", disabled: size[0] <= 28, onClick: function () { size[1](Math.max(28, size[0] - 4)); } }, "A−"),
            h("span", null, size[0] + "px"),
            h("button", { type: "button", className: "cs-tp-btn", "aria-label": "Aumentar texto", disabled: size[0] >= 64, onClick: function () { size[1](Math.min(64, size[0] + 4)); } }, "A+")),
          h("button", { type: "button", className: "cs-tp-btn cs-tp-btn-main", "aria-label": running[0] ? "Pausar" : "Iniciar", onClick: function () { running[1](!running[0]); } }, h(Icon, { name: running[0] ? "pause" : "play" })),
          h("div", { className: "cs-tp-group", role: "group", "aria-label": "Velocidade" },
            h("button", { type: "button", className: "cs-tp-btn", "aria-label": "Mais devagar", disabled: speed[0] <= 1 || mode[0] !== "auto", onClick: function () { speed[1](speed[0] - 1); } }, h(Icon, { name: "minus" })),
            h("span", null, "Vel. " + speed[0]),
            h("button", { type: "button", className: "cs-tp-btn", "aria-label": "Mais rápido", disabled: speed[0] >= 10 || mode[0] !== "auto", onClick: function () { speed[1](speed[0] + 1); } }, h(Icon, { name: "plus" }))),
          h("div", { className: "cs-tp-group", role: "group", "aria-label": "Modo de rolagem" },
            h("button", { type: "button", className: "cs-tp-btn", "aria-pressed": mode[0] === "auto" ? "true" : "false", onClick: function () { mode[1]("auto"); } }, "Auto"),
            h("button", { type: "button", className: "cs-tp-btn", "aria-pressed": mode[0] === "manual" ? "true" : "false", onClick: function () { mode[1]("manual"); } }, "Manual")))),
      drawer[0] ? h("div", { className: "cs-tp-drawer", role: "dialog", "aria-label": "Roteiro" }, list) : null);
  }

  /* ---------- TimerCard ---------- */
  var STAGES = ["Preparação", "Gravação", "Edição", "Revisão"];
  function TimerCard(p) {
    var stages = p.stages || STAGES;
    var stage = useState(p.defaultStage || stages[0]), status = useState(p.status || "idle"), el = useState(p.elapsed || 0);
    var totals = useState(p.today || {});
    useEffect(function () { if (status[0] !== "running") return; var t = setInterval(function () { el[1](function (x) { return x + 1; }); }, 1000); return function () { clearInterval(t); }; }, [status[0]]);
    function finish() {
      var t = Object.assign({}, totals[0]); t[stage[0]] = (t[stage[0]] || 0) + el[0]; totals[1](t);
      status[1]("done"); if (p.onComplete) p.onComplete(stage[0], el[0]);
    }
    var total = stages.reduce(function (a, s) { return a + (totals[0][s] || 0); }, 0) + (status[0] !== "done" ? el[0] : 0);
    var label = { idle: "Pronto para começar", running: "Contando · " + stage[0], paused: "Pausado", done: "Etapa concluída em " + fmtDur(el[0]) }[status[0]];
    var acts = status[0] === "idle" ? [h(Button, { key: "s", variant: "primary", size: "auto", icon: "play", onClick: function () { status[1]("running"); } }, "Iniciar")]
      : status[0] === "running" ? [h(Button, { key: "p", variant: "secondary", size: "auto", icon: "pause", onClick: function () { status[1]("paused"); } }, "Pausar"), h(Button, { key: "c", variant: "primary", size: "auto", icon: "check", onClick: finish }, "Concluir")]
      : status[0] === "paused" ? [h(Button, { key: "r", variant: "primary", size: "auto", icon: "play", onClick: function () { status[1]("running"); } }, "Retomar"), h(Button, { key: "c", variant: "secondary", size: "auto", icon: "check", onClick: finish }, "Concluir")]
      : [h(Button, { key: "n", variant: "secondary", size: "auto", icon: "refresh", onClick: function () { el[1](0); status[1]("idle"); } }, "Nova sessão")];
    return h(Card, { className: cx("cs-timer", p.className), "data-status": status[0] },
      h("div", { style: { display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px", flexWrap: "wrap" } },
        h(Card.Title, null, p.title || "Cronômetro"),
        h("span", { className: "cs-timer-status" }, h("span", { className: "cs-timer-dot" }), label)),
      h(SegmentedControl, { label: "Etapa", options: stages, value: stage[0], onChange: function (v) { if (status[0] === "running") return; stage[1](v); el[1](0); status[1]("idle"); } }),
      h("div", { className: "cs-timer-display", role: "timer", "aria-live": "off" }, fmtClock(el[0]).length < 6 ? "0:" + (fmtClock(el[0]).length < 5 ? "0" : "") + fmtClock(el[0]) : fmtClock(el[0])),
      h("div", { className: "cs-timer-actions" }, acts),
      h("div", { className: "cs-timer-today" },
        h("span", { className: "cs-timer-total" }, "Hoje: ", h("b", null, fmtDur(total))),
        stages.map(function (s) { return h("div", { key: s }, h("span", null, s), h("b", null, fmtDur((totals[0][s] || 0) + (s === stage[0] && status[0] !== "done" ? el[0] : 0)))); })));
  }

  /* ---------- Scoreboard ---------- */
  function Scoreboard(p) {
    var items = p.items || [], hl = p.highlight != null ? p.highlight : 0;
    return h("div", { className: cx("cs-score", p.className) },
      items.map(function (it, k) {
        return h(Card, { key: k, tone: k === hl ? "acid" : "paper", className: cx("cs-score-item", k === hl && "is-hl") },
          h("span", { className: "cs-score-label" }, it.label),
          h("span", { className: "cs-score-value" }, it.value),
          it.hint ? h("span", { className: "cs-score-hint" }, it.hint) : null);
      }));
  }

  /* ---------- StreakBadge ---------- */
  var WD = ["D", "S", "T", "Q", "Q", "S", "S"];
  function StreakBadge(p) {
    var hist = p.history || [];
    var end = p.today ? new Date(p.today) : new Date();
    return h(Card, { className: cx("cs-streak", p.className) },
      h("div", { className: "cs-streak-head" },
        h("span", { className: "cs-streak-icon" }, h(Icon, { name: "flame" })),
        h("div", null, h("div", { className: "cs-streak-days" }, p.days + (p.days === 1 ? " dia" : " dias")), h("div", { className: "cs-streak-sub" }, p.label || "seguidos postando"))),
      h("div", { className: "cs-streak-cal", role: "list", "aria-label": "Últimos " + hist.length + " dias" },
        hist.map(function (on, k) {
          var d = new Date(end.getTime() - (hist.length - 1 - k) * 86400000);
          var today = k === hist.length - 1;
          return h("div", { key: k, className: "cs-streak-day", role: "listitem", "aria-label": d.toLocaleDateString("pt-BR") + (on ? ": postou" : ": não postou") },
            h("span", { className: "cs-streak-dot", "data-on": on ? "true" : undefined, "data-today": today ? "true" : undefined }, on ? h(Icon, { name: "check" }) : null),
            WD[d.getDay()]);
        })));
  }

  /* ---------- GoalRing ---------- */
  function GoalRing(p) {
    var size = p.size || 160, sw = p.stroke || 14, r = (size - sw) / 2, c = 2 * Math.PI * r;
    var f = Math.max(0, Math.min(1, (p.value || 0) / (p.max || 1)));
    return h("div", { className: cx("cs-ring", p.surface === "panel" && "cs-ring-panel", p.className), role: "img", "aria-label": (p.value || 0) + " de " + p.max + " " + (p.unit || "") },
      h("div", { className: "cs-ring-svg", style: { width: size + "px", height: size + "px" } },
        h("svg", { width: size, height: size, viewBox: "0 0 " + size + " " + size, "aria-hidden": true },
          h("circle", { className: "cs-ring-track", cx: size / 2, cy: size / 2, r: r, fill: "none", strokeWidth: sw }),
          h("circle", { className: "cs-ring-bar", cx: size / 2, cy: size / 2, r: r, fill: "none", strokeWidth: sw, strokeLinecap: "round", strokeDasharray: c, strokeDashoffset: c * (1 - f) })),
        h("div", { className: "cs-ring-center" }, h("span", { className: "cs-ring-value" }, p.value), h("span", { className: "cs-ring-of" }, "de " + p.max))),
      p.label ? h("div", { className: "cs-ring-label" }, h("b", null, p.label), p.hint ? h("span", null, p.hint) : null) : null);
  }

  /* ---------- LevelProgress ---------- */
  function LevelProgress(p) {
    var f = Math.max(0, Math.min(1, (p.current || 0) / (p.target || 1)));
    return h(Card, { className: cx("cs-level", p.className) },
      h("div", { className: "cs-level-head" },
        h(StepBadge, { n: p.level, size: "lg", label: "Nível " + p.level }),
        h("div", { className: "cs-level-titles" }, h("span", null, "Nível " + p.level), h("b", null, p.title)),
        h("span", { className: "cs-level-count" }, p.current + "/" + p.target)),
      h("div", { className: "cs-level-track", role: "progressbar", "aria-valuenow": p.current, "aria-valuemin": 0, "aria-valuemax": p.target, "aria-label": "Progresso até o nível " + (p.level + 1) },
        h("span", { className: "cs-level-fill", style: { width: f * 100 + "%" } })),
      h("span", { className: "cs-level-left" }, p.remainingLabel || ("Faltam " + Math.max(0, p.target - p.current) + " " + (p.unit || "vídeos aprovados") + " para o nível " + (p.level + 1))));
  }

  /* ---------- AchievementCard ---------- */
  function AchievementCard(p) {
    var un = !!p.unlocked;
    return h(Card, { className: cx("cs-ach", p.className), "data-unlocked": un ? "true" : "false" },
      h("span", { className: "cs-ach-icon" }, h(Icon, { name: un ? (p.icon || "trophy") : "lock" })),
      h("div", { className: "cs-ach-body" },
        h("h3", { className: "cs-ach-title" }, p.title),
        p.description ? h("p", { className: "cs-ach-text" }, p.description) : null,
        h("div", { className: "cs-ach-foot" },
          un ? h(Chip, { tone: "success" }, "Desbloqueada") : h(Chip, { tone: "outline", icon: "lock" }, "Bloqueada"),
          un && p.date ? h("span", null, "em " + p.date) : null,
          !un && p.progress ? h("span", { className: "cs-ach-bar", role: "progressbar", "aria-valuenow": p.progress.value, "aria-valuemax": p.progress.max, "aria-label": "Progresso da conquista" },
            h("i", { style: { width: Math.min(100, p.progress.value / p.progress.max * 100) + "%" } })) : null,
          !un && p.progress ? h("span", null, p.progress.value + " de " + p.progress.max) : null)));
  }

  /* ---------- ActionBar ---------- */
  function ActionBar(p) { return h("div", { className: cx("cs-actionbar", p.className) }, p.children); }

  window.CreatorStaffy = Object.assign(window.CreatorStaffy || {}, {
    Button: Button, Chip: Chip, StepBadge: StepBadge, Card: Card, StatCard: StatCard,
    ProgressBar: ProgressBar, SegmentedControl: SegmentedControl, SearchField: SearchField, Avatar: Avatar,
    Icon: Icon, IconButton: IconButton, NavSidebar: NavSidebar, InsightBanner: InsightBanner, Heatmap: Heatmap, WeekBoard: WeekBoard, TabBar: TabBar,
    TextField: TextField, TextArea: TextArea, Select: Select, DatePicker: DatePicker, Checkbox: Checkbox, RadioGroup: RadioGroup, Switch: Switch, Stepper: Stepper,
    Modal: Modal, Toast: Toast, ToastViewport: ToastViewport, toast: toast, UploadDropzone: UploadDropzone, UploadProgress: UploadProgress, EmptyState: EmptyState,
    SourceTag: SourceTag, Menu: Menu, ScriptItemCard: ScriptItemCard, ScriptItemList: ScriptItemList, VersionedField: VersionedField, VideoReviewPlayer: VideoReviewPlayer,
    Teleprompter: Teleprompter, TimerCard: TimerCard, Scoreboard: Scoreboard, StreakBadge: StreakBadge, GoalRing: GoalRing, LevelProgress: LevelProgress, AchievementCard: AchievementCard, ActionBar: ActionBar
  });
})();
