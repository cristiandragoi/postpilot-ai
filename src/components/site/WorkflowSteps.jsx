const STEPS = [
  {
    n: "01",
    title: "Brief the studio",
    body: "Choose the brand, objective, platform and format. Set tone, length, call to action and how many variations you want.",
  },
  {
    n: "02",
    title: "Generate structured drafts",
    body: "Each variation arrives with a title, hook, body, caption, hashtags, CTA and visual notes — not a wall of text you have to reformat.",
  },
  {
    n: "03",
    title: "Review and refine",
    body: "Edit any section, regenerate one section at a time, flag regulated topics for editorial review, and keep versions you can return to.",
  },
  {
    n: "04",
    title: "Schedule or export",
    body: "Assign a date and time on the calendar, submit for approval, or export for manual publishing while channel connections are pending.",
  },
];

export default function WorkflowSteps() {
  return (
    <div className="grid gap-px overflow-hidden rounded-2xl border border-border bg-border sm:grid-cols-2 lg:grid-cols-4">
      {STEPS.map((s) => (
        <div key={s.n} className="bg-card p-6">
          <span className="font-mono text-[11px] font-medium tracking-widest text-primary">{s.n}</span>
          <h3 className="mt-3 font-display text-[15px] font-semibold">{s.title}</h3>
          <p className="mt-2 text-[13px] leading-relaxed text-muted-foreground">{s.body}</p>
        </div>
      ))}
    </div>
  );
}