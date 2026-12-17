import { createFileRoute } from "@tanstack/react-router";
import LegalPage from "@/components/site/LegalPage";

export const Route = createFileRoute("/_site/privacy")({
  head: () => ({
    meta: [
      { title: "Privacy policy — PostPilot" },
      { name: "description", content: "How PostPilotGUI handles account data, workspace content and AI requests." },
    ],
  }),
  component: () => <LegalPage docKey="privacy" />,
});