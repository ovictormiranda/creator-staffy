import { cn } from "@/lib/cn";

export interface AvatarProps {
  name: string;
  initials?: string;
  size?: "md" | "lg";
  showName?: boolean;
}

export function Avatar({ name, initials, size, showName }: AvatarProps) {
  const texto =
    initials ??
    (name || "")
      .split(/\s+/)
      .map((palavra) => palavra[0])
      .join("")
      .slice(0, 2)
      .toUpperCase();
  const disco = (
    <span className={cn("cs-avatar", size === "lg" && "cs-avatar-lg")} aria-label={name} role="img">
      {texto}
    </span>
  );
  if (!showName) return disco;
  return (
    <span className="cs-avatar-wrap">
      {disco}
      <span className="cs-avatar-name">{name}</span>
    </span>
  );
}
