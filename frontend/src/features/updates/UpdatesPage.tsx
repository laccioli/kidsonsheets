import { useEffect } from 'react'
import { AppNav } from '../../components/AppNav'
import { CHANGELOG, type ChangelogItem } from '../../lib/changelog'
import { markUpdatesSeen } from '../../lib/updatesSeen'
import { useAuth } from '../auth/AuthContext'
import { SuburbanNightBackdrop } from '../sheet/icons/KobIcons'

function formatDatePt(iso: string): string {
  const parts = iso.split('-')
  if (parts.length !== 3) return iso
  return `${parts[2]}/${parts[1]}/${parts[0]}`
}

function ItemList({ items }: { items: ChangelogItem[] }) {
  return (
    <ul className="space-y-2 text-[15px] leading-relaxed text-ink-soft list-disc pl-5">
      {items.map((item, itemIdx) => (
        <li key={itemIdx}>
          {item.title && <strong className="font-bold text-ink">{item.title}: </strong>}
          <span>{item.text}</span>
        </li>
      ))}
    </ul>
  )
}

export function UpdatesPage() {
  const { user } = useAuth()
  const userId = user?.id
  const current = CHANGELOG[0]

  useEffect(() => {
    if (userId !== undefined) markUpdatesSeen(userId)
  }, [userId])

  return (
    <div className="relative min-h-screen bg-[#120822] text-[#F3EADB] flex flex-col">
      <SuburbanNightBackdrop variant="list" />

      <AppNav active="updates" />

      <main className="relative z-10 flex-1 max-w-4xl w-full mx-auto px-4 sm:px-6 py-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-7 kob-rise-in">
          <div>
            <h1 className="font-display text-4xl sm:text-5xl uppercase tracking-wide text-[#FFFDF7] kob-title-shadow leading-none">
              Notas de Atualização
            </h1>
            <p className="mt-2 text-[15px] text-[#C7AFE8]">
              O que mudou no Kids on Sheets em cada versão.
            </p>
          </div>

          {current && (
            <div
              data-testid="updates-current-version"
              className="self-start sm:self-auto inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg border-2 border-line bg-[#F2C230] text-ink shadow-[3px_3px_0_#11081F]"
            >
              <span className="font-display text-lg uppercase tracking-wide leading-none">
                Versão atual: {current.version}
              </span>
              <span className="text-xs font-bold text-muted">
                · {formatDatePt(current.date)}
              </span>
            </div>
          )}
        </div>

        <div className="space-y-4">
          {CHANGELOG.map((entry, idx) => (
            <article
              key={entry.version}
              data-testid="updates-card"
              className="rounded-xl border-2 border-line bg-paper text-ink p-5 shadow-[4px_4px_0_#11081F] kob-rise-in"
              style={{ animationDelay: `${Math.min(idx, 6) * 40}ms` }}
            >
              <header className="flex flex-wrap items-center justify-between gap-2 pb-3 mb-3 border-b-2 border-dashed border-rule">
                <div className="flex items-center gap-2.5">
                  <span className="inline-flex items-center px-3 py-0.5 rounded-md border-2 border-line bg-[#F2C230] font-display text-xl uppercase tracking-wide text-ink shadow-[2px_2px_0_#17111F]">
                    v{entry.version}
                  </span>
                  {idx === 0 && (
                    <span className="font-brush text-lg text-berry leading-none">
                      Mais recente
                    </span>
                  )}
                </div>
                <time
                  dateTime={entry.date}
                  className="text-xs font-bold uppercase tracking-wider text-subtle"
                >
                  {formatDatePt(entry.date)}
                </time>
              </header>

              {entry.items && entry.items.length > 0 && <ItemList items={entry.items} />}

              {entry.sections && entry.sections.length > 0 && (
                <div className="space-y-5">
                  {entry.sections.map((section) => (
                    <section key={section.title} data-testid="updates-section">
                      <h3 className="mb-2 flex items-center gap-2 font-display text-xl uppercase tracking-wide text-berry leading-none">
                        <span>{section.title}</span>
                        <span className="flex-1 border-t-2 border-dashed border-rule" aria-hidden="true" />
                      </h3>
                      <ItemList items={section.items} />
                    </section>
                  ))}
                </div>
              )}
            </article>
          ))}
        </div>
      </main>
    </div>
  )
}
