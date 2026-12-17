import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { CheckCircle2, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { submitContactMessage } from "@/lib/server-fns";

export const Route = createFileRoute("/_site/contact")({
  head: () => ({
    meta: [
      { title: "Contact — PostPilot" },
      { name: "description", content: "Questions about PostPilot plans, features or data handling? Send us a message." },
    ],
  }),
  component: ContactPage,
});

const TOPICS = ["Product question", "Plans and billing", "Data and privacy", "Partnership", "Something else"];

// The server answers malformed input with a schema report meant for machines.
// People get one plain sentence instead.
function friendlyError(message) {
  const text = typeof message === "string" ? message.trim() : "";
  if (!text || text.startsWith("[") || text.length > 240) {
    return "Please check your name, email address and message, then try again.";
  }
  return text;
}

function ContactPage() {
  const [form, setForm] = useState({ name: "", email: "", company: "", topic: TOPICS[0], message: "", website: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e?.target ? e.target.value : e }));

  async function submit(e) {
    e.preventDefault();
    const message = form.message.trim();
    if (!form.name.trim()) return setError("Please add your name.");
    if (message.length < 10) return setError("Please write at least 10 characters so we can help.");
    setBusy(true);
    setError("");
    try {
      await submitContactMessage({
        data: { ...form, name: form.name.trim(), email: form.email.trim(), message },
      });
      setSent(true);
    } catch (err) {
      setError(friendlyError(err?.message));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="container-page py-16 sm:py-20">
      <div className="grid gap-10 lg:grid-cols-[1fr_1.1fr]">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">Contact</p>
          <h1 className="mt-3 font-display text-3xl font-semibold tracking-tight sm:text-4xl">Talk to us</h1>
          <p className="mt-4 max-w-md text-[14.5px] leading-relaxed text-muted-foreground">
            Ask about the platform, the plans, or how your content is stored. Messages are stored in the app and read
            by the team — this form does not subscribe you to anything.
          </p>
          <div className="mt-8 space-y-3 text-[13px] text-muted-foreground">
            <p>
              <span className="font-medium text-foreground">Support hours</span> · Monday to Friday, Central European
              Time
            </p>
            <p>
              <span className="font-medium text-foreground">Account deletion</span> · request it here and it is handled
              manually until automation is in place
            </p>
            <p>
              <span className="font-medium text-foreground">Security</span> · please do not send passwords or API keys
              through this form
            </p>
          </div>
        </div>

        <div className="relative rounded-2xl border border-border bg-card p-6 sm:p-8">
          {sent ? (
            <div className="py-10 text-center">
              <CheckCircle2 className="mx-auto size-8 text-primary" />
              <h2 className="mt-3 font-display text-lg font-semibold">Message received</h2>
              <p className="mx-auto mt-2 max-w-sm text-[13px] leading-relaxed text-muted-foreground">
                Thanks {form.name.split(" ")[0] || "for reaching out"} — your message is stored and will be read by a
                human. Replies come from a person, not an autoresponder.
              </p>
              <Button variant="outline" className="mt-5" onClick={() => setSent(false)}>
                Send another message
              </Button>
            </div>
          ) : (
            <form onSubmit={submit} className="space-y-3">
              {/* Honeypot: off-screen and skipped by keyboard navigation, so only a bot fills it. */}
              <div aria-hidden="true" className="absolute -left-[9999px] top-auto h-px w-px overflow-hidden">
                <Label htmlFor="contact-website">Website</Label>
                <Input
                  id="contact-website"
                  name="website"
                  tabIndex={-1}
                  autoComplete="off"
                  value={form.website}
                  onChange={set("website")}
                />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <Label className="text-[12px]">Name *</Label>
                  <Input value={form.name} onChange={set("name")} required maxLength={120} />
                </div>
                <div>
                  <Label className="text-[12px]">Email *</Label>
                  <Input type="email" value={form.email} onChange={set("email")} required maxLength={160} />
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <Label className="text-[12px]">Company</Label>
                  <Input value={form.company} onChange={set("company")} maxLength={160} />
                </div>
                <div>
                  <Label className="text-[12px]">Topic</Label>
                  <Select value={form.topic} onValueChange={set("topic")}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {TOPICS.map((t) => (
                        <SelectItem key={t} value={t}>
                          {t}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div>
                <Label className="text-[12px]">Message *</Label>
                <Textarea
                  value={form.message}
                  onChange={set("message")}
                  rows={6}
                  required
                  minLength={10}
                  maxLength={3000}
                  placeholder="What would you like to know?"
                />
              </div>
              {error && (
                <p className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-[12px] text-destructive">
                  {error}
                </p>
              )}
              <Button type="submit" className="w-full rounded-full" disabled={busy}>
                {busy && <Loader2 className="mr-1.5 size-4 animate-spin" />}
                Send message
              </Button>
              <p className="text-center text-[11px] text-muted-foreground">
                By sending this form you agree that we may store your message to answer it.
              </p>
            </form>
          )}
        </div>
      </div>
    </section>
  );
}