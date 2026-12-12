import type { StudentSession } from '@vonhac/contracts'

/** Shared identity shapes. No imports from other modules, so every module may use them. */

export interface Teacher {
  id: string
  email: string
  displayName: string
  school: string
}

/** Hono context variables set by the identity middlewares. */
export interface AppEnv {
  /** `peer`: TCP peer address, passed in from `Bun.serve` by main.ts. */
  Bindings: { peer?: string }
  Variables: {
    teacher: Teacher
    student: StudentSession
  }
}

export const STUDENT_COOKIE = 'vonhac_hs'
