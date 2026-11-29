import { useCallback, useEffect, useState } from "react"
import { motion } from "motion/react"
import {
  BarChart3,
  BookOpen,
  Home as HomeIcon,
  Moon,
  NotebookPen,
  PanelLeftClose,
  PanelLeftOpen,
  PencilLine,
  Repeat,
  Settings as SettingsIcon,
  Sparkles,
  Sun,
  Type,
  Zap,
} from "lucide-react"

import { IconButton, NavItem, railLabel } from "./components/ui"
import { HomeView } from "./views/Home"
import { InsightsView } from "./views/Insights"
import { NotetakerView } from "./views/Notetaker"
import { DictionaryView } from "./views/Dictionary"
import { SnippetsView } from "./views/Snippets"
import { StylesView } from "./views/Styles"
import { TransformsView } from "./views/Transforms"
import { ScratchpadView } from "./views/Scratchpad"
import { SettingsView } from "./views/Settings"

const SECTIONS = [
  { id: "home", label: "Home", icon: HomeIcon },
  { id: "notetaker", label: "Notetaker", icon: NotebookPen },
  { id: "insights", label: "Insights", icon: BarChart3 },
  { id: "dictionary", label: "Dictionary", icon: BookOpen },
  { id: "snippets", label: "Snippets", icon: Type },
  { id: "style", label: "Style", icon: Sparkles },
  { id: "transforms", label: "Transforms", icon: Repeat },
  { id: "scratchpad", label: "Scratchpad", icon: PencilLine },
] as const

type SectionId = (typeof SECTIONS)[number]["id"] | "settings"

const NAV_WIDTH = 230
const RAIL_WIDTH = 72

function initialSection(): SectionId {
  const hash = window.location.hash.slice(1) as SectionId
  return SECTIONS.some((section) => section.id === hash) || hash === "settings"
    ? hash
    : "home"
}

export default function App() {
  const [section, setSection] = useState<SectionId>(initialSection)
  const [theme, setTheme] = useState<"dark" | "light">(
    () => (localStorage.getItem("wispr-theme") as "dark" | "light") || "dark",
  )
  const [navCollapsed, setNavCollapsed] = useState(
    () => localStorage.getItem("wispr-nav") === "collapsed",
  )

  useEffect(() => {
    document.documentElement.dataset.theme = theme
    localStorage.setItem("wispr-theme", theme)
  }, [theme])

  useEffect(() => {
    localStorage.setItem("wispr-nav", navCollapsed ? "collapsed" : "open")
  }, [navCollapsed])

  useEffect(() => {
    const onHashChange = () => setSection(initialSection())
    window.addEventListener("hashchange", onHashChange)
    return () => window.removeEventListener("hashchange", onHashChange)
  }, [])

  const go = useCallback((next: SectionId) => {
    window.location.hash = next
    setSection(next)
  }, [])

  const title =
    section === "settings"
      ? "Settings"
      : (SECTIONS.find((entry) => entry.id === section)?.label ?? "Hub")

  return (
    <div className="flex h-full">
      <motion.aside
        initial={false}
        animate={{ width: navCollapsed ? RAIL_WIDTH : NAV_WIDTH }}
        transition={{ duration: 0.24, ease: "easeInOut" }}
        className="flex shrink-0 flex-col gap-1 overflow-hidden border-r border-[var(--line)] p-4"
      >
        <div
          className={`mb-4 flex items-center ${
            navCollapsed ? "justify-center" : "gap-2 px-2"
          }`}
        >
          <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-[var(--accent)]/15 text-[color:var(--accent)]">
            <Zap size={15} />
          </span>
          <motion.span
            {...railLabel(navCollapsed)}
            className="overflow-hidden whitespace-nowrap text-sm font-semibold"
          >
            Wispr Hub
          </motion.span>
        </div>

        {SECTIONS.map((entry) => (
          <NavItem
            key={entry.id}
            icon={entry.icon}
            label={entry.label}
            active={section === entry.id}
            collapsed={navCollapsed}
            onClick={() => go(entry.id)}
          />
        ))}

        <div className="mt-auto">
          <NavItem
            icon={SettingsIcon}
            label="Settings"
            active={section === "settings"}
            collapsed={navCollapsed}
            onClick={() => go("settings")}
          />
        </div>
      </motion.aside>

      <main className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center justify-between border-b border-[var(--line)] px-7 py-4">
          <div className="flex items-center gap-3">
            <IconButton
              icon={navCollapsed ? PanelLeftOpen : PanelLeftClose}
              label={navCollapsed ? "Show menu" : "Hide menu"}
              onClick={() => setNavCollapsed(!navCollapsed)}
            />
            <h1 className="text-sm font-semibold tracking-wide">{title}</h1>
          </div>
          <div className="flex items-center gap-2">
            <IconButton
              icon={theme === "dark" ? Sun : Moon}
              label={theme === "dark" ? "Light mode" : "Dark mode"}
              onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
            />
          </div>
        </header>

        <div className="scroll flex-1 overflow-y-auto px-7 py-6">
          {section === "home" && <HomeView go={go} />}
          {section === "notetaker" && <NotetakerView />}
          {section === "insights" && <InsightsView />}
          {section === "dictionary" && <DictionaryView />}
          {section === "snippets" && <SnippetsView />}
          {section === "style" && <StylesView />}
          {section === "transforms" && <TransformsView />}
          {section === "scratchpad" && <ScratchpadView />}
          {section === "settings" && <SettingsView />}
        </div>
      </main>
    </div>
  )
}
