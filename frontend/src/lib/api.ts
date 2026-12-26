import type {
  AdminPasswordReset,
  AdminUserOut,
  BugReportOut,
  AuthCredentials,
  PasswordChangeBody,
  RegistrationAdmin,
  RegistrationInfo,
  SheetOut,
  SheetSummary,
  UserOut,
} from '../types/api'
import type {
  CampaignOut,
  CampaignPatch,
  CampaignRoll,
  AtmosphereClock,
  CampaignAtmosphere,
  CampaignHook,
  PlannedScene,
  PlannedSceneNpc,
  SceneState,
  HookStatus,
  SceneCard,
  Threat,
  CampaignNpc,
  NpcAttributes,
  NpcRelation,
  CampaignRollCreate,
  CampaignSummary,
} from '../types/campaign'
import type {
  BoardItem,
  BoardItemCreate,
  BoardItemPatch,
  BoardLink,
  BoardPhotoCreate,
  BoardSnapshot,
} from '../types/board'
import type { Presets } from '../types/presets'
import type { AgeGroupId, SheetData } from '../types/sheet'
import type { ScreenId } from './screens'

export class ApiError extends Error {
  status: number
  code: string
  currentVersion?: number
  /** Objeto `detail` inteiro da resposta (ex.: `campaign_id` em `already_member`). */
  detail?: Record<string, unknown>

  constructor(
    status: number,
    code: string,
    message: string,
    currentVersion?: number,
    detail?: Record<string, unknown>,
  ) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
    this.currentVersion = currentVersion
    this.detail = detail
  }
}

/** Versão da API que esta tela espera: o health tem de ser igual a ela ou começar por ela e um ponto (`1.15.0`; `1.1.x` não conta). */
/** Campos que o PATCH de um NPC aceita; `attributes` pode vir parcial. */
export interface NpcPatchBody {
  name?: string
  category?: string
  note?: string
  trope?: string
  age?: string
  age_group?: AgeGroupId | null
  attributes?: Partial<NpcAttributes>
  relations?: NpcRelation[]
}

/** Pista de cena planejada, como vai para o servidor. */
export interface PlannedSceneClueBody {
  title: string
  text: string
  image_id: number | null
}

export const EXPECTED_API = '1.30'

const FIELD_LABELS: Record<string, string> = {
  color_effect: 'efeito da cor da bicicleta',
  upgrade_effect: 'efeito da melhoria da bicicleta',
  description: 'descrição',
  notebook: 'caderno',
  pages: 'páginas do caderno',
  intimacy: 'intimidade',
  injuries: 'desvantagens',
}

type ValidationItem = { msg?: string; loc?: (string | number)[]; type?: string }

/** 422 ao salvar a ficha: mensagem em português, sem texto cru do servidor (o detalhe vai ao console). */
function friendlySheetValidation(items: ValidationItem[]): string {
  console.warn('[kob-sheets] 422 ao salvar a ficha:', items)
  const first = items[0]
  const path = (first?.loc ?? []).filter((p) => p !== 'body')
  const field = path.filter((p) => typeof p === 'string' && p !== 'data').join('.')
  const label = (path.length > 0 ? FIELD_LABELS[String(path[path.length - 1])] : undefined) ?? field
  if ((first?.msg ?? '').toLowerCase().includes('intimidade')) {
    return 'A ficha não pôde ser salva: as opções de intimidade não combinam com a faixa de idade. Ajuste em Editar limites.'
  }
  if (first?.type === 'extra_forbidden') {
    return `A ficha não pôde ser salva: o servidor não reconhece o campo "${label || 'desconhecido'}". Ele provavelmente está numa versão antiga; feche a janela do servidor e abra de novo.`
  }
  if (label) {
    return `A ficha não pôde ser salva: o servidor recusou o campo "${label}". Confira o valor e tente de novo.`
  }
  return 'A ficha não pôde ser salva: o servidor recusou algum dado. Confira os campos e tente de novo.'
}

async function parseErrorResponse(res: Response, path = ''): Promise<ApiError> {
  let code = 'unknown_error'
  let message = 'Ocorreu um erro inesperado. Tente novamente.'
  let currentVersion: number | undefined
  let detailObj: Record<string, unknown> | undefined

  try {
    const body = (await res.json()) as {
      detail?:
        | string
        | { code?: string; message?: string; current_version?: number }
        | ValidationItem[]
    }

    if (body && typeof body.detail === 'object' && !Array.isArray(body.detail) && body.detail !== null) {
      detailObj = body.detail as Record<string, unknown>
      if (body.detail.code) code = body.detail.code
      if (body.detail.message) message = body.detail.message
      if (typeof body.detail.current_version === 'number') {
        currentVersion = body.detail.current_version
      }
    } else if (Array.isArray(body?.detail) && body.detail.length > 0) {
      code = 'validation_error'
      message = path.startsWith('/api/sheets')
        ? friendlySheetValidation(body.detail)
        : body.detail.map((item) => item.msg || 'Dado inválido').join('; ')
    } else if (typeof body?.detail === 'string') {
      message = body.detail
    }
  } catch {
    if (res.status === 401) {
      code = 'not_authenticated'
      message = 'Sessão expirada ou não autenticada.'
    } else if (res.status === 413) {
      code = 'portrait_too_large'
      message = 'A imagem é muito grande.'
    }
  }

  return new ApiError(res.status, code, message, currentVersion, detailObj)
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers)
  if (init?.body && !(init.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }

  const res = await fetch(path, {
    ...init,
    headers,
    credentials: 'same-origin',
  })

  if (!res.ok) {
    throw await parseErrorResponse(res, path)
  }

  if (res.status === 204) {
    return undefined as T
  }

  return (await res.json()) as T
}

export interface HealthOut {
  status: string
  version: string
}

export const api = {
  health: () => request<HealthOut>('/api/health'),

  auth: {
    me: () => request<UserOut>('/api/auth/me'),
    registration: () => request<RegistrationInfo>('/api/auth/registration'),
    login: (credentials: AuthCredentials) =>
      request<UserOut>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify(credentials),
      }),
    register: (credentials: AuthCredentials) =>
      request<UserOut>('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify(credentials),
      }),
    changePassword: (body: PasswordChangeBody) =>
      request<UserOut>('/api/auth/password', {
        method: 'POST',
        body: JSON.stringify(body),
      }),
    logout: () =>
      request<void>('/api/auth/logout', {
        method: 'POST',
      }),
  },

  bugs: {
    send: (message: string, page: string, screen: ScreenId) =>
      request<{ id: number }>('/api/bug-reports', {
        method: 'POST',
        body: JSON.stringify({ message, page, screen }),
      }),
  },

  admin: {
    listBugReports: () => request<BugReportOut[]>('/api/admin/bug-reports'),
    setBugResolved: (id: number, resolved: boolean) =>
      request<BugReportOut>(`/api/admin/bug-reports/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ resolved }),
      }),
    deleteBugReport: (id: number) =>
      request<void>(`/api/admin/bug-reports/${id}`, { method: 'DELETE' }),
    listUsers: () => request<AdminUserOut[]>('/api/admin/users'),
    getRegistration: () => request<RegistrationAdmin>('/api/admin/registration'),
    setRegistrationMode: (mode: 'invite' | 'open') =>
      request<RegistrationAdmin>('/api/admin/registration', {
        method: 'PATCH',
        body: JSON.stringify({ mode }),
      }),
    rotateInviteCode: () =>
      request<RegistrationAdmin>('/api/admin/registration/rotate-code', { method: 'POST' }),
    deleteUser: (userId: number) =>
      request<void>(`/api/admin/users/${userId}`, { method: 'DELETE' }),
    resetPassword: (userId: number) =>
      request<AdminPasswordReset>(`/api/admin/users/${userId}/reset-password`, { method: 'POST' }),
  },

  sheets: {
    list: () => request<SheetSummary[]>('/api/sheets'),
    create: (data?: SheetData) =>
      request<SheetOut>('/api/sheets', {
        method: 'POST',
        body: JSON.stringify(data ? { data } : {}),
      }),
    get: (id: string) => request<SheetOut>(`/api/sheets/${encodeURIComponent(id)}`),
    update: (id: string, version: number, data: SheetData) =>
      request<SheetOut>(`/api/sheets/${encodeURIComponent(id)}`, {
        method: 'PUT',
        body: JSON.stringify({ version, data }),
      }),
    remove: (id: string) =>
      request<void>(`/api/sheets/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      }),
    uploadPortrait: (id: string, file: Blob, filename = 'portrait.webp') => {
      const form = new FormData()
      form.append('file', file, filename)
      return request<{ portrait_url: string }>(`/api/sheets/${encodeURIComponent(id)}/portrait`, {
        method: 'POST',
        body: form,
      })
    },
    deletePortrait: (id: string) =>
      request<void>(`/api/sheets/${encodeURIComponent(id)}/portrait`, {
        method: 'DELETE',
      }),
  },

  campaigns: {
    list: () => request<CampaignSummary[]>('/api/campaigns'),
    create: (name: string, description = '') =>
      request<CampaignOut>('/api/campaigns', {
        method: 'POST',
        body: JSON.stringify({ name, description }),
      }),
    join: (code: string) =>
      request<CampaignOut>('/api/campaigns/join', {
        method: 'POST',
        body: JSON.stringify({ code }),
      }),
    get: (id: number) => request<CampaignOut>(`/api/campaigns/${id}`),
    update: (id: number, patch: CampaignPatch) =>
      request<CampaignOut>(`/api/campaigns/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      }),
    remove: (id: number) => request<void>(`/api/campaigns/${id}`, { method: 'DELETE' }),
    rotateInvite: (id: number) =>
      request<{ invite_code: string }>(`/api/campaigns/${id}/invite/rotate`, { method: 'POST' }),
    removeMember: (id: number, userId: number) =>
      request<void>(`/api/campaigns/${id}/members/${userId}`, { method: 'DELETE' }),
    updateSheet: (id: number, sheetId: string, version: number, data: SheetData) =>
      request<SheetOut>(`/api/campaigns/${id}/sheets/${encodeURIComponent(sheetId)}`, {
        method: 'PUT',
        body: JSON.stringify({ version, data }),
      }),
    getSheet: (id: number, sheetId: string) =>
      request<SheetOut>(`/api/campaigns/${id}/sheets/${encodeURIComponent(sheetId)}`),
    setMySheet: (id: number, sheetId: string | null) =>
      request<CampaignOut>(`/api/campaigns/${id}/my-sheet`, {
        method: 'PUT',
        body: JSON.stringify({ sheet_id: sheetId }),
      }),
    rolls: (id: number, after = 0, limit = 30) =>
      request<{ rolls: CampaignRoll[] }>(
        `/api/campaigns/${id}/rolls?after=${encodeURIComponent(after)}&limit=${encodeURIComponent(limit)}`,
      ),
    addRoll: (id: number, body: CampaignRollCreate) =>
      request<CampaignRoll>(`/api/campaigns/${id}/rolls`, {
        method: 'POST',
        body: JSON.stringify(body),
      }),
    npcs: (id: number) => request<{ npcs: CampaignNpc[] }>(`/api/campaigns/${id}/npcs`),
    addNpc: (id: number, body: { name: string; category: string; note: string }) =>
      request<CampaignNpc>(`/api/campaigns/${id}/npcs`, {
        method: 'POST',
        body: JSON.stringify(body),
      }),
    updateNpc: (
      id: number,
      npcId: number,
      body: NpcPatchBody,
    ) =>
      request<CampaignNpc>(`/api/campaigns/${id}/npcs/${encodeURIComponent(npcId)}`, {
        method: 'PATCH',
        body: JSON.stringify(body),
      }),
    uploadNpcPortrait: (id: number, npcId: number, file: Blob, filename = 'portrait.webp') => {
      const form = new FormData()
      form.append('file', file, filename)
      return request<CampaignNpc>(
        `/api/campaigns/${id}/npcs/${encodeURIComponent(npcId)}/portrait`,
        { method: 'POST', body: form },
      )
    },
    deleteNpcPortrait: (id: number, npcId: number) =>
      request<void>(`/api/campaigns/${id}/npcs/${encodeURIComponent(npcId)}/portrait`, {
        method: 'DELETE',
      }),
    deleteNpc: (id: number, npcId: number) =>
      request<void>(`/api/campaigns/${id}/npcs/${encodeURIComponent(npcId)}`, {
        method: 'DELETE',
      }),
    hooks: (id: number) => request<{ hooks: CampaignHook[] }>(`/api/campaigns/${id}/hooks`),
    addHook: (id: number, text: string) =>
      request<CampaignHook>(`/api/campaigns/${id}/hooks`, {
        method: 'POST',
        body: JSON.stringify({ text }),
      }),
    updateHook: (id: number, hookId: number, body: { text?: string; used?: boolean; status?: HookStatus }) =>
      request<CampaignHook>(`/api/campaigns/${id}/hooks/${encodeURIComponent(hookId)}`, {
        method: 'PATCH',
        body: JSON.stringify(body),
      }),
    deleteHook: (id: number, hookId: number) =>
      request<void>(`/api/campaigns/${id}/hooks/${encodeURIComponent(hookId)}`, {
        method: 'DELETE',
      }),
    atmosphere: (id: number) => request<CampaignAtmosphere>(`/api/campaigns/${id}/atmosphere`),
    updateAtmosphere: (
      id: number,
      body: { day?: string; time?: string; scene?: string; notes?: string; date?: string | null },
    ) =>
      request<{ clock: AtmosphereClock; notes: string }>(`/api/campaigns/${id}/atmosphere`, {
        method: 'PATCH',
        body: JSON.stringify(body),
      }),
    addSceneCard: (id: number, body: {
        kind: 'clue' | 'npc'
        title: string
        body?: string
        source?: { kind: 'npc' | 'hook'; id: number }
        image_id?: number | null
      }) =>
      request<SceneCard>(`/api/campaigns/${id}/scene-cards`, {
        method: 'POST',
        body: JSON.stringify(body),
      }),
    updateSceneCard: (
      id: number,
      cardId: number,
      body: {
        kind?: 'clue' | 'npc'
        title?: string
        body?: string
        revealed?: boolean
        archived?: boolean
        image_id?: number | null
      },
    ) =>
      request<SceneCard>(`/api/campaigns/${id}/scene-cards/${encodeURIComponent(cardId)}`, {
        method: 'PATCH',
        body: JSON.stringify(body),
      }),
    deleteSceneCard: (id: number, cardId: number) =>
      request<void>(`/api/campaigns/${id}/scene-cards/${encodeURIComponent(cardId)}`, {
        method: 'DELETE',
      }),
    addThreat: (id: number, body: { name: string; psyche?: number | null; rules?: string }) =>
      request<Threat>(`/api/campaigns/${id}/threats`, {
        method: 'POST',
        body: JSON.stringify(body),
      }),
    updateThreat: (
      id: number,
      threatId: number,
      body: { name?: string; psyche?: number | null; rules?: string },
    ) =>
      request<Threat>(`/api/campaigns/${id}/threats/${encodeURIComponent(threatId)}`, {
        method: 'PATCH',
        body: JSON.stringify(body),
      }),
    deleteThreat: (id: number, threatId: number) =>
      request<void>(`/api/campaigns/${id}/threats/${encodeURIComponent(threatId)}`, {
        method: 'DELETE',
      }),
    uploadImage: (id: number, file: Blob, filename = 'imagem') => {
      const form = new FormData()
      form.append('file', file, filename)
      return request<{ id: number; url: string }>(`/api/campaigns/${id}/images`, {
        method: 'POST',
        body: form,
      })
    },
    addPlannedScene: (
      id: number,
      body: {
        title: string
        time?: string
        description?: string
        npcs?: PlannedSceneNpc[]
        clues?: PlannedSceneClueBody[]
      },
    ) =>
      request<PlannedScene>(`/api/campaigns/${id}/planned-scenes`, {
        method: 'POST',
        body: JSON.stringify(body),
      }),
    updatePlannedScene: (
      id: number,
      sceneId: number,
      body: { title?: string; time?: string; description?: string; npcs?: PlannedSceneNpc[]; clues?: PlannedSceneClueBody[]; done?: boolean },
    ) =>
      request<PlannedScene>(`/api/campaigns/${id}/planned-scenes/${encodeURIComponent(sceneId)}`, {
        method: 'PATCH',
        body: JSON.stringify(body),
      }),
    deletePlannedScene: (id: number, sceneId: number) =>
      request<SceneState>(`/api/campaigns/${id}/planned-scenes/${encodeURIComponent(sceneId)}`, {
        method: 'DELETE',
      }),
    playPlannedScene: (id: number, sceneId: number) =>
      request<SceneState>(`/api/campaigns/${id}/planned-scenes/${encodeURIComponent(sceneId)}/play`, {
        method: 'POST',
      }),
    stopPlannedScene: (id: number, sceneId: number) =>
      request<SceneState>(`/api/campaigns/${id}/planned-scenes/${encodeURIComponent(sceneId)}/stop`, {
        method: 'POST',
      }),
  },

  board: {
    get: (id: number, since = 0) =>
      request<BoardSnapshot>(`/api/campaigns/${id}/board?since=${encodeURIComponent(since)}`),
    addItem: (id: number, body: BoardItemCreate) =>
      request<{ rev: number; item: BoardItem }>(`/api/campaigns/${id}/board/items`, {
        method: 'POST',
        body: JSON.stringify(body),
      }),
    addPhoto: (id: number, file: Blob, place: BoardPhotoCreate, filename = 'foto.jpg') => {
      const form = new FormData()
      form.append('file', file, filename)
      form.append('x', String(place.x))
      form.append('y', String(place.y))
      form.append('w', String(place.w))
      form.append('rotation', String(place.rotation))
      if (place.frame) form.append('frame', place.frame)
      if (place.crop) form.append('crop', JSON.stringify(place.crop))
      return request<{ rev: number; item: BoardItem }>(`/api/campaigns/${id}/board/photos`, {
        method: 'POST',
        body: form,
      })
    },
    updateItem: (id: number, itemId: number, body: BoardItemPatch) =>
      request<{ rev: number; item: BoardItem }>(
        `/api/campaigns/${id}/board/items/${encodeURIComponent(itemId)}`,
        { method: 'PATCH', body: JSON.stringify(body) },
      ),
    removeItem: (id: number, itemId: number) =>
      request<{ rev: number }>(`/api/campaigns/${id}/board/items/${encodeURIComponent(itemId)}`, {
        method: 'DELETE',
      }),
    addLink: (id: number, body: { a_id: number; b_id: number; label?: string }) =>
      request<{ rev: number; link: BoardLink }>(`/api/campaigns/${id}/board/links`, {
        method: 'POST',
        body: JSON.stringify(body),
      }),
    updateLink: (id: number, linkId: number, label: string) =>
      request<{ rev: number; link: BoardLink }>(
        `/api/campaigns/${id}/board/links/${encodeURIComponent(linkId)}`,
        { method: 'PATCH', body: JSON.stringify({ label }) },
      ),
    removeLink: (id: number, linkId: number) =>
      request<{ rev: number }>(`/api/campaigns/${id}/board/links/${encodeURIComponent(linkId)}`, {
        method: 'DELETE',
      }),
  },

  presets: {
    get: () => request<Presets>('/api/presets'),
  },
}
