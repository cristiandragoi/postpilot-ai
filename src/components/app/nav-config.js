import {
  Activity,
  BarChart3,
  Bell,
  Bot,
  Building2,
  CalendarDays,
  CheckSquare,
  Clapperboard,
  Clock,
  CreditCard,
  FileText,
  FolderOpen,
  Gauge,
  HeartPulse,
  HelpCircle,
  History,
  Image as ImageIcon,
  LayoutDashboard,
  LayoutTemplate,
  Lightbulb,
  LineChart,
  ListChecks,
  Megaphone,
  PenTool,
  ScrollText,
  Send,
  Settings,
  Share2,
  ShieldCheck,
  Sparkles,
  Target,
  TrendingUp,
  UserCog,
  UserPlus,
  Users,
  Workflow,
} from "lucide-react";

/**
 * Navigation is described by translation keys, never by literal labels: the sidebar
 * renders t(labelKey), so a language switch relabels the whole navigation without
 * touching routes, permissions or the adminOnly flag.
 */
export const NAV_GROUPS = [
  {
    labelKey: "nav.groupWorkspace",
    items: [
      { labelKey: "nav.overview", to: "/dashboard", icon: LayoutDashboard },
      { labelKey: "nav.command", to: "/command", icon: Sparkles },
      { labelKey: "nav.activity", to: "/activity", icon: Activity },
    ],
  },
  {
    labelKey: "nav.groupContent",
    items: [
      { labelKey: "nav.studio", to: "/studio", icon: PenTool },
      { labelKey: "nav.research", to: "/research", icon: TrendingUp },
      { labelKey: "nav.videoStudio", to: "/studio", icon: Clapperboard },
      { labelKey: "nav.imageStudio", to: "/media", icon: ImageIcon },
      { labelKey: "nav.media", to: "/media", icon: FolderOpen },
      { labelKey: "nav.templates", to: "/templates", icon: LayoutTemplate },
      { labelKey: "nav.ideas", to: "/ideas", icon: Lightbulb },
    ],
  },
  {
    labelKey: "nav.groupPublishing",
    items: [
      { labelKey: "nav.calendar", to: "/calendar", icon: CalendarDays },
      {
        labelKey: "nav.scheduledPosts",
        to: "/calendar",
        search: { view: "list", status: "scheduled" },
        icon: Clock,
      },
      { labelKey: "nav.drafts", to: "/drafts", icon: FileText },
      { labelKey: "nav.publishing", to: "/publishing", icon: ListChecks },
      { labelKey: "nav.approvalQueue", to: "/approval", icon: CheckSquare },
      { labelKey: "nav.published", icon: Send, soon: true },
    ],
  },
  {
    labelKey: "nav.groupMarketing",
    items: [
      { labelKey: "nav.campaigns", to: "/campaigns", icon: Megaphone },
      { labelKey: "nav.brands", to: "/brands", icon: Building2 },
      { labelKey: "nav.audience", icon: Users, soon: true },
      { labelKey: "nav.competitors", icon: Target, soon: true },
      { labelKey: "nav.analytics", icon: BarChart3, soon: true },
      { labelKey: "nav.growth", icon: LineChart, soon: true },
    ],
  },
  {
    labelKey: "nav.groupAutomation",
    items: [
      { labelKey: "nav.workflow", icon: Workflow, soon: true },
      { labelKey: "nav.agents", icon: Bot, soon: true },
      { labelKey: "nav.automationHistory", icon: History, soon: true },
    ],
  },
  {
    labelKey: "nav.groupManagement",
    items: [
      { labelKey: "nav.social", to: "/social", icon: Share2 },
      { labelKey: "nav.team", icon: UserPlus, soon: true },
      { labelKey: "nav.notifications", icon: Bell, soon: true },
      { labelKey: "nav.subscription", icon: CreditCard, soon: true },
      { labelKey: "common.settings", to: "/settings", icon: Settings },
      { labelKey: "nav.help", icon: HelpCircle, soon: true },
    ],
  },
  {
    labelKey: "nav.groupAdmin",
    adminOnly: true,
    items: [
      { labelKey: "nav.integrationStatus", to: "/integration-status", icon: ShieldCheck },
      { labelKey: "nav.platformAdmin", icon: ShieldCheck, soon: true },
      { labelKey: "nav.userManagement", icon: UserCog, soon: true },
      { labelKey: "nav.subscriptionManagement", icon: CreditCard, soon: true },
      { labelKey: "nav.usageMonitoring", icon: Gauge, soon: true },
      { labelKey: "nav.systemHealth", icon: HeartPulse, soon: true },
      { labelKey: "nav.auditLogs", icon: ScrollText, soon: true },
    ],
  },
];