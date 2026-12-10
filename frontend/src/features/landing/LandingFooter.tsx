import type { CSSProperties } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, ArrowUpRight, GitBranch, Globe, Play } from 'lucide-react'
import inlineLogo from '../../assets/logo-kids-on-sheets-inline.svg'

// Botões de dentro: mesmo estilo dos botões da página (borda de tinta e sombra dura)
const ENTER_CLASS =
  'min-h-[44px] inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg border-2 border-[#FFFDF7]/35 bg-[#26153F]/85 px-4 py-1.5 font-display text-lg uppercase tracking-wider text-[#FFFDF7] shadow-[3px_3px_0_#11081F] hover:border-[#FFFDF7]/60 hover:bg-[#351D57] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F2C230]'

const GUEST_CLASS =
  'min-h-[44px] inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg border-2 border-[#17111F] bg-[#F2C230] px-4 py-1.5 font-display text-lg uppercase tracking-wider text-[#17111F] shadow-[3px_3px_0_#11081F] hover:bg-[#F7CF52] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E5348B]'

// Links de fora: pílulas
const EXTERNAL_LINK_CLASS =
  'min-h-[44px] inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full border border-[#C7AFE8]/40 bg-[#26153F]/70 px-4 text-sm font-extrabold text-[#FFFDF7] hover:border-[#C7AFE8]/70 hover:bg-[#351D57] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F2C230]'

/**
 * Rodapé da apresentação: frase e atalhos de dentro à esquerda, links do autor à direita,
 * divisória inteira, créditos do jogo e a assinatura gigante na última linha.
 */
export function LandingFooter() {
  return (
    <footer className="relative z-10 mt-16 overflow-hidden border-t border-[#C7AFE8]/20 bg-[#0D0619]/85 sm:mt-24">
      <div className="mx-auto w-full max-w-[1320px] px-4 pt-8 sm:px-6 sm:pt-10">
        <div className="grid grid-cols-1 items-start gap-8 md:grid-cols-[minmax(0,1fr)_auto]">
          <div className="min-w-0">
            <p className="font-display text-xl uppercase leading-tight tracking-wide text-[#FFFDF7] sm:text-2xl">
              Gerenciador de fichas de Kids on Bikes.
            </p>
            <div className="mt-4 flex flex-wrap gap-3">
              <Link to="/login" data-testid="landing-footer-enter" className={ENTER_CLASS}>
                <ArrowRight className="h-5 w-5 shrink-0" aria-hidden="true" />
                <span>Entrar</span>
              </Link>
              <Link to="/convidado" data-testid="landing-footer-guest" className={GUEST_CLASS}>
                <Play className="h-5 w-5 shrink-0 fill-current" aria-hidden="true" />
                <span>Testar a ficha</span>
              </Link>
            </div>
          </div>

          <div className="min-w-0 md:text-right">
            <p className="font-brush text-lg leading-none tracking-wider text-[#FF6BB5] uppercase">Autor</p>
            <div className="mt-4 flex flex-wrap gap-2.5 md:justify-end">
              <a
                href="https://leonardoduailibi.com.br"
                target="_blank"
                rel="noopener noreferrer"
                data-testid="landing-footer-site"
                className={EXTERNAL_LINK_CLASS}
              >
                <Globe className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Site</span>
                <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-[#C7AFE8]" aria-hidden="true" />
              </a>
              <a
                href="https://github.com/laccioli"
                target="_blank"
                rel="noopener noreferrer"
                data-testid="landing-footer-github"
                className={EXTERNAL_LINK_CLASS}
              >
                <GitBranch className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>GitHub</span>
                <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-[#C7AFE8]" aria-hidden="true" />
              </a>
            </div>
          </div>
        </div>

        {/* Divisória de ponta a ponta do miolo */}
        <div aria-hidden="true" className="mt-8 h-px w-full bg-[#C7AFE8]/20" />

        <p data-testid="fan-notice" className="mt-5 text-[13px] leading-relaxed text-[#C7AFE8]">
          <em>Kids on Bikes</em> é um RPG de Jonathan Gilmour e Doug Levandowski, criado pela Hunters Entertainment e
          publicado pela Renegade Game Studios. <em>Kids on Sheets</em> é um projeto de fã, não oficial, sem vínculo com
          os autores nem com as editoras.
        </p>
      </div>

      {/* Última linha: a assinatura de ponta a ponta, inteira, com um respiro pequeno embaixo */}
      <div className="mt-8 w-full px-3 pb-4 sm:mt-10 sm:px-6 sm:pb-6">
        <div
          data-testid="landing-wordmark"
          aria-hidden="true"
          className="kob-footer-wordmark"
          style={{ '--kob-wordmark': `url("${inlineLogo}")` } as CSSProperties}
        />
      </div>
    </footer>
  )
}
