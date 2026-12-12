import { createHash } from 'node:crypto'
import type {
  JoinClassRequest,
  JoinClassResponse,
  PickStudentRequest,
  StudentSession,
} from '@vonhac/contracts'
import { HttpError, notFound } from '../../http/errors'
import { normalizeCode } from '../../lib/ids'
import { verifySecret } from '../../lib/password'
import type { RateLimiter } from '../../lib/rate-limit'
import { createSigner, type Signer } from '../../lib/sign'
import type { ClassRow, ClassroomRepository, StudentRow } from '../classroom/repository'

/**
 * Student identity: class code -> pick a name -> optional picture code -> signed cookie. The cookie
 * carries only class id, student id and expiry (no name, no email).
 */

export const SESSION_TTL_SECONDS = 14 * 24 * 3600

const MINUTE = 60_000
const LIMITS = {
  /** Flood guard per address (a whole class may share one school address). */
  joinPerMinute: 120,
  /** Unknown class codes per address: stops code guessing. */
  joinMissesPer10Min: 15,
  pickPerMinute: 120,
  /** Wrong picture codes per student (6^4 codes exist, so this is the real brute-force guard). */
  pictureMissesPer10Min: 5,
  pictureMissesPerIp10Min: 40,
} as const

interface Claims {
  c: string
  s: string
  e: number
  /** Picture-code generation: changes when the teacher resets or clears the code. */
  g: string
}

const isClaims = (v: unknown): v is Claims =>
  typeof v === 'object' &&
  v !== null &&
  typeof (v as Claims).c === 'string' &&
  typeof (v as Claims).s === 'string' &&
  typeof (v as Claims).e === 'number' &&
  typeof (v as Claims).g === 'string'

export class StudentService {
  private readonly signer: Signer

  constructor(
    secret: string,
    private readonly classes: ClassroomRepository,
    private readonly limiter: RateLimiter,
    private readonly now: () => number,
  ) {
    this.signer = createSigner(secret)
  }

  private session(cls: ClassRow, s: StudentRow): StudentSession {
    return {
      studentId: s.id,
      classId: cls.id,
      className: cls.name,
      displayName: s.display_name,
      animal: s.animal,
      color: s.color,
    }
  }

  join(req: JoinClassRequest, ip: string): JoinClassResponse {
    if (!this.limiter.take(`join:${ip}`, LIMITS.joinPerMinute, MINUTE)) throw tooMany()
    if (this.limiter.isLimited(`join-miss:${ip}`, LIMITS.joinMissesPer10Min)) throw tooMany()
    const cls = this.classes.getClassByJoinCode(normalizeCode(req.code))
    if (!cls) {
      this.limiter.record(`join-miss:${ip}`, 10 * MINUTE)
      throw new HttpError('class-code-unknown', 'no class has this code')
    }
    return {
      class: { id: cls.id, name: cls.name, grade: cls.grade },
      roster: this.classes.listStudents(cls.id).map((s) => ({
        id: s.id,
        displayName: s.display_name,
        animal: s.animal,
        color: s.color,
      })),
      pictureCodeRequired: cls.picture_code_enabled === 1,
    }
  }

  /** Validates the pick and returns the session plus the signed cookie value. */
  async pick(
    req: PickStudentRequest,
    ip: string,
  ): Promise<{ session: StudentSession; cookie: string }> {
    if (!this.limiter.take(`pick:${ip}`, LIMITS.pickPerMinute, MINUTE)) throw tooMany()
    if (this.limiter.isLimited(`join-miss:${ip}`, LIMITS.joinMissesPer10Min)) throw tooMany()
    const cls = this.classes.getClassByJoinCode(normalizeCode(req.code))
    if (!cls) {
      this.limiter.record(`join-miss:${ip}`, 10 * MINUTE)
      throw new HttpError('class-code-unknown', 'no class has this code')
    }
    // A student of another class is "not found", never confirmed to exist.
    const student = this.classes.getStudent(cls.id, req.studentId)
    if (!student) throw notFound('student')

    // Fail closed: when the class requires codes, a student without an issued code cannot sign in
    // until the teacher issues one (the roster shows `hasPictureCode`).
    if (cls.picture_code_enabled === 1) {
      if (!student.picture_hash) {
        throw new HttpError('bad-picture-code', 'no picture code issued for this student yet')
      }
      const studentKey = `pic-miss:${student.id}`
      const ipKey = `pic-miss-ip:${ip}`
      if (
        this.limiter.isLimited(studentKey, LIMITS.pictureMissesPer10Min) ||
        this.limiter.isLimited(ipKey, LIMITS.pictureMissesPerIp10Min)
      ) {
        throw tooMany()
      }
      const ok =
        req.pictureCode !== undefined &&
        (await verifySecret(student.picture_hash, req.pictureCode.join('-')))
      if (!ok) {
        this.limiter.record(studentKey, 10 * MINUTE)
        this.limiter.record(ipKey, 10 * MINUTE)
        throw new HttpError('bad-picture-code', 'picture code does not match')
      }
    }
    this.classes.touchStudent(student.id, this.now())
    return {
      session: this.session(cls, student),
      cookie: await this.issueCookie(cls.id, student),
    }
  }

  async issueCookie(classId: string, student: StudentRow): Promise<string> {
    const claims: Claims = {
      c: classId,
      s: student.id,
      g: generation(student),
      e: Math.floor(this.now() / 1000) + SESSION_TTL_SECONDS,
    }
    return this.signer.sign(claims)
  }

  /** The live session behind a cookie value, or null (bad MAC, expired, or the student is gone). */
  async fromCookie(value: string | undefined): Promise<StudentSession | null> {
    if (!value) return null
    const claims = await this.signer.verify(value)
    if (!isClaims(claims) || claims.e <= Math.floor(this.now() / 1000)) return null
    const cls = this.classes.getClassById(claims.c)
    const student = cls && this.classes.getStudent(cls.id, claims.s)
    // A reset or cleared picture code changes the generation and ends older sessions.
    return cls && student && generation(student) === claims.g ? this.session(cls, student) : null
  }
}

const generation = (s: StudentRow): string =>
  createHash('sha256')
    .update(s.picture_hash ?? '')
    .digest('base64url')
    .slice(0, 12)

const tooMany = () => new HttpError('rate-limited', 'too many attempts, try again later')
