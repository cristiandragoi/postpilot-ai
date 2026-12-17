export default function SectionHeading({ eyebrow, title, body, center = false, className = "" }) {
  return (
    <div className={`${center ? "mx-auto max-w-2xl text-center" : "max-w-2xl"} ${className}`}>
      {eyebrow && <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">{eyebrow}</p>}
      <h2 className="mt-3 font-display text-2xl font-semibold tracking-tight text-balance sm:text-[2rem]">{title}</h2>
      {body && <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{body}</p>}
    </div>
  );
}