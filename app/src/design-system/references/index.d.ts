// Creator Staffy — window.CreatorStaffy. Types are documentation.
import * as React from "react";

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  /** primary = ink pill (the main action); accent = acid pill (one highlight per view); secondary = paper with hairline; ghost = text only. Default "secondary". */
  variant?: "primary" | "accent" | "secondary" | "ghost";
  /** auto = 48px below 1200px and 40px from 1200px up (use this in app screens); lg = 48px; md = 40px (mouse only); sm = 32px (dense desktop cards). Default "md". */
  size?: "auto" | "lg" | "md" | "sm";
  /** Leading icon. */
  icon?: IconName;
  /** Full width. */
  block?: boolean;
  /** Appends a right arrow, for "go somewhere" actions. */
  iconRight?: boolean;
  children: React.ReactNode;
}
export interface ChipProps {
  /** acid = "in use / recommended"; ink = status ("Scheduled"); neutral = plain tag; outline = qualifier ("First time only"); success / danger = review result with check / x icon. Default "neutral". */
  tone?: "acid" | "ink" | "neutral" | "outline" | "success" | "danger";
  /** Leading icon; success and danger default to check and close. */
  icon?: IconName;
  /** Leading 6px dot in the text colour. */
  dot?: boolean;
  children: React.ReactNode;
}
export interface StepBadgeProps {
  n: number | string;
  /** neutral = upcoming / generic; acid = active or done. Default "neutral". */
  tone?: "neutral" | "acid";
  size?: "md" | "lg";
  label?: string;
}
export interface CardProps extends React.HTMLAttributes<HTMLElement> {
  /** paper (default) on ground; ink for the one dark hero panel; acid for a hero stat. */
  tone?: "paper" | "ink" | "acid";
  /** radius-xl and space-6 padding. */
  hero?: boolean;
  as?: string;
  children: React.ReactNode;
}
export interface StatCardProps {
  label: string;
  value: React.ReactNode;
  /** e.g. "18%" or "0.6 pts". */
  delta?: string;
  trend?: "up" | "down";
  /** e.g. "vs last month". */
  comparison?: string;
}
export interface ProgressBarProps {
  label: string;
  value: number;
  /** Default 100. */
  max?: number;
  /** Text at the right; default the rounded percentage. */
  display?: string;
  icon?: React.ReactNode;
}
export interface SegmentedControlProps {
  options: Array<string | { value: string; label: string }>;
  value?: string;
  defaultValue?: string;
  onChange?: (value: string) => void;
  label?: string;
}
export interface SearchFieldProps extends React.InputHTMLAttributes<HTMLInputElement> {
  /** Keyboard hint shown at the end, e.g. "⌘K". */
  shortcut?: string;
}
export interface AvatarProps {
  name: string;
  initials?: string;
  size?: "md" | "lg";
  showName?: boolean;
}
export declare const Button: React.FC<ButtonProps>;
export declare const Chip: React.FC<ChipProps>;
export declare const StepBadge: React.FC<StepBadgeProps>;
export declare const Card: React.FC<CardProps> & { Title: React.FC<{ children: React.ReactNode }>; Text: React.FC<{ children: React.ReactNode }> };
export declare const StatCard: React.FC<StatCardProps>;
export declare const ProgressBar: React.FC<ProgressBarProps>;
export declare const SegmentedControl: React.FC<SegmentedControlProps>;
export declare const SearchField: React.FC<SearchFieldProps>;
export declare const Avatar: React.FC<AvatarProps>;

export type IconName = "home" | "calendar" | "chart" | "users" | "settings" | "plus" | "bell" | "message" | "edit" | "spark" | "close" | "bag" | "play" | "pause" | "volume" | "mute" | "chevronLeft" | "chevronRight" | "chevronDown" | "check" | "more" | "download" | "copy" | "upload" | "link" | "minus" | "clock" | "flame" | "trophy" | "lock" | "grip" | "video" | "alert" | "info" | "refresh" | "list" | "trash" | "arrowUp" | "arrowDown" | "textSmall" | "textLarge" | "exit";
export interface IconProps { name: IconName; size?: "md" | "sm"; /** Accessible name; omit for decorative icons. */ label?: string; }
export interface IconButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  icon: IconName;
  /** Accessible name, e.g. "Notifications". */
  label: string;
  /** Unread count; 0 or absent hides the badge; over 99 shows "99+". */
  count?: number;
  /** auto = 48px below 1200px, 40px above; lg = 48px; md = 40px (default). */
  size?: "auto" | "lg" | "md";
  variant?: "default" | "ghost";
}
export interface NavItem { label: string; icon?: IconName; active?: boolean; /** Small danger dot for "something new". */ badge?: boolean; onClick?: () => void; }
export interface NavSidebarProps {
  /** Product name or logo node at the top. */
  brand?: React.ReactNode;
  sections: Array<{ title?: string; items: NavItem[] }>;
  /** Pinned to the bottom, e.g. an upgrade Card. */
  footer?: React.ReactNode;
  /** "auto": full from 1200px, 80px icon rail from 720 to 1199px, hidden below 720px. */
  collapse?: "auto";
  label?: string;
}
export interface InsightBannerProps {
  /** Short figure in an acid chip, e.g. "+32%". */
  badge?: string;
  children: React.ReactNode;
  /** Suggested follow-up question shown as a secondary sm button with an arrow. */
  action?: string;
  onAction?: () => void;
  dismissible?: boolean;
  onDismiss?: () => void;
}
export interface HeatmapProps {
  rows: string[];
  cols: string[];
  /** rows × cols values from 0 to 1, bucketed into 4 violet levels (<.15, <.4, <.7, ≥.7). */
  data: number[][];
  /** [rowIndex, colIndex] of the cell to outline. */
  highlight?: [number, number];
  legend?: boolean;
  label?: string;
}
export interface WeekPost { title: string; time: string; platform: string; /** "Scheduled" | "Posted" | "Draft" | "Review" map to chip tones. */ status?: string; }
export interface WeekBoardProps {
  days: Array<{ label: string; date: string | number; today?: boolean; posts?: WeekPost[] }>;
  emptyText?: string;
}
export interface TabBarProps {
  items: Array<{ value: string; label: string; icon: IconName }>;
  value?: string;
  defaultValue?: string;
  onChange?: (value: string) => void;
  /** Hide from 720px up (NavSidebar takes over). */
  responsive?: boolean;
  label?: string;
}
export declare const Icon: React.FC<IconProps> & { names: IconName[] };
export declare const IconButton: React.FC<IconButtonProps>;
export declare const NavSidebar: React.FC<NavSidebarProps>;
export declare const InsightBanner: React.FC<InsightBannerProps>;
export declare const Heatmap: React.FC<HeatmapProps>;
export declare const WeekBoard: React.FC<WeekBoardProps>;
export declare const TabBar: React.FC<TabBarProps>;

/* ---------- Forms ---------- */
interface FieldBase { label?: string; help?: string; error?: string; optional?: boolean; disabled?: boolean; className?: string; id?: string; }
export interface TextFieldProps extends FieldBase, Omit<React.InputHTMLAttributes<HTMLInputElement>, "size"> { icon?: IconName; }
export interface TextAreaProps extends FieldBase, React.TextareaHTMLAttributes<HTMLTextAreaElement> { /** Shows the "n/max" counter; going over turns it into an error, text is not cut. */ maxLength?: number; rows?: number; }
export interface SelectProps extends FieldBase, React.SelectHTMLAttributes<HTMLSelectElement> { options: Array<string | { value: string; label: string }>; placeholder?: string; }
export interface DatePickerProps extends FieldBase, React.InputHTMLAttributes<HTMLInputElement> { /** yyyy-mm-dd */ value?: string; defaultValue?: string; min?: string; max?: string; }
export interface CheckboxProps extends React.InputHTMLAttributes<HTMLInputElement> { label?: React.ReactNode; help?: string; /** lg = 32px box, for lists used at arm's length. */ size?: "md" | "lg"; }
export interface RadioGroupProps { label?: string; options: Array<string | { value: string; label: string; help?: string; disabled?: boolean }>; value?: string; defaultValue?: string; onChange?: (v: string) => void; error?: string; disabled?: boolean; name?: string; }
export interface SwitchProps extends React.InputHTMLAttributes<HTMLInputElement> { label: React.ReactNode; help?: string; }
export interface StepperProps extends FieldBase { value?: number; defaultValue?: number; min?: number; max?: number; step?: number; onChange?: (v: number) => void; }

/* ---------- Feedback ---------- */
export interface ModalProps {
  open: boolean;
  title: string;
  description?: string;
  children?: React.ReactNode;
  /** Buttons for the footer, main action last. */
  actions?: React.ReactNode[];
  onClose?: () => void;
  /** auto = sheet below 720px, modal above. */
  variant?: "auto" | "sheet" | "modal";
  /** Position inside the parent instead of the viewport (previews). */
  contained?: boolean;
  autoFocus?: boolean;
}
export interface ToastProps { tone?: "success" | "error" | "info"; message: React.ReactNode; action?: string; onAction?: () => void; onClose?: () => void; }
export interface ToastOptions extends ToastProps { /** ms; 0 keeps it until closed. Default 5000. */ duration?: number; }
export interface ToastViewportProps { contained?: boolean; }
export interface UploadDropzoneProps { onFiles?: (files: File[]) => void; accept?: string; multiple?: boolean; /** bytes, default 3 GB */ maxSize?: number; help?: string; error?: string; disabled?: boolean; buttonLabel?: string; titleMouse?: string; titleTouch?: string; }
export interface UploadProgressProps { name: string; /** bytes */ size: number; /** bytes */ loaded?: number; status?: "uploading" | "paused" | "done" | "error"; /** seconds left */ eta?: number; error?: string; onPause?: () => void; onResume?: () => void; onCancel?: () => void; onRetry?: () => void; }
export interface EmptyStateProps { icon?: IconName; title: string; text?: string; action?: string; onAction?: () => void; actionVariant?: "primary" | "secondary" | "accent"; actionIcon?: IconName; }

/* ---------- Script ---------- */
export type Source = "ref" | "padrao" | "ia" | "editado" | "comentario";
export interface SourceTagProps { source: Source; /** Adds the acid "Em uso" chip. */ inUse?: boolean; children?: React.ReactNode; }
export interface ScriptVersion { text: string; headline?: string; firstSecond?: string; source?: Source; }
export interface ScriptItemCardProps {
  kind?: "gancho" | "modulo" | "cta";
  /** "Gancho 1", "Módulo 2"… */
  label?: string;
  /** Hook type or module name, e.g. "Âncora de preço". */
  title?: string;
  versions: ScriptVersion[];
  defaultIndex?: number;
  /** Cannot be removed; shows "Obrigatório". */
  required?: boolean;
  inUse?: boolean;
  reference?: { label?: string; href?: string };
  onChange?: (versions: ScriptVersion[], index: number) => void;
  /** Return a Promise of the new version; without it a placeholder version is made after 1.4 s. */
  onGenerate?: (current: ScriptVersion, index: number) => Promise<ScriptVersion> | void;
  onRemove?: () => void;
  onMoveUp?: () => void;
  onMoveDown?: () => void;
  /** Forces a state, for documentation. */
  state?: "editing" | "generating";
}
export interface ScriptItemListProps { items: Array<ScriptItemCardProps & { id?: string }>; onReorder?: (items: ScriptItemCardProps[]) => void; label?: string; }
export interface MenuProps { items: Array<{ label: string; icon?: IconName; onClick?: () => void; disabled?: boolean; note?: string }>; label?: string; up?: boolean; /** Start open (documentation). */ defaultOpen?: boolean; }

/* ---------- Review & recording ---------- */
export type FieldVersion = string | { text: string; source?: Source };
export interface VersionedFieldProps {
  label: string;
  versions: FieldVersion[];
  defaultIndex?: number;
  hashtags?: boolean;
  headline?: boolean;
  readOnly?: boolean;
  maxLength?: number;
  onValue?: (text: string) => void;
  onChange?: (versions: Array<{ text: string; source?: Source }>, index: number) => void;
  /** "Gerar com IA". Return a Promise of the new text (or {text, source}); without it a version is simulated after 1.4 s. The new version is appended, marked "ia", and selected. */
  onGenerate?: (current: string, index: number) => Promise<FieldVersion> | void;
  /** Forces states, for documentation. */
  state?: "generating";
  menuOpen?: boolean;
}
export interface VideoReviewPlayerProps {
  src?: string;
  poster?: string;
  title?: string;
  /** seconds */
  duration?: number;
  index?: number;
  total?: number;
  fields?: { headline?: FieldVersion[]; caption?: FieldVersion[]; hashtags?: FieldVersion[] };
  status?: "pendente" | "carregando" | "aprovado" | "reprovado" | "arquivado";
  rejectReason?: string;
  loading?: boolean;
  onPrev?: () => void;
  onNext?: () => void;
  onApprove?: () => void;
  onReject?: (r: { reasons: string[]; note: string }) => void;
  onSave?: () => void;
  onCopy?: (text: string) => void;
  /** "Gerar com IA" on a field; return a Promise of the new text. */
  onGenerate?: (field: "headline" | "caption" | "hashtags", current: string, index: number) => Promise<FieldVersion> | void;
  /** Documentation only: force a field into the generating state / open its … menu. */
  generating?: "headline" | "caption" | "hashtags";
  openMenu?: "headline" | "caption" | "hashtags";
  /** Keep the reject sheet inside the parent (previews). */
  contained?: boolean;
}
export interface TeleprompterScene { label: string; title: string; /** Lines split by \n. */ text: string; done?: boolean; }
export interface TeleprompterProps {
  scenes: TeleprompterScene[];
  defaultScene?: number;
  /** 28–64, default 40 */
  fontSize?: number;
  /** 1–10, default 3 */
  speed?: number;
  mode?: "auto" | "manual";
  onExit?: () => void;
  onToggleDone?: (index: number, done: boolean) => void;
  /** ms before the bars hide while scrolling, default 2500 */
  hideAfter?: number;
  elapsed?: number;
}

/* ---------- Scoreboard & gamification ---------- */
export interface TimerCardProps { stages?: string[]; defaultStage?: string; /** seconds per stage today */ today?: Record<string, number>; title?: string; onComplete?: (stage: string, seconds: number) => void; status?: "idle" | "running" | "paused" | "done"; elapsed?: number; }
export interface ScoreboardProps { items: Array<{ label: string; value: React.ReactNode; hint?: string }>; /** index of the single acid item, default 0 */ highlight?: number; }
export interface StreakBadgeProps { days: number; /** 14 booleans, oldest first, last = today */ history: boolean[]; today?: string | Date; label?: string; }
export interface GoalRingProps { value: number; max: number; label?: string; hint?: string; size?: number; stroke?: number; surface?: "paper" | "panel"; unit?: string; }
export interface LevelProgressProps { level: number; title: string; current: number; target: number; unit?: string; remainingLabel?: string; }
export interface AchievementCardProps { title: string; description?: string; unlocked?: boolean; date?: string; progress?: { value: number; max: number }; icon?: IconName; }
export interface ActionBarProps { children: React.ReactNode; }

export declare const TextField: React.FC<TextFieldProps>;
export declare const TextArea: React.FC<TextAreaProps>;
export declare const Select: React.FC<SelectProps>;
export declare const DatePicker: React.FC<DatePickerProps>;
export declare const Checkbox: React.FC<CheckboxProps>;
export declare const RadioGroup: React.FC<RadioGroupProps>;
export declare const Switch: React.FC<SwitchProps>;
export declare const Stepper: React.FC<StepperProps>;
export declare const Modal: React.FC<ModalProps>;
export declare const Toast: React.FC<ToastProps>;
export declare const ToastViewport: React.FC<ToastViewportProps>;
export declare function toast(opts: ToastOptions | string): number;
export declare const UploadDropzone: React.FC<UploadDropzoneProps>;
export declare const UploadProgress: React.FC<UploadProgressProps>;
export declare const EmptyState: React.FC<EmptyStateProps>;
export declare const SourceTag: React.FC<SourceTagProps>;
export declare const Menu: React.FC<MenuProps>;
export declare const ScriptItemCard: React.FC<ScriptItemCardProps>;
export declare const ScriptItemList: React.FC<ScriptItemListProps>;
export declare const VersionedField: React.FC<VersionedFieldProps>;
export declare const VideoReviewPlayer: React.FC<VideoReviewPlayerProps>;
export declare const Teleprompter: React.FC<TeleprompterProps>;
export declare const TimerCard: React.FC<TimerCardProps>;
export declare const Scoreboard: React.FC<ScoreboardProps>;
export declare const StreakBadge: React.FC<StreakBadgeProps>;
export declare const GoalRing: React.FC<GoalRingProps>;
export declare const LevelProgress: React.FC<LevelProgressProps>;
export declare const AchievementCard: React.FC<AchievementCardProps>;
export declare const ActionBar: React.FC<ActionBarProps>;
