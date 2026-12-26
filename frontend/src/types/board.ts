export type BoardKind = 'note' | 'photo' | 'text' | 'clipping'

export type BoardNoteColor = 'yellow' | 'pink' | 'blue' | 'green' | 'orange'

/** Letra da peça; vazio = a do tipo dela. */
export type BoardFont = '' | 'brush' | 'hand' | 'sans' | 'serif' | 'mono' | 'display'

/** Moldura da foto: vazio = Polaroid; `plain` = branca simples, sem legenda à mostra. */
export type BoardFrame = '' | 'plain'

/** Parte da foto que aparece, em fração da imagem (0 a 1). O arquivo não muda. */
export interface BoardCrop {
  x: number
  y: number
  w: number
  h: number
}

/** Vale para o texto todo da peça. */
export interface BoardLettering {
  font: BoardFont
  bold: boolean
  italic: boolean
  underline: boolean
}

export interface BoardItem extends BoardLettering {
  id: number
  kind: BoardKind
  /** Canto superior esquerdo, em px do quadro. */
  x: number
  y: number
  w: number
  rotation: number
  z: number
  /** Cor da nota; vazio nos outros tipos. */
  color: BoardNoteColor | ''
  title: string
  body: string
  /** Nome de quem assina a peça; vazio = sem autor à mostra. Vem sempre do servidor. */
  author: string
  image_url: string | null
  /** Só na foto, como `crop`. */
  frame: BoardFrame
  /** `null` = sem recorte escolhido: a janela corta sozinha o que passa da proporção dela. */
  crop: BoardCrop | null
  rev: number
  created_at: string
  updated_at: string
}

export interface BoardLink {
  id: number
  a_id: number
  b_id: number
  label: string
  rev: number
}

/** Leitura do quadro: sem mudança desde a revisão pedida, só `rev` e `changed` vêm. */
export type BoardSnapshot =
  | { rev: number; changed: false }
  | {
      rev: number
      changed: true
      items: BoardItem[]
      links: BoardLink[]
      /** Todos os ids vivos: o que não está aqui foi apagado. */
      item_ids: number[]
      link_ids: number[]
      can_edit: boolean
    }

export interface BoardItemCreate extends Partial<BoardLettering> {
  kind: Exclude<BoardKind, 'photo'>
  x: number
  y: number
  w: number
  rotation: number
  color?: BoardNoteColor
  title?: string
  body?: string
  /** Mostra o nome de quem criou. */
  signed?: boolean
}

export interface BoardPhotoCreate {
  x: number
  y: number
  w: number
  rotation: number
  frame?: BoardFrame
  crop?: BoardCrop | null
}

export interface BoardItemPatch extends Partial<BoardLettering> {
  x?: number
  y?: number
  w?: number
  rotation?: number
  color?: BoardNoteColor
  title?: string
  body?: string
  /** Mostra ou esconde o nome de quem criou. */
  signed?: boolean
  frame?: BoardFrame
  /** `null` tira o recorte. */
  crop?: BoardCrop | null
  /** Traz a peça para a frente das outras. */
  front?: boolean
}
