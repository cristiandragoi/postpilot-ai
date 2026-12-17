import { createFileRoute } from "@tanstack/react-router";
import LegalPage from "@/components/site/LegalPage";

export const Route = createFileRoute("/_site/imprint")({
  head: () => ({
    meta: [
      { title: "Imprint — PostPilot" },
      { name: "description", content: "Provider information for the PostPilotGUI service." },
    ],
  }),
  component: () => <LegalPage docKey="imprint" />,
});