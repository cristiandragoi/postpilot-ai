import { createFileRoute } from "@tanstack/react-router";
import LegalPage from "@/components/site/LegalPage";

export const Route = createFileRoute("/_site/cookies")({
  head: () => ({
    meta: [
      { title: "Cookie policy — PostPilot" },
      { name: "description", content: "Which browser storage PostPilotGUI uses and why." },
    ],
  }),
  component: () => <LegalPage docKey="cookies" />,
});