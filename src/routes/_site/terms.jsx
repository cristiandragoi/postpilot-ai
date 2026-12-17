import { createFileRoute } from "@tanstack/react-router";
import LegalPage from "@/components/site/LegalPage";

export const Route = createFileRoute("/_site/terms")({
  head: () => ({
    meta: [
      { title: "Terms of service — PostPilot" },
      { name: "description", content: "The rules for using PostPilotGUI, including acceptable use and AI output." },
    ],
  }),
  component: () => <LegalPage docKey="terms" />,
});