import {
  ANIMAL_IDS,
  type AnimalId,
  type AssignmentContent,
  allocateAvatars,
  type ColorId,
  type Grade,
  type LessonStep,
  type SongSummary,
  type StoredPage,
  type TemplateId,
} from '@vonhac/contracts'
import { toStored } from '@vonhac/core'
import { SAMPLE_PIECES } from '@/shared/mock/pieces'

/** Deterministic seed of the mock API: one teacher, three classes, students, a lesson, assignments. */

export interface SeedStudent {
  id: string
  displayName: string
  animal: AnimalId
  color: ColorId
  pictureCode: AnimalId[] | null
}
export interface SeedClass {
  id: string
  name: string
  grade: Grade
  joinCode: string
  pictureCodeEnabled: boolean
  students: SeedStudent[]
}
export interface SeedAssignment {
  id: string
  classId: string
  title: string
  template: TemplateId
  content: AssignmentContent
  published: boolean
  /** Days from "now" (negative = overdue), or null for no deadline. */
  dueInDays: number | null
}
export interface SeedSubmission {
  assignmentId: string
  /** Index of the student in the class roster. */
  studentIndex: number
  stars?: 1 | 2 | 3
  comment?: string
}

export const SEED_TEACHER = {
  email: 'thuy@truong.example',
  displayName: 'Giáo viên: Nguyễn Thị Thúy',
  school: 'Trường Tiểu học Lê Chân',
}

const NAMES = [
  'Nguyễn Minh Anh',
  'Trần Gia Bảo',
  'Lê Khánh Chi',
  'Phạm Đức Duy',
  'Hoàng Thảo Nguyên',
  'Vũ Hải Đăng',
  'Đặng Ngọc Hân',
  'Bùi Quang Huy',
  'Ngô Bảo Khanh',
  'Đỗ Tuệ Lâm',
]

/** The picture code of the k-th student of a seeded class that has picture codes on. */
export function seedPictureCode(k: number): AnimalId[] {
  const a = (n: number) => ANIMAL_IDS[(k + n) % ANIMAL_IDS.length] as AnimalId
  return [a(0), a(1), a(3), a(4)]
}

function makeClass(
  id: string,
  name: string,
  grade: Grade,
  joinCode: string,
  count: number,
  offset: number,
  pictureCodeEnabled: boolean,
): SeedClass {
  const avatars = allocateAvatars([], count)
  return {
    id,
    name,
    grade,
    joinCode,
    pictureCodeEnabled,
    students: avatars.map((av, i) => ({
      id: `${id}-hs${i + 1}`,
      displayName: NAMES[(i + offset) % NAMES.length] as string,
      animal: av.animal,
      color: av.color,
      pictureCode: pictureCodeEnabled ? seedPictureCode(i) : null,
    })),
  }
}

export const SEED_CLASSES: SeedClass[] = [
  makeClass('lop-2a3', '2A3', 2, 'SQV-2058', 8, 0, true),
  makeClass('lop-1a1', '1A1', 1, 'MNT-4827', 6, 3, false),
  makeClass('lop-3a2', '3A2', 3, 'BCD-6613', 5, 5, false),
]

export const SEED_LESSON_STEPS: LessonStep[] = [
  { id: 'st1', type: 'chao-lop', title: 'Chào cả lớp', note: 'Hát chào, điểm danh' },
  { id: 'st2', type: 'dan-lon', title: 'Cô làm mẫu trên đàn' },
  { id: 'st3', type: 'thu-thach', title: 'Nghe và đoán nốt' },
  { id: 'st4', type: 'thi-dua', title: 'Bảng thi đua đội' },
  { id: 'st5', type: 'dong-ho', title: 'Tự sáng tác', seconds: 120 },
]

export const SEED_SONGS: SongSummary[] = [
  { id: 'song-1', title: 'Con cò bé bé', source: 'tay', author: 'Dân ca', status: 'da-duyet' },
  {
    id: 'song-2',
    title: 'Lý cây xanh',
    source: 'tay',
    author: 'Dân ca Nam Bộ',
    status: 'da-duyet',
  },
]

export function seedPage(index = 0): StoredPage {
  const piece = SAMPLE_PIECES[index % SAMPLE_PIECES.length] ?? (SAMPLE_PIECES[0] as never)
  return toStored({ title: 'Bài của em', level: 2, bpm: 90, piece })
}

export const SEED_ASSIGNMENTS: SeedAssignment[] = [
  {
    id: 'bt-1',
    classId: 'lop-2a3',
    title: 'Bước chân nhỏ',
    template: 'sang-tac',
    content: { kind: 'blank' },
    published: true,
    dueInDays: 3,
  },
  {
    id: 'bt-2',
    classId: 'lop-2a3',
    title: 'Ghép đủ khuông nhạc',
    template: 'ghep-khuong',
    content: { kind: 'blank' },
    published: true,
    dueInDays: -1,
  },
  {
    id: 'bt-3',
    classId: 'lop-2a3',
    title: 'Bài nháp của cô',
    template: 'sang-tac',
    content: { kind: 'blank' },
    published: false,
    dueInDays: null,
  },
]

export const SEED_SUBMISSIONS: SeedSubmission[] = [
  { assignmentId: 'bt-2', studentIndex: 1, stars: 3, comment: 'Giỏi lắm!' },
  { assignmentId: 'bt-2', studentIndex: 2 },
  { assignmentId: 'bt-1', studentIndex: 2 },
]
