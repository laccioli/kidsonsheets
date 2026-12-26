import type { SheetData } from './sheet'

export interface UserOut {
  id: number
  username: string
  created_at: string
  is_admin: boolean
  must_change_password: boolean
}

export interface AuthCredentials {
  username: string
  password: string
  invite_code?: string
}

export interface SheetSummary {
  id: string
  kind: 'pc' | 'npc'
  name: string
  archetype: string
  age: number | null
  campaign_id: number | null
  campaign_name: string | null
  portrait_url: string | null
  version: number
  updated_at: string
}

export interface SheetOut extends SheetSummary {
  owner_id: number
  created_at: string
  data: SheetData
}

export interface ApiErrorDetail {
  code: string
  message: string
  current_version?: number
}

export interface ExportedSheetFile {
  format: 'kob-sheets'
  format_version: 1
  exported_at: string
  sheet: {
    data: SheetData
  }
  portrait: string | null
}

export interface PasswordChangeBody {
  current_password: string
  new_password: string
}

export interface AdminUserOut {
  id: number
  username: string
  created_at: string
  is_admin: boolean
  must_change_password: boolean
  sheet_count: number
  campaign_count: number
}

export interface BugReportOut {
  id: number
  username: string
  message: string
  page: string
  /** Id da tela escolhida no relato; vazio nos antigos. */
  screen: string
  user_agent: string
  created_at: string
  resolved_at: string | null
}

export interface AdminPasswordReset {
  user_id: number
  username: string
  temporary_password: string
}

export interface RegistrationInfo {
  enabled: boolean
  invite_required: boolean
}

export interface RegistrationAdmin {
  mode: 'invite' | 'open'
  invite_code: string
  env_enabled: boolean
}
