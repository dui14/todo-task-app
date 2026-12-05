import { TASKS_VISIBLE } from "../features/lists/limits"
import { useT } from "../i18n"

/** Last row of a capped task table: "More +N" expands the table in place, "Show less" collapses it. */
export default function TableMore({ colSpan, total, expanded, onToggle, testId }: { colSpan: number; total: number; expanded: boolean; onToggle: () => void; testId: string }) {
  const { t } = useT()
  const hidden = total - TASKS_VISIBLE
  if (hidden <= 0) return null
  return (
    <tr className="more-row">
      <td colSpan={colSpan}>
        <button className="more-btn" data-testid={testId} aria-expanded={expanded} onClick={onToggle}>
          {expanded ? t("common.showLess") : <>{t("common.more")} <span className="more-count">+{hidden}</span></>}
        </button>
      </td>
    </tr>
  )
}
