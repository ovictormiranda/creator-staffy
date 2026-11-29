import { expectSameMarkup, loadOriginal } from "./ds-oracle";

const EXPORTACOES = [
  "Button", "Chip", "StepBadge", "Card", "StatCard", "ProgressBar", "SegmentedControl",
  "SearchField", "Avatar", "Icon", "IconButton", "NavSidebar", "InsightBanner", "Heatmap",
  "WeekBoard", "TabBar", "TextField", "TextArea", "Select", "DatePicker", "Checkbox",
  "RadioGroup", "Switch", "Stepper", "Modal", "Toast", "ToastViewport", "toast",
  "UploadDropzone", "UploadProgress", "EmptyState", "SourceTag", "Menu", "ScriptItemCard",
  "ScriptItemList", "VersionedField", "VideoReviewPlayer", "Teleprompter", "TimerCard",
  "Scoreboard", "StreakBadge", "GoalRing", "LevelProgress", "AchievementCard", "ActionBar",
];

describe("oráculo do design system", () => {
  it("carrega as 45 exportações do bundle original", () => {
    expect(Object.keys(loadOriginal()).sort()).toEqual([...EXPORTACOES].sort());
  });

  it("acusa diferença de marcação", () => {
    const Errado = () => <button className="x">Oi</button>;
    expect(() => expectSameMarkup("Button", Errado, {})).toThrow();
  });

  it("aceita marcação igual com atributos em outra ordem", () => {
    const Original = loadOriginal().Chip as React.ComponentType<{ children: string }>;
    expect(() => expectSameMarkup("Chip", Original, { children: "Oi" })).not.toThrow();
  });
});
