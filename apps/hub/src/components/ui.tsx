import { motion } from "motion/react"
import type { LucideIcon } from "lucide-react"
import type { ReactNode } from "react"

/** Shared by every label the rail hides, so the collapse reads as one move. */
export const railLabel = (hidden: boolean) => ({
  initial: false,
  animate: { opacity: hidden ? 0 : 1, width: hidden ? 0 : "auto" },
  transition: { duration: 0.2, ease: "easeInOut" as const },
})

export function NavItem({
  icon: Icon,
  label,
  active,
  collapsed = false,
  onClick,
}: {
  icon: LucideIcon
  label: string
  active: boolean
  collapsed?: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      title={label}
      onClick={onClick}
      className={`flex w-full items-center rounded-xl py-2 text-sm transition-colors ${
        collapsed ? "justify-center" : "gap-3 px-3"
      } ${
        active
          ? "surface-2 font-semibold"
          : "muted hover:bg-[var(--line)] hover:text-[color:var(--ink)]"
      }`}
    >
      <Icon size={17} strokeWidth={active ? 2.2 : 1.8} className="shrink-0" />
      <motion.span
        {...railLabel(collapsed)}
        className="overflow-hidden whitespace-nowrap"
      >
        {label}
      </motion.span>
    </button>
  )
}

/** Round icon-only control, matching the pill's buttons. */
export function IconButton({
  icon: Icon,
  label,
  onClick,
  active = false,
  tone = "ghost",
}: {
  icon: LucideIcon
  label: string
  onClick?: () => void
  active?: boolean
  tone?: "ghost" | "solid" | "danger"
}) {
  const skin =
    tone === "danger"
      ? "text-red-400 hover:bg-red-500/15"
      : tone === "solid" || active
        ? "bg-[var(--accent)]/15 text-[color:var(--accent)]"
        : "muted hover:bg-[var(--line)] hover:text-[color:var(--ink)]"

  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      onClick={onClick}
      className={`grid size-8 shrink-0 place-items-center rounded-full transition-colors ${skin}`}
    >
      <Icon size={16} />
    </button>
  )
}

export function Button({
  children,
  onClick,
  variant = "soft",
  type = "button",
}: {
  children: ReactNode
  onClick?: () => void
  variant?: "soft" | "solid" | "ghost"
  type?: "button" | "submit"
}) {
  const skin =
    variant === "solid"
      ? "bg-[var(--accent)] text-black hover:brightness-110"
      : variant === "ghost"
        ? "muted hover:bg-[var(--line)] hover:text-[color:var(--ink)]"
        : "surface border border-[var(--line)] hover:bg-[var(--line)]"

  return (
    <button
      type={type}
      onClick={onClick}
      className={`flex items-center gap-2 rounded-full px-4 py-1.5 text-sm font-medium transition-colors ${skin}`}
    >
      {children}
    </button>
  )
}

export function Card({
  title,
  eyebrow,
  action,
  children,
  className = "",
}: {
  title?: string
  eyebrow?: string
  action?: ReactNode
  children: ReactNode
  className?: string
}) {
  return (
    <section className={`surface rounded-2xl p-5 ${className}`}>
      {(title || action) && (
        <header className="mb-4 flex items-start justify-between gap-3">
          <div>
            {eyebrow && <div className="eyebrow mb-1">{eyebrow}</div>}
            {title && <h2 className="text-base font-semibold">{title}</h2>}
          </div>
          {action}
        </header>
      )}
      {children}
    </section>
  )
}

export function Chip({ children }: { children: ReactNode }) {
  return (
    <span className="muted rounded-full border border-[var(--line)] px-2 py-0.5 text-[11px]">
      {children}
    </span>
  )
}

export function Empty({
  icon: Icon,
  title,
  note,
}: {
  icon: LucideIcon
  title: string
  note: string
}) {
  return (
    <div className="flex flex-col items-center gap-2 py-12 text-center">
      <div className="surface-2 grid size-11 place-items-center rounded-full">
        <Icon size={18} className="muted" />
      </div>
      <p className="text-sm font-medium">{title}</p>
      <p className="muted max-w-sm text-xs">{note}</p>
    </div>
  )
}

const fieldClass =
  "w-full rounded-xl border border-[var(--line)] bg-[var(--surface-2)] px-3 py-2 text-sm outline-none placeholder:text-[color:var(--muted)] focus:border-[color:var(--accent)]"

export function TextInput(props: React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input {...props} className={`${fieldClass} ${props.className ?? ""}`} />
  )
}

export function TextArea(
  props: React.TextareaHTMLAttributes<HTMLTextAreaElement>,
) {
  return (
    <textarea {...props} className={`${fieldClass} ${props.className ?? ""}`} />
  )
}
