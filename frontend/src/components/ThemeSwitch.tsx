import { toggleTheme, useTheme } from '../lib/theme'

/** Chave do modo escuro: um sol sorrindo que vira uma lua dormindo. */
export function ThemeSwitch({ className = '' }: { className?: string }) {
  const dark = useTheme() === 'dark'
  return (
    <button
      type="button"
      role="switch"
      aria-checked={dark}
      aria-label="Modo escuro"
      title={dark ? 'Acordar o sol' : 'Chamar a lua'}
      data-testid="theme-switch"
      onClick={(e) => {
        const box = e.currentTarget.getBoundingClientRect()
        toggleTheme({ x: box.left + box.width / 2, y: box.top + box.height / 2 })
      }}
      className={`kob-theme-switch focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F2C230] ${className}`}
    >
      <svg className="kob-theme-stars" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
        <path d="M6 1l1.2 3.3L10.5 5.500 7.200 6.700 6 10 4.800 6.700 1.500 5.500l3.300-1.200z" />
        <circle cx="14.500" cy="4" r="1.100" />
        <circle cx="13" cy="14" r="1.500" />
        <circle cx="5" cy="15.500" r="0.900" />
      </svg>
      <svg className="kob-theme-face" viewBox="0 0 26 26" aria-hidden="true">
        <circle cx="13" cy="13" r="11.500" fill={dark ? '#EFE4FF' : '#F2C230'} stroke="#17111F" strokeWidth="2" />
        {dark && (
          <g fill="#CDB8EC">
            <circle cx="17.500" cy="6.500" r="1.800" />
            <circle cx="7" cy="8" r="1.200" />
          </g>
        )}
        <g fill="none" stroke="#17111F" strokeWidth="1.700" strokeLinecap="round">
          {dark ? (
            <path d="M7.500 12.500q1.500 1.800 3 0M15.500 12.500q1.500 1.800 3 0M12 16.800q1 .9 2 0" />
          ) : (
            <path d="M9 11.300v1M17 11.300v1M10.500 15.500q2.500 2.600 5 0" />
          )}
        </g>
        <g fill="#FF7FB0" opacity="0.850">
          <circle cx="7" cy="15.700" r="1.500" />
          <circle cx="19" cy="15.700" r="1.500" />
        </g>
      </svg>
    </button>
  )
}
