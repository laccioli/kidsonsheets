import type { AgeGroupId, AttributeId, DieType } from '../../types/sheet'

/** Texto da guia "Regras rápidas" do escudo do mestre. Só conteúdo: a tela fica em GmQuickRules. */

export interface ActionKindRule {
  id: 'planned' | 'snap'
  title: string
  /** Uma frase: quando o mestre usa este tipo de teste. */
  when: string
  points: Array<{ label: string; text: string }>
}

export const ACTION_KINDS: ActionKindRule[] = [
  {
    id: 'planned',
    title: 'Ação planejada',
    when: 'Há tempo para pensar e as condições ajudam.',
    points: [
      { label: 'Tempo', text: 'A mesa pode conversar e combinar o plano antes do teste.' },
      { label: 'Dado', text: 'Rola o dado do atributo ou fica com metade do valor máximo dele, sem rolar.' },
      { label: 'Ajuda', text: 'Quem está na cena pode gastar Fichas de Adversidade para somar ao resultado.' },
    ],
  },
  {
    id: 'snap',
    title: 'Decisão rápida',
    when: 'É no susto, sob pressão, sem tempo para planejar.',
    points: [
      { label: 'Tempo', text: 'O jogador decide na hora, sem combinar com a mesa.' },
      { label: 'Dado', text: 'Tem que rolar. Não dá para ficar com a metade.' },
      { label: 'Ajuda', text: 'Os amigos na cena ainda podem gastar Fichas de Adversidade.' },
    ],
  },
]

export const ACTION_KIND_NOTES: string[] = [
  'Quem decide o tipo do teste é o mestre. Os jogadores podem argumentar como arranjariam um momento de calma.',
  'Diante de um Medo, todo teste vira decisão rápida e o personagem não gasta as próprias fichas para se ajudar.',
]

/** Metade do valor máximo de cada dado, para a ação planejada. */
export const HALF_DIE: Array<{ die: DieType; half: number }> = [
  { die: 'd4', half: 2 },
  { die: 'd6', half: 3 },
  { die: 'd8', half: 4 },
  { die: 'd10', half: 5 },
  { die: 'd12', half: 6 },
  { die: 'd20', half: 10 },
]

export interface DifficultyBand {
  range: string
  label: string
  meaning: string
  /** Cor da faixa na escala, da mais fácil à mais difícil. */
  color: string
}

export const DIFFICULTY_BANDS: DifficultyBand[] = [
  { range: '1–2', label: 'Trivial', meaning: 'Quase garantido. Até quem não leva jeito consegue.', color: '#3FB5A8' },
  { range: '3–6', label: 'Fácil', meaning: 'Quem tem alguma prática passa quase sempre.', color: '#7BC86C' },
  { range: '7–9', label: 'Médio', meaning: 'Certo para quem é bom nisso, duvidoso para os outros.', color: '#F2C230' },
  { range: '10–12', label: 'Difícil', meaning: 'Impressiona, mas não surpreende vindo de alguém habilidoso.', color: '#F29A30' },
  { range: '13–16', label: 'Muito difícil', meaning: 'Um feito extraordinário.', color: '#EF5B5B' },
  { range: '17–19', label: 'Quase impossível', meaning: 'Incrível. O esperado é falhar.', color: '#E5348B' },
  { range: '20+', label: 'Impossível', meaning: 'Fora do alcance de praticamente qualquer um.', color: '#8A52CC' },
]

export const DIFFICULTY_NOTE = 'O mestre define a dificuldade e diz o número antes da rolagem.'

export interface DegreeBand {
  /** Diferença entre o resultado e a dificuldade. */
  range: string
  /** Forma curta, para a escala. */
  short: string
  outcome: 'success' | 'failure'
  label: string
  meaning: string
  color: string
}

/** Graus de sucesso e de falha, do melhor ao pior desfecho. */
export const DEGREE_BANDS: DegreeBand[] = [
  { range: '+10 ou mais', short: '+10', outcome: 'success', label: 'Com folga', meaning: 'Sai melhor que o esperado e ainda rende uma vantagem extra.', color: '#3FB5A8' },
  { range: '+5 a +9', short: '+5', outcome: 'success', label: 'Tranquilo', meaning: 'Consegue sem esforço aparente.', color: '#7BC86C' },
  { range: '+1 a +4', short: '+1', outcome: 'success', label: 'Apertado', meaning: 'Consegue, mas não sai perfeito.', color: '#C9DB5E' },
  { range: '0', short: '0', outcome: 'success', label: 'Por um fio', meaning: 'Consegue no limite, quase falhando.', color: '#F2C230' },
  { range: '−1 a −4', short: '−1', outcome: 'failure', label: 'Por pouco', meaning: 'Quase deu. A consequência é leve.', color: '#F29A30' },
  { range: '−5 a −9', short: '−5', outcome: 'failure', label: 'Ruim', meaning: 'Falha de verdade, mas sem desastre.', color: '#EF5B5B' },
  { range: '−10 a −14', short: '−10', outcome: 'failure', label: 'Grave', meaning: 'Falha feia, com consequência que dura.', color: '#E5348B' },
  { range: '−15 ou menos', short: '−15', outcome: 'failure', label: 'Catastrófica', meaning: 'O pior desfecho possível.', color: '#8A52CC' },
]

export const DEGREE_NOTE =
  'Compare o resultado da rolagem com a dificuldade: a diferença diz o quanto deu certo ou errado.'

export interface RuleTopic {
  id: 'lucky-break' | 'tokens' | 'bonded'
  title: string
  /** A regra em uma frase, para ler de relance. */
  summary: string
  points: string[]
}

export const LUCK_AND_HELP: RuleTopic[] = [
  {
    id: 'lucky-break',
    title: 'Golpe de sorte',
    summary: 'Tirou o valor máximo do dado: rola de novo e soma.',
    points: [
      'Se sair o máximo outra vez, repete, sem limite.',
      'Só vale o máximo natural do dado. Ficha de Adversidade somada depois não faz o dado explodir.',
    ],
  },
  {
    id: 'tokens',
    title: 'Fichas de Adversidade',
    summary: 'Falhou num teste: ganha 1 ficha. Cada ficha gasta soma +1.',
    points: [
      'A ficha é gasta depois da rolagem.',
      'Quem está na cena pode gastar fichas para ajudar um amigo: +1 por ficha (+2 se quem ajuda é Leal).',
    ],
  },
  {
    id: 'bonded',
    title: 'Ações conjuntas',
    summary: 'Uma ação que dois personagens com uma relação fazem juntos.',
    points: [
      'Seis delas valem para um atributo: no teste feito juntos, usa o resultado de qualquer um dos dois e soma +3.',
      'As outras têm efeito próprio, como se comunicar em segredo, proteger o outro ou acalmar um Medo.',
    ],
  },
]

export interface BondedAction {
  id: string
  name: string
  text: string
  /** Atributo do teste feito juntos, nas ações que somam +3. */
  attribute?: AttributeId
}

/** Lista de ações conjuntas, em ordem alfabética. */
export const BONDED_ACTIONS: BondedAction[] = [
  {
    id: 'friends-and-rivals',
    name: 'Amigos e Rivais',
    text: 'Quando um de vocês tiver sucesso em um teste e se gabar, o outro receberá +3 no próximo teste dele. Se ele também tiver sucesso e se gabar, o primeiro personagem receberá +3 no próximo teste, então os bônus acabam.',
  },
  {
    id: 'sweet-talkers',
    name: 'Bajuladores',
    text: 'Ao fazer um teste de Charme juntos, use o resultado de qualquer um dos dois, então acrescente +3.',
    attribute: 'charm',
  },
  {
    id: 'stand-up-comedians',
    name: 'Comediantes de Stand-up',
    text: 'Os dois personagens podem, na medida do possível, manter a atenção de uma multidão sendo incrivelmente engraçados juntos.',
  },
  {
    id: 'dynamic-duo',
    name: 'Dupla Dinâmica',
    text: 'Ao fazer um teste de Lutar juntos, use o resultado de qualquer um dos dois, então acrescente +3.',
    attribute: 'fight',
  },
  {
    id: 'die-hards',
    name: 'Duros de Matar',
    text: 'Ao fazer um teste de Coragem juntos, use o resultado de qualquer um dos dois, então acrescente +3.',
    attribute: 'grit',
  },
  {
    id: 'relay-team',
    name: 'Equipe de Revezamento',
    text: 'Ao fazer um teste de Fugir juntos, use o resultado de qualquer um dos dois, então acrescente +3.',
    attribute: 'flight',
  },
  {
    id: 'secret-language',
    name: 'Linguagem Secreta',
    text: 'Desde que você e esse personagem possam se comunicar por escrito ou verbalmente, vocês poderão passar informações um para o outro sem que ninguém mais compreenda o significado.',
  },
  {
    id: 'known-location',
    name: 'Localização Conhecida',
    text: 'Qualquer um dos personagens pode pressentir a localização do outro, não importa o quão improvável seja o local ou quanta informação possuem.',
  },
  {
    id: 'brilliant-minds',
    name: 'Mentes Brilhantes',
    text: 'Ao fazer um teste de Cérebro juntos, use o resultado de qualquer um dos dois, então acrescente +3.',
    attribute: 'brains',
  },
  {
    id: 'helpful-mentorship',
    name: 'Mentoria Atenciosa',
    text: 'Quando o aprendiz da relação falhar em um teste, o mentor pode oferecer conselhos. Se o fizer, ambos os personagens ganham 2 FA.',
  },
  {
    id: 'no-look-pass',
    name: 'Passar Sem Olhar',
    text: 'Um personagem pode jogar um objeto para o outro, que poderá pegá-lo sem precisar olhar ou fazer um teste, desde que o objeto seja leve o bastante para ambos levantarem.',
  },
  {
    id: 'heavy-lifters',
    name: 'Pesos-Pesados',
    text: 'Ao fazer um teste de Músculo juntos, use o resultado de qualquer um dos dois, então acrescente +3.',
    attribute: 'brawn',
  },
  {
    id: 'calming-presence',
    name: 'Presença Tranquilizadora',
    text: 'Quando um de vocês é exposto a um Medo, o outro pode acalmá-lo, permitindo que ignore os impactos do Medo.',
  },
  {
    id: 'sworn-protector',
    name: 'Protetor Juramentado',
    text: 'Qualquer um dos personagens pode sofrer os efeitos da falha do teste do outro para protegê-lo.',
  },
  {
    id: 'telepaths',
    name: 'Telepatas',
    text: 'Ao fazer contato visual, ambos os personagens podem, dentro do razoável, comunicar seus pensamentos um ao outro.',
  },
]

export interface AgeGroupRule {
  id: AgeGroupId
  bonuses: AttributeId[]
  strength: string
  strengthText: string
}

/** Mesmos bônus e pontos fortes gratuitos que a ficha aplica a cada faixa etária. */
export const AGE_GROUP_RULES: AgeGroupRule[] = [
  {
    id: 'child',
    bonuses: ['charm', 'flight'],
    strength: 'Cura Rápida',
    strengthText: 'Se recupera mais rápido e não fica com sequela da maioria dos ferimentos.',
  },
  {
    id: 'teen',
    bonuses: ['brawn', 'fight'],
    strength: 'Rebelde',
    strengthText: '+3 para persuadir crianças ou resistir à persuasão delas, e +3 para resistir à persuasão de adultos.',
  },
  {
    id: 'adult',
    bonuses: ['brains', 'grit'],
    strength: 'Habilidoso em...',
    strengthText: 'Escolhe uma habilidade e passa até em testes moderadamente difíceis que dependam dela.',
  },
]
