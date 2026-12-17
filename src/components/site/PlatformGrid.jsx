const PLATFORMS = ["Instagram", "Facebook", "TikTok", "YouTube", "LinkedIn", "X", "Pinterest", "Threads"];

export default function PlatformGrid() {
  return (
    <section className="border-y border-border bg-muted/25 py-14">
      <div className="container-page">
        <p className="text-center text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">
          Built for the channels you publish on
        </p>
        <div className="mt-7 grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-8">
          {PLATFORMS.map((p) => (
            <div
              key={p}
              className="flex items-center justify-center gap-2 rounded-xl border border-border bg-background px-3 py-3 text-[13px] font-medium text-foreground/80"
            >
              <span className="size-1.5 rounded-full bg-primary/70" />
              {p}
            </div>
          ))}
        </div>
        <p className="mx-auto mt-6 max-w-2xl text-center text-xs leading-relaxed text-muted-foreground">
          The connection architecture for these channels is prepared. Automated publishing requires each
          platform's API approval, so today PostPilot prepares, reviews and exports content for manual
          publishing — and never simulates a connection it does not have.
        </p>
      </div>
    </section>
  );
}