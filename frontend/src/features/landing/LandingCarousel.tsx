import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import fichaShot from './shots/ficha.jpg'
import mochilaShot from './shots/mochila.jpg'
import relacoesShot from './shots/relacoes.jpg'
import mesaShot from './shots/mesa.jpg'
import mestreFichaShot from './shots/mestre-ficha.jpg'
import celularFichaShot from './shots/celular-ficha.jpg'
import celularDetalhesShot from './shots/celular-detalhes.jpg'
import { RevealBlock } from './RevealBlock'
import { handleSpotlightMove, prefersReducedMotion } from './spotlight'

interface DesktopSlide {
  kind: 'desktop'
  title: string
  caption: string
  src: string
  alt: string
  glowClass: string
}

interface MobileDualSlide {
  kind: 'mobile'
  title: string
  caption: string
  leftSrc: string
  leftAlt: string
  rightSrc: string
  rightAlt: string
  glowClass: string
}

type CarouselSlide = DesktopSlide | MobileDualSlide

const SLIDES: readonly CarouselSlide[] = [
  {
    kind: 'desktop',
    title: 'A ficha inteira numa tela',
    caption: 'Retrato, atributos com dados, tokens, pontos fortes e desvantagens de um lado; o resto nas abas.',
    src: fichaShot,
    alt: 'Ficha do Noah Miller com retrato, atributos, tokens, pontos fortes e aba Detalhes aberta',
    glowClass: 'from-[#E5348B]/28 via-[#8A52CC]/18 to-[#F2C230]/20',
  },
  {
    kind: 'desktop',
    title: 'Mochila',
    caption: 'Bolso Rápido com itens dos anos 80, quantidade, favoritos, busca e carteira.',
    src: mochilaShot,
    alt: 'Ficha do Noah Miller com a aba Mochila aberta mostrando o Bolso Rápido e a carteira',
    glowClass: 'from-[#F2C230]/25 via-[#E5348B]/18 to-[#3FB5A8]/22',
  },
  {
    kind: 'desktop',
    title: 'Relações',
    caption: 'Corações ou caveiras para cada pessoa, com parentesco, laço e pergunta.',
    src: relacoesShot,
    alt: 'Ficha do Noah Miller com a aba Relações aberta listando cartões com corações e caveiras',
    glowClass: 'from-[#E5348B]/30 via-[#6B3FA0]/20 to-[#F2C230]/18',
  },
  {
    kind: 'desktop',
    title: 'Mesas',
    caption: 'O mestre cria a mesa, passa o código e vê um cartão rápido de cada personagem.',
    src: mesaShot,
    alt: 'Página da mesa 1986: Echos vista pelo mestre com o código e os cartões dos personagens',
    glowClass: 'from-[#3FB5A8]/28 via-[#6B3FA0]/20 to-[#F2C230]/18',
  },
  {
    kind: 'desktop',
    title: 'Leitura do mestre',
    caption: 'O mestre abre a ficha de cada jogador e edita quando precisa.',
    src: mestreFichaShot,
    alt: 'Tela de leitura do mestre exibindo a ficha completa do Noah Miller',
    glowClass: 'from-[#8A52CC]/28 via-[#3FB5A8]/18 to-[#E5348B]/20',
  },
  {
    kind: 'mobile',
    title: 'No celular',
    caption: 'A mesma ficha, com as seções na barra de baixo.',
    leftSrc: celularFichaShot,
    leftAlt: 'Ficha do Noah Miller aberta na tela de um celular',
    rightSrc: celularDetalhesShot,
    rightAlt: 'Seção Detalhes da ficha do Noah Miller aberta na tela de um celular',
    glowClass: 'from-[#3FB5A8]/26 via-[#E5348B]/20 to-[#F2C230]/22',
  },
] as const

const AUTOPLAY_MS = 6000
const SWIPE_THRESHOLD_PX = 40

/**
 * Vitrine "Por dentro" com os seis slides de telas reais do site,
 * passagem automática de 6 s com pausa inteligente, teclado e arraste.
 */
export function LandingCarousel() {
  const regionRef = useRef<HTMLDivElement | null>(null)
  const dragStartXRef = useRef<number | null>(null)
  const dragStartYRef = useRef<number | null>(null)

  const [activeIndex, setActiveIndex] = useState(0)
  const [userStopped, setUserStopped] = useState<boolean>(() => prefersReducedMotion())
  const [hovered, setHovered] = useState(false)
  const [focusedInside, setFocusedInside] = useState(false)
  const [inView, setInView] = useState(false)

  // Pausa a passagem automática quando o carrossel sai da área visível
  useEffect(() => {
    const el = regionRef.current
    if (!el || typeof IntersectionObserver === 'undefined') {
      setInView(true)
      return
    }
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0]
        if (entry) setInView(entry.isIntersecting)
      },
      { threshold: 0.25 },
    )
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  const isPaused = hovered || focusedInside || !inView
  const canAutoPlay = !userStopped && !prefersReducedMotion()

  // Avança automaticamente a cada 6 s enquanto não estiver pausado nem parado por interação manual
  useEffect(() => {
    if (!canAutoPlay || isPaused) return
    const timer = window.setTimeout(() => {
      setActiveIndex((prev) => (prev + 1) % SLIDES.length)
    }, AUTOPLAY_MS)
    return () => window.clearTimeout(timer)
  }, [activeIndex, canAutoPlay, isPaused])

  const selectManual = (nextIndex: number) => {
    const total = SLIDES.length
    const normalized = ((nextIndex % total) + total) % total
    setUserStopped(true)
    setActiveIndex(normalized)
  }

  const handleKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowLeft') {
      e.preventDefault()
      selectManual(activeIndex - 1)
    } else if (e.key === 'ArrowRight') {
      e.preventDefault()
      selectManual(activeIndex + 1)
    }
  }

  const handleStagePointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    dragStartXRef.current = e.clientX
    dragStartYRef.current = e.clientY
  }

  const handleStagePointerUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    const startX = dragStartXRef.current
    const startY = dragStartYRef.current
    dragStartXRef.current = null
    dragStartYRef.current = null
    if (startX === null || startY === null) return
    const dx = e.clientX - startX
    const dy = e.clientY - startY
    if (Math.abs(dx) >= SWIPE_THRESHOLD_PX && Math.abs(dx) > Math.abs(dy)) {
      if (dx < 0) {
        selectManual(activeIndex + 1)
      } else {
        selectManual(activeIndex - 1)
      }
    }
  }

  const handleStagePointerCancel = () => {
    dragStartXRef.current = null
    dragStartYRef.current = null
  }

  const currentSlide = SLIDES[activeIndex]
  const counterText = `${String(activeIndex + 1).padStart(2, '0')} / ${String(SLIDES.length).padStart(2, '0')}`

  return (
    <section aria-labelledby="landing-inside-heading" className="mt-20 sm:mt-28">
      <RevealBlock>
        <div className="max-w-3xl">
          <span className="font-brush text-2xl sm:text-[1.7rem] text-[#F2C230] leading-none">
            01 Por dentro
          </span>
          <h2
            id="landing-inside-heading"
            className="mt-1.5 font-display text-4xl sm:text-5xl uppercase tracking-wide text-[#FFFDF7]"
          >
            O que abre depois que você entra
          </h2>
        </div>
      </RevealBlock>

      <RevealBlock className="mt-6" delayMs={70}>
        <div
          ref={regionRef}
          data-testid="landing-carousel"
          role="region"
          aria-roledescription="carrossel"
          aria-label="Telas do site"
          onKeyDown={handleKeyDown}
          onPointerEnter={() => setHovered(true)}
          onPointerLeave={() => setHovered(false)}
          onFocusCapture={() => setFocusedInside(true)}
          onBlurCapture={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
              setFocusedInside(false)
            }
          }}
          className="min-w-0"
        >
          {/* Palco + legenda lateral no desktop largo */}
          <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_340px] gap-5 xl:gap-7 items-center">
            <div className="relative min-w-0">
              {/* Brilho suave de cor atrás da moldura */}
              <div
                aria-hidden="true"
                className={`pointer-events-none absolute -inset-3 rounded-3xl bg-gradient-to-tr ${currentSlide.glowClass} blur-2xl opacity-80 transition-all duration-500`}
              />

              <div
                onPointerMove={handleSpotlightMove}
                onPointerDown={handleStagePointerDown}
                onPointerUp={handleStagePointerUp}
                onPointerCancel={handleStagePointerCancel}
                className="kob-glass kob-spotlight kob-carousel-stage relative rounded-2xl p-2.5 sm:p-4 touch-pan-y"
              >
                {/* Barrinha superior do palco */}
                <div className="flex items-center justify-between gap-3 px-1.5 pb-2.5">
                  <span className="font-brush text-xl sm:text-2xl text-[#FF6BB5] leading-none truncate">
                    {currentSlide.title}
                  </span>
                  <span className="shrink-0 font-display text-sm sm:text-base tracking-widest text-[#F2C230] tabular-nums whitespace-nowrap">
                    {counterText}
                  </span>
                </div>

                {/* Janela dos slides empilhados: 16:10, mais alta no celular para o print não ficar miúdo */}
                <div className="relative w-full aspect-[4/3] sm:aspect-[16/10] rounded-xl overflow-hidden border-2 border-[#17111F] bg-[#120822] shadow-[0_18px_42px_rgba(6,2,16,0.8)]">
                  {SLIDES.map((slide, idx) => {
                    const isActive = idx === activeIndex
                    return (
                      <div
                        key={slide.title}
                        role="group"
                        aria-roledescription="slide"
                        aria-label={`${idx + 1} de ${SLIDES.length}: ${slide.title}`}
                        aria-hidden={!isActive}
                        inert={!isActive ? true : undefined}
                        data-active={isActive ? 'true' : 'false'}
                        className="kob-carousel-slide absolute inset-0 w-full h-full"
                      >
                        {slide.kind === 'desktop' ? (
                          <img
                            src={slide.src}
                            width={1440}
                            height={900}
                            loading={idx === 0 ? 'eager' : 'lazy'}
                            decoding="async"
                            alt={slide.alt}
                            draggable={false}
                            className="w-full h-full object-cover object-left-top select-none"
                          />
                        ) : (
                          <div className="relative w-full h-full overflow-hidden bg-gradient-to-br from-[#1B0E31] via-[#2A144B] to-[#140A26]">
                            {/* Dois telefones grandes que passam da janela: o primeiro mostra o alto da ficha, o segundo a barra de baixo */}
                            <div className="absolute top-[7%] left-[6%] sm:left-[13%] w-[41%] sm:w-[33%] aspect-[390/844] rounded-[22px] sm:rounded-[34px] border-[5px] sm:border-[8px] border-[#17111F] bg-[#120822] shadow-[6px_8px_0_#0B0416] overflow-hidden -rotate-2">
                              <img
                                src={slide.leftSrc}
                                width={780}
                                height={1688}
                                loading="lazy"
                                decoding="async"
                                alt={slide.leftAlt}
                                draggable={false}
                                className="w-full h-full object-cover object-top select-none"
                              />
                            </div>

                            <div className="absolute bottom-[7%] right-[6%] sm:right-[13%] w-[41%] sm:w-[33%] aspect-[390/844] rounded-[22px] sm:rounded-[34px] border-[5px] sm:border-[8px] border-[#17111F] bg-[#120822] shadow-[6px_8px_0_#0B0416] overflow-hidden rotate-2">
                              <img
                                src={slide.rightSrc}
                                width={780}
                                height={1688}
                                loading="lazy"
                                decoding="async"
                                alt={slide.rightAlt}
                                draggable={false}
                                className="w-full h-full object-cover object-top select-none"
                              />
                            </div>
                          </div>
                        )}
                      </div>
                    )
                  })}
                </div>

                {/* Linha fina de progresso da passagem automática */}
                <div
                  aria-hidden="true"
                  className="mt-2.5 h-1 w-full rounded-full bg-white/12 overflow-hidden"
                >
                  {/* Em pausa a linha some; ao retomar, recomeça junto com o tempo do slide */}
                  {canAutoPlay && !isPaused && (
                    <div
                      key={activeIndex}
                      data-running="true"
                      className="kob-carousel-progress h-full w-full bg-[#F2C230]"
                    />
                  )}
                </div>
              </div>
            </div>

            {/* Painel de legenda e controles anterior / próximo */}
            <div
              onPointerMove={handleSpotlightMove}
              className="kob-glass-soft kob-spotlight rounded-2xl p-5 sm:p-6 min-w-0"
            >
              <div className="rounded-xl bg-[#140A24]/60 border border-white/10 p-4">
                <p
                  aria-live="polite"
                  className="font-display text-2xl sm:text-3xl uppercase tracking-wide text-[#FFFDF7] leading-tight"
                >
                  {currentSlide.title}
                </p>
                <p className="mt-2.5 text-sm sm:text-base text-[#F3EADB] leading-relaxed">
                  {currentSlide.caption}
                </p>
              </div>

              <div className="mt-4 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    data-testid="landing-carousel-prev"
                    aria-label="Tela anterior"
                    onClick={() => selectManual(activeIndex - 1)}
                    className="w-11 h-11 min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl border-2 border-[#17111F] bg-[#FFFDF7] hover:bg-[#F2C230] text-[#17111F] shadow-[2px_2px_0_#11081F] cursor-pointer focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-[#E5348B]"
                  >
                    <ChevronLeft className="w-5 h-5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    data-testid="landing-carousel-next"
                    aria-label="Próxima tela"
                    onClick={() => selectManual(activeIndex + 1)}
                    className="w-11 h-11 min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl border-2 border-[#17111F] bg-[#F2C230] hover:bg-[#F7CF52] text-[#17111F] shadow-[2px_2px_0_#11081F] cursor-pointer focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-[#E5348B]"
                  >
                    <ChevronRight className="w-5 h-5" aria-hidden="true" />
                  </button>
                </div>

                <span className="text-xs font-bold text-[#DECFF2] whitespace-nowrap">
                  Use as setas ou arraste
                </span>
              </div>
            </div>
          </div>
        </div>
      </RevealBlock>
    </section>
  )
}
