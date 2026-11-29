import { cn } from "@/lib/cn";
import { Chip, type ChipProps } from "./Chip";

export interface WeekPost {
  title: string;
  time: string;
  platform: string;
  /** "Scheduled" | "Posted" | "Draft" | "Review" viram tons de chip. */
  status?: string;
}

export interface WeekBoardProps {
  days: Array<{ label: string; date: string | number; today?: boolean; posts?: WeekPost[] }>;
  emptyText?: string;
  className?: string;
}

const TOM_DO_STATUS: Record<string, ChipProps["tone"]> = {
  scheduled: "ink",
  posted: "acid",
  draft: "outline",
  review: "neutral",
};

export function WeekBoard({ days = [], emptyText, className }: WeekBoardProps) {
  return (
    <div
      className={cn("cs-week", className)}
      style={{ gridTemplateColumns: `repeat(${days.length}, minmax(0, 1fr))` }}
    >
      {days.map((d, i) => (
        <div key={i} className="cs-week-day" data-today={d.today ? "true" : undefined}>
          <div className="cs-week-head">
            <b>{d.date}</b>
            {d.label}
          </div>
          <div className="cs-week-col">
            {d.posts && d.posts.length ? (
              d.posts.map((post, j) => (
                <div key={j} className="cs-post">
                  <div className="cs-post-top">
                    <span>{`${post.platform} · ${post.time}`}</span>
                    {post.status ? (
                      <Chip tone={TOM_DO_STATUS[post.status.toLowerCase()] || "neutral"}>{post.status}</Chip>
                    ) : null}
                  </div>
                  <p className="cs-post-title">{post.title}</p>
                </div>
              ))
            ) : (
              <span className="cs-week-empty">{emptyText || "Nothing planned"}</span>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}
