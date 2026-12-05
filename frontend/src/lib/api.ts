import type { AuthCredentials, SheetOut, SheetSummary, UserOut } from '../types/api'
import type { Presets } from '../types/presets'
import type { SheetData } from '../types/sheet'

export class ApiError extends Error {
  status: number
  code: string
  currentVersion?: number

  constructor(status: number, code: string, message: string, currentVersion?: number) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
    this.currentVersion = currentVersion
  }
}

/** Versão da API que esta tela espera (prefixo de `GET /api/health`). */
export const EXPECTED_API = '1.6'

const FIELD_LABELS: Record<string, string> = {
  color_effect: 'efeito da cor da bicicleta',
  upgrade_effect: 'efeito da melhoria da bicicleta',
  description: 'descrição',
  notebook: 'caderno',
  pages: 'páginas do caderno',
  intimacy: 'intimidade',
  injuries: 'ferimentos',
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

  try {
    const body = (await res.json()) as {
      detail?:
        | string
        | { code?: string; message?: string; current_version?: number }
        | ValidationItem[]
    }

    if (body && typeof body.detail === 'object' && !Array.isArray(body.detail) && body.detail !== null) {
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

  return new ApiError(res.status, code, message, currentVersion)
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
    logout: () =>
      request<void>('/api/auth/logout', {
        method: 'POST',
      }),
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

  presets: {
    get: () => request<Presets>('/api/presets'),
  },
}
