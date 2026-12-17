import { createFileRoute } from "@tanstack/react-router";
import LegalPage from "@/components/site/LegalPage";

export const Route = createFileRoute("/_site/data-deletion")({
  head: () => ({
    meta: [
      { title: "Data deletion — PostPilot" },
      {
        name: "description",
        content: "How to request deletion of your PostPilotGUI account, workspace data and connected social accounts.",
      },
    ],
  }),
  component: () => <LegalPage docKey="data_deletion" />,
});