import { useLightOnly } from '../../lib/theme'
import { Link } from 'react-router-dom'
import { ArrowRight, Play } from 'lucide-react'
import { KidsOnSheetsLogo } from '../../components/KidsOnSheetsLogo'
import { usePageTitle } from '../../lib/title'
import { SuburbanNightBackdrop } from '../sheet/icons/KobIcons'
import { GlassSheetShowcase } from './GlassSheetShowcase'
import { LandingCarousel } from './LandingCarousel'
import { LandingFooter } from './LandingFooter'
import { LandingPieces } from './LandingPieces'
import { RevealBlock } from './RevealBlock'
import { handleSpotlightMove } from './spotlight'

const PRIMARY_CTA_CLASS =
  'min-h-[48px] inline-flex items-center justify-center gap-2 rounded-lg border-2 border-line bg-[#F2C230] hover:bg-[#F7CF52] text-ink font-display text-xl uppercase tracking-wider px-5 py-2 shadow-[3px_3px_0_#11081F] cursor-pointer focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-[#E5348B]'

const SECONDARY_CTA_CLASS =
  'min-h-[48px] inline-flex items-center justify-center gap-2 rounded-lg border-2 border-[#FFFDF7]/35 bg-[#26153F]/85 hover:bg-[#351D57] hover:border-[#FFFDF7]/60 text-[#FFFDF7] font-display text-xl uppercase tracking-wider px-5 py-2 shadow-[3px_3px_0_#11081F] cursor-pointer focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-[#F2C230]'

const CONTENT_CLASS = 'mx-auto w-full max-w-[1320px] px-4 sm:px-6'

const MARQUEE_WORDS = ['Fichas', 'Dados', 'Tokens', 'Mochila', 'Relações', 'Caderno', 'Mesas', 'PDF', 'JSON']

/** Um grupo da faixa: as palavras duas vezes, para cobrir telas largas. O laço usa dois grupos iguais. */
function MarqueeGroup() {
  return (
    <div className="flex shrink-0 items-center">
      {[...MARQUEE_WORDS, ...MARQUEE_WORDS].map((word, index) => (
        <span key={index} className="flex shrink-0 items-center">
          <span className="whitespace-nowrap px-5 font-display text-2xl uppercase leading-none tracking-wider text-ink sm:px-7 sm:text-3xl">
            {word}
          </span>
          <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-[#17111F] sm:h-3 sm:w-3" />
        </span>
      ))}
    </div>
  )
}

const TABLE_STEPS = [
  {
    title: 'O mestre cria a mesa',
    text: 'Dá um nome à campanha e recebe um código de convite.',
  },
  {
    title: 'Passa o código',
    text: 'Quem tem conta entra na mesa com ele.',
  },
  {
    title: 'Cada jogador vincula a ficha',
    text: 'O mestre lê as fichas do grupo e edita quando precisa. Os personagens da mesa aparecem sozinhos nas Relações.',
  },
]

/**
 * Página pública de apresentação em `/`: a ficha de exemplo em papel, a faixa em movimento, o carrossel
 * com as telas do site, as peças para mexer, as mesas e os caminhos de entrada e de convidado.
 */
export function LandingPage() {
  useLightOnly()
  usePageTitle()

  return (
    <div
      data-testid="landing"
      className="relative flex min-h-screen flex-col overflow-x-clip bg-[#120822] text-[#F3EADB]"
    >
      <SuburbanNightBackdrop variant="cover" />
      <div className="kob-landing-glows" aria-hidden="true" />

      {/* Barra do topo */}
      <header className="kob-nav-pill kob-landing-nav sticky top-3 z-30 mx-auto mt-3 flex h-16 w-[calc(100%-1.5rem)] max-w-[1320px] items-center justify-between gap-2 pl-3.5 pr-2 sm:w-[calc(100%-3rem)] sm:pl-6 sm:pr-3">
        <div className="shrink-0 py-0.5">
          <KidsOnSheetsLogo size="nav" />
        </div>

        <nav aria-label="Acesso" className="flex shrink-0 items-center gap-1 sm:gap-2.5">
          <Link
            to="/login"
            data-testid="landing-enter"
            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-full px-3 text-[13px] font-bold text-[#FFFDF7] hover:bg-[#351D57]/80 focus-visible:outline-2 focus-visible:outline-[#F2C230] sm:px-4 sm:text-[15px]"
          >
            <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Entrar</span>
          </Link>
          <Link
            to="/convidado"
            data-testid="landing-guest"
            className="inline-flex min-h-[44px] items-center justify-center whitespace-nowrap rounded-full border-2 border-line bg-[#F2C230] px-3 text-[13px] font-extrabold text-ink hover:bg-[#F7CF52] focus-visible:outline-2 focus-visible:outline-[#E5348B] sm:px-4 sm:text-[15px]"
          >
            Testar a ficha
          </Link>
        </nav>
      </header>

      <main className="relative w-full flex-1 pt-8 sm:pt-12">
        {/* Primeira tela: a abertura e a faixa ocupam a altura da janela, e o resto começa abaixo da dobra.
            7.75rem = barra do topo (4.75rem) + respiro de cima do conteúdo (3rem). */}
        <div className="flex flex-col lg:min-h-[calc(100svh-7.75rem)]">
          {/* Abertura: texto e botões de um lado, a ficha de exemplo do outro */}
          <section
            aria-label="Apresentação"
            className={`${CONTENT_CLASS} grid grid-cols-1 content-center items-center gap-10 lg:flex-1 lg:grid-cols-[minmax(0,0.86fr)_minmax(0,1.14fr)] lg:gap-12`}
          >
            <div className="kob-landing-hero-copy kob-rise-in text-center lg:text-left">
              <KidsOnSheetsLogo as="h1" size="hero" />
              <div className="kob-logo-subtitle-row mt-2.5 lg:mt-3">
                <span className="kob-logo-subtitle inline-block font-brush text-xl leading-none sm:text-2xl lg:text-[1.6rem]">
                  Kids on Bikes · 2ª Edição
                </span>
              </div>

              <p className="mt-6 font-display text-xl uppercase leading-snug tracking-wide text-[#FFFDF7] sm:text-2xl">
                Gerenciador de fichas de Kids on Bikes.
              </p>
              <p className="mx-auto mt-2 max-w-md text-base leading-relaxed text-[#E6D9F7] lg:mx-0">
                Dados, tokens, mochila, relações e caderno numa tela só.
              </p>

              <div className="mt-6 flex flex-wrap items-center justify-center gap-3 lg:justify-start">
                <Link to="/login" data-testid="landing-hero-enter" className={SECONDARY_CTA_CLASS}>
                  <ArrowRight className="h-5 w-5" aria-hidden="true" />
                  <span>Entrar</span>
                </Link>
                <Link to="/convidado" data-testid="landing-hero-guest" className={PRIMARY_CTA_CLASS}>
                  <Play className="h-5 w-5 fill-current" aria-hidden="true" />
                  <span>Testar a ficha</span>
                </Link>
              </div>
            </div>

            <div className="kob-rise-in mx-auto w-full min-w-0 max-w-[700px]" style={{ animationDelay: '100ms' }}>
              <GlassSheetShowcase />
            </div>
          </section>

          {/* Faixa em movimento, de ponta a ponta */}
          <div aria-hidden="true" className="kob-marquee-wrap mt-14 py-3 sm:mt-16 lg:pb-9">
            <div className="kob-marquee-band border-y-[3px] border-line bg-[#F2C230] py-2.5 shadow-[0_10px_30px_-8px_rgba(6,2,16,0.7)] sm:py-3">
              <div className="kob-marquee-track">
                <MarqueeGroup />
                <MarqueeGroup />
              </div>
            </div>
          </div>
        </div>

        <div className={CONTENT_CLASS}>
          {/* 01: carrossel com as telas do site */}
          <LandingCarousel />

          {/* 02: peças da ficha para mexer */}
          <LandingPieces />

          {/* 03: mesas */}
          <section aria-labelledby="landing-tables-heading" className="mt-20 sm:mt-28">
            <RevealBlock>
              <div className="max-w-2xl">
                <span className="font-brush text-2xl leading-none text-[#3FB5A8] sm:text-[1.7rem]">03 Mesas</span>
                <h2
                  id="landing-tables-heading"
                  className="mt-1.5 font-display text-4xl uppercase tracking-wide text-[#FFFDF7] sm:text-5xl"
                >
                  Um código junta a turma
                </h2>
              </div>
            </RevealBlock>

            <ol className="mt-7 grid grid-cols-1 items-start gap-4 md:grid-cols-3 md:gap-5">
              {TABLE_STEPS.map((step, index) => (
                <li key={step.title} className="min-w-0">
                  <RevealBlock delayMs={index * 80}>
                    <div
                      onPointerMove={handleSpotlightMove}
                      className="kob-glass-soft kob-spotlight rounded-2xl p-5 sm:p-6"
                    >
                      <span
                        aria-hidden="true"
                        className="flex h-12 w-12 items-center justify-center rounded-xl border-2 border-line bg-[#F2C230] font-display text-3xl leading-none text-ink shadow-[3px_3px_0_#11081F]"
                      >
                        {index + 1}
                      </span>
                      <h3 className="mt-4 font-display text-2xl uppercase leading-tight tracking-wide text-[#FFFDF7]">
                        {step.title}
                      </h3>
                      <p className="mt-2 text-[15px] leading-relaxed text-[#F3EADB]">{step.text}</p>
                      {index === 1 && (
                        <p className="mt-4 rounded-xl border-2 border-dashed border-[#F2C230]/55 bg-[#140A24]/70 px-3 py-2.5 text-center">
                          <span className="kob-invite-code whitespace-nowrap text-lg font-extrabold text-[#F2C230] sm:text-xl">
                            BMX8-6KDS
                          </span>
                        </p>
                      )}
                    </div>
                  </RevealBlock>
                </li>
              ))}
            </ol>
          </section>

          {/* Chamada final */}
          <section aria-labelledby="landing-final-heading" className="mt-20 sm:mt-28">
            <RevealBlock>
              <div
                onPointerMove={handleSpotlightMove}
                className="kob-glass kob-spotlight rounded-3xl px-5 py-9 text-center sm:px-8 sm:py-12"
              >
                <h2
                  id="landing-final-heading"
                  className="font-display text-4xl uppercase tracking-wide text-[#FFFDF7] sm:text-5xl"
                >
                  Sua vez de pedalar
                </h2>

                <div className="mx-auto mt-7 grid max-w-2xl grid-cols-1 items-start gap-5 sm:grid-cols-2">
                  <div className="flex flex-col items-center gap-2.5">
                    <Link to="/login" data-testid="landing-final-enter" className={`${SECONDARY_CTA_CLASS} w-full`}>
                      <ArrowRight className="h-5 w-5" aria-hidden="true" />
                      <span>Entrar</span>
                    </Link>
                    <p className="text-sm font-medium text-[#E6D9F7]">Criar conta pede um código de convite.</p>
                  </div>

                  <div className="flex flex-col items-center gap-2.5">
                    <Link to="/convidado" data-testid="landing-final-guest" className={`${PRIMARY_CTA_CLASS} w-full`}>
                      <Play className="h-5 w-5 fill-current" aria-hidden="true" />
                      <span>Testar a ficha</span>
                    </Link>
                    <p className="text-sm font-medium text-[#E6D9F7]">Sem conta. Nada fica guardado.</p>
                  </div>
                </div>
              </div>
            </RevealBlock>
          </section>
        </div>
      </main>

      <LandingFooter />
    </div>
  )
}
