import { Link } from "@tanstack/react-router";
import { cn } from "@/lib/utils";

const SIZES = {
  sm: { box: "size-8 rounded-[10px]", icon: "size-4", text: "text-[15px]" },
  md: { box: "size-9 rounded-xl", icon: "size-[18px]", text: "text-[17px]" },
  lg: { box: "size-11 rounded-[14px]", icon: "size-[22px]", text: "text-xl" },
};

function Mark({ size = "md" }) {
  const s = SIZES[size] ?? SIZES.md;
  return (
    <span
      className={cn(
        "relative grid shrink-0 place-items-center bg-primary text-primary-foreground shadow-sm shadow-primary/25",
        s.box,
      )}
      aria-hidden="true"
    >
      <svg viewBox="0 0 24 24" fill="none" className={s.icon}>
        <path d="M20.5 3.5 3.8 9.9c-.9.35-.88 1.62.03 1.94l6.05 2.1 2.1 6.06c.32.9 1.6.93 1.95.03L20.5 3.5Z" fill="currentColor" opacity="0.95" />
        <path d="M20.5 3.5 9.88 13.94" stroke="hsl(var(--primary))" strokeWidth="1.6" strokeLinecap="round" />
      </svg>
      <span className="absolute -right-0.5 -top-0.5 size-2 rounded-full bg-[hsl(262_80%_66%)] ring-2 ring-background" />
    </span>
  );
}

export default function Logo({ size = "md", showWord = true, to = "/", className = "" }) {
  const s = SIZES[size] ?? SIZES.md;
  const content = (
    <span className={cn("flex items-center gap-2.5", className)}>
      <Mark size={size} />
      {showWord && (
        <span className={cn("font-display font-semibold tracking-tight text-foreground", s.text)}>
          PostPilot<span className="text-primary">GUI</span>
        </span>
      )}
    </span>
  );

  if (!to) return content;
  return (
    <Link to={to} className="inline-flex items-center rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background">
      {content}
    </Link>
  );
}