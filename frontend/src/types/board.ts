export type BoardKind = 'note' | 'photo' | 'text' | 'clipping'

export type BoardNoteColor = 'yellow' | 'pink' | 'blue' | 'green' | 'orange'

/** Letra da peça; vazio = a do tipo dela. */
export type BoardFont = '' | 'brush' | 'hand' | 'sans' | 'serif' | 'mono' | 'display'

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
  /** Traz a peça para a frente das outras. */
  front?: boolean
}
