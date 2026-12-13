/** Mock data for the clickable prototype (no backend). Vietnamese names, classes 1A1..3A4. */

import { ANIMALS, type AnimalId } from '@/shared/assets/proto'
import type { IconName } from '@/shared/ui/icon'

export interface MockStudent {
  id: string
  name: string
  animal: AnimalId
  /** Ring colour index 0..6 (see `--avatar-ring-N` tokens). animal + tint is unique inside a class. */
  tint: number
  lastActive: string
}
export interface MockClass {
  id: string
  grade: 1 | 2 | 3
  code: string
  picCode: boolean
  students: MockStudent[]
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
  'Dương Phương Linh',
  'Lý Nhật Minh',
  'Phan Gia Hân',
  'Võ Anh Khôi',
  'Trịnh Mai Phương',
  'Huỳnh Tuấn Kiệt',
  'Mai Thanh Trúc',
  'Đinh Hoàng Long',
  'Lương Bảo Châu',
  'Tạ Đan Thanh',
  'Cao Minh Châu',
  'Hồ Quốc Bảo',
  'Kiều Diệp Anh',
  'Nguyễn Tường Vy',
  'Trương Bảo An',
  'Lê Hồng Ngọc',
  'Phạm Nhật Nam',
  'Đàm Thu Hà',
  'Quách Minh Tâm',
  'Lâm Bảo Ngọc',
  'Thái Gia Phúc',
  'Châu Khả Vy',
]
const ANIMAL_IDS: AnimalId[] = ANIMALS.map((a) => a.id)
const WHEN = [
  'Hôm nay 08:12',
  'Hôm qua',
  '2 ngày trước',
  'Hôm nay 07:45',
  '3 ngày trước',
  'Chưa vào',
]
export const RING_COUNT = 7

function makeClass(
  id: string,
  grade: 1 | 2 | 3,
  code: string,
  count: number,
  seed: number,
): MockClass {
  return {
    id,
    grade,
    code,
    picCode: grade === 1 || id === '2A3',
    students: Array.from({ length: count }, (_, i) => ({
      id: `${id}-${i + 1}`,
      name: NAMES[(i * 5 + seed * 3) % NAMES.length] ?? 'Học sinh',
      // 6 animals x 7 ring colours = 42 distinct looks; index i gives every child in a class a different one.
      animal: ANIMAL_IDS[i % ANIMAL_IDS.length] ?? 'meo',
      tint: Math.floor(i / ANIMAL_IDS.length) % RING_COUNT,
      lastActive: WHEN[(i * 3 + seed) % WHEN.length] ?? '',
    })),
  }
}

export const CLASSES: MockClass[] = [
  makeClass('1A1', 1, 'MNT-4827', 28, 1),
  makeClass('1A2', 1, 'KLP-3190', 27, 4),
  makeClass('2A1', 2, 'RTE-7741', 30, 2),
  makeClass('2A3', 2, 'SQV-2058', 29, 5),
  makeClass('3A2', 3, 'BCD-6613', 31, 3),
  makeClass('3A4', 3, 'HXN-9302', 30, 6),
]

export function findClassByCode(code: string): MockClass | undefined {
  return CLASSES.find((c) => c.code === code.trim().toUpperCase())
}

/** The secret 4-animal code of a student (prototype: derived from the position in the class). */
export function picCodeOf(cls: MockClass, studentId: string): AnimalId[] {
  const i = Math.max(
    0,
    cls.students.findIndex((s) => s.id === studentId),
  )
  return [i, i + 1, i * 3 + 2, i + 4].map((n) => ANIMAL_IDS[n % ANIMAL_IDS.length] ?? 'meo')
}

// ---------- Calendar (today in the prototype is Friday 11/12/2026) ----------
export const TODAY = new Date(2026, 11, 11)
const DAY = ['Chủ nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy']
export function dateOf(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y ?? 2026, (m ?? 1) - 1, d ?? 1)
}
export function daysFromToday(iso: string): number {
  return Math.round((dateOf(iso).getTime() - TODAY.getTime()) / 86400000)
}
/** "Thứ Sáu 11/12" computed from the real calendar. */
export function dayLabel(iso: string): string {
  const d = dateOf(iso)
  return `${DAY[d.getDay()]} ${d.getDate()}/${d.getMonth() + 1}`
}
export const TODAY_LABEL = `${dayLabel('2026-12-11')}/2026`

export const TEACHER = {
  name: 'Giáo viên: Nguyễn Thị Thúy',
  email: 'co.thuy@example.invalid',
  school: 'Trường Tiểu học Lê Chân',
}

export interface Template {
  id: string
  name: string
  blurb: string
  icon: IconName
  grades: string
  auto: string
}
export const TEMPLATES: Template[] = [
  {
    id: 'sang-tac',
    name: 'Sáng tác tự do',
    blurb: 'Em ghép khuông và viết 4–8 ô nhịp, có thể vẽ trang trí.',
    icon: 'not-nhac',
    grades: 'Lớp 1–3',
    auto: 'Cô chấm: nghe, sao, nhận xét',
  },
  {
    id: 'ghep-khuong',
    name: 'Ghép đúng khuông nhạc',
    blurb: 'Ghép đủ mảnh: dòng nhạc, khóa Son, số chỉ nhịp.',
    icon: 'ghep',
    grades: 'Lớp 2–3',
    auto: 'Tự kiểm tra, cô xem lại',
  },
  {
    id: 'chep-lai',
    name: 'Chép lại câu nhạc',
    blurb: 'Nghe hoặc nhìn một câu rồi viết lại.',
    icon: 'sua',
    grades: 'Lớp 2–3',
    auto: 'So khớp từng nốt, cô duyệt',
  },
  {
    id: 'choi-theo',
    name: 'Chơi theo bài hát',
    blurb: 'Chơi bài trên đàn cầu vồng ở chế độ chờ.',
    icon: 'dan',
    grades: 'Lớp 1–3',
    auto: 'Tự tính tỉ lệ đúng và nhịp',
  },
  {
    id: 'xep-cau',
    name: 'Xếp câu nhạc',
    blurb: 'Nghe rồi xếp các câu theo đúng thứ tự.',
    icon: 'nghe',
    grades: 'Lớp 1–3',
    auto: 'Tự chấm',
  },
  {
    id: 'hat-mau',
    name: 'Hạt màu',
    blurb: 'Xâu chuỗi hạt theo mẫu hoặc tự do.',
    icon: 'hinh-dan',
    grades: 'Lớp 1',
    auto: 'Tự chấm hoặc cô xem',
  },
]

export type AssignStatus = 'mo' | 'het-han' | 'nhap'
export interface MockAssignment {
  id: string
  title: string
  template: string
  classId: string
  /** ISO date, '' when no deadline. */
  due: string
  status: AssignStatus
  /** Papers handed in (graded + waiting). */
  submitted: number
  total: number
  /** Of `submitted`, how many still wait for the teacher. */
  toGrade: number
}
export const ASSIGNMENTS: MockAssignment[] = [
  {
    id: 'bt1',
    title: 'Chuỗi hạt cầu vồng',
    template: 'hat-mau',
    classId: '1A1',
    due: '2026-12-15',
    status: 'mo',
    submitted: 21,
    total: 28,
    toGrade: 14,
  },
  {
    id: 'bt2',
    title: 'Bước chân nhỏ',
    template: 'sang-tac',
    classId: '2A3',
    due: '2026-12-14',
    status: 'mo',
    submitted: 24,
    total: 29,
    toGrade: 12,
  },
  {
    id: 'bt3',
    title: 'Chép câu nhạc Con cò bé bé',
    template: 'chep-lai',
    classId: '2A1',
    due: '2026-12-09',
    status: 'het-han',
    submitted: 27,
    total: 30,
    toGrade: 6,
  },
  {
    id: 'bt4',
    title: 'Điệu nhảy nhỏ',
    template: 'sang-tac',
    classId: '3A2',
    due: '2026-12-16',
    status: 'mo',
    submitted: 9,
    total: 31,
    toGrade: 9,
  },
  {
    id: 'bt5',
    title: 'Ghép khuông nhịp 3/4',
    template: 'ghep-khuong',
    classId: '3A4',
    due: '2026-12-17',
    status: 'mo',
    submitted: 4,
    total: 30,
    toGrade: 0,
  },
  {
    id: 'bt6',
    title: 'Chơi theo Bầu trời xanh',
    template: 'choi-theo',
    classId: '1A2',
    due: '',
    status: 'nhap',
    submitted: 0,
    total: 27,
    toGrade: 0,
  },
  {
    id: 'bt7',
    title: 'Xếp câu nhạc Lý cây xanh',
    template: 'xep-cau',
    classId: '2A3',
    due: '2026-12-08',
    status: 'het-han',
    submitted: 29,
    total: 29,
    toGrade: 0,
  },
]
/** Papers across all assignments that wait for the teacher (sidebar badge, overview). */
export const TO_GRADE_TOTAL = ASSIGNMENTS.reduce((n, a) => n + a.toGrade, 0)

export type SubState = 'chua-lam' | 'da-nop' | 'da-xem'
export interface MockSubmission {
  studentId: string
  name: string
  animal: AnimalId
  tint: number
  state: SubState
  /** Stars the teacher gave (0 when not graded). */
  stars: number
  comment: string
  when: string
  /** What the system suggests (never applied automatically). */
  hint: number
}
const SAMPLE_COMMENTS = [
  'Nốt Son kéo dài rất đẹp.',
  'Em chọn màu nốt rất vui mắt!',
  'Nhịp đều, em thử thêm một nốt Mi nhé.',
]
/** Submissions of one assignment. Counts always equal the numbers shown on the assignment. */
export function submissionsFor(a: MockAssignment): MockSubmission[] {
  const cls = CLASSES.find((c) => c.id === a.classId) ?? CLASSES[0]
  const students = cls?.students ?? []
  // Who handed in first: a fixed permutation (11 is coprime with every class size here).
  const pos = (i: number) => (i * 11 + 5) % Math.max(students.length, 1)
  const graded = a.submitted - a.toGrade
  return students.map((s, i): MockSubmission => {
    const r = pos(i)
    const state: SubState = r >= a.submitted ? 'chua-lam' : r < graded ? 'da-xem' : 'da-nop'
    return {
      studentId: s.id,
      name: s.name,
      animal: s.animal,
      tint: s.tint,
      state,
      stars: state === 'da-xem' ? 1 + (i % 3) : 0,
      comment: state === 'da-xem' ? (SAMPLE_COMMENTS[i % 3] ?? '') : '',
      when:
        state === 'chua-lam'
          ? '—'
          : `${7 + (i % 4)}:${String(10 + ((i * 7) % 49)).padStart(2, '0')} hôm qua`,
      hint: 2 + (i % 2),
    }
  })
}
/** A student's progress over the (non-draft) assignments of the class. */
export function studentProgress(
  classId: string,
  studentId: string,
): { done: number; total: number } {
  const list = ASSIGNMENTS.filter((a) => a.classId === classId && a.status !== 'nhap')
  const done = list.filter((a) => {
    const st = submissionsFor(a).find((x) => x.studentId === studentId)?.state
    return st !== undefined && st !== 'chua-lam'
  }).length
  return { done, total: list.length }
}
export function classProgress(classId: string): { done: number; total: number } {
  const list = ASSIGNMENTS.filter((a) => a.classId === classId && a.status !== 'nhap')
  return {
    done: list.reduce((n, a) => n + a.submitted, 0),
    total: list.reduce((n, a) => n + a.total, 0),
  }
}

export interface MockSong {
  id: string
  title: string
  source: string
  status: 'nhap-ai' | 'da-duyet'
  level: string
  added: string
}
export const SONGS: MockSong[] = [
  {
    id: 's1',
    title: 'Con cò bé bé',
    source: 'Dân ca (MusicXML)',
    status: 'da-duyet',
    level: 'Lớp 2',
    added: '02/12',
  },
  {
    id: 's2',
    title: 'Lý cây xanh',
    source: 'Dân ca Nam Bộ (MIDI)',
    status: 'da-duyet',
    level: 'Lớp 3',
    added: '28/11',
  },
  {
    id: 's3',
    title: 'Bầu trời xanh',
    source: 'Hoàng Vân (ABC)',
    status: 'nhap-ai',
    level: 'Lớp 1',
    added: '10/12',
  },
  {
    id: 's4',
    title: 'Quê hương tươi đẹp',
    source: 'Dân ca Nùng (MusicXML)',
    status: 'nhap-ai',
    level: 'Lớp 3',
    added: '09/12',
  },
  {
    id: 's5',
    title: 'Chú ếch con',
    source: 'Phan Nhân (MIDI)',
    status: 'da-duyet',
    level: 'Lớp 1',
    added: '20/11',
  },
  {
    id: 's6',
    title: 'Lớp chúng ta đoàn kết',
    source: 'Mai Đình Thụ (ABC)',
    status: 'nhap-ai',
    level: 'Lớp 2',
    added: '08/12',
  },
]

export type StepType =
  | 'chao-lop'
  | 'dan-lon'
  | 'bai-hat'
  | 'thu-thach'
  | 'bai-hay'
  | 'thi-dua'
  | 'dem-nguoc'
export interface StepDef {
  type: StepType
  label: string
  icon: IconName
}
export const STEP_TYPES: StepDef[] = [
  { type: 'chao-lop', label: 'Chào lớp', icon: 'goi-lop' },
  { type: 'dan-lon', label: 'Đàn lớn', icon: 'dan' },
  { type: 'bai-hat', label: 'Bài hát chơi theo', icon: 'bai-hat' },
  { type: 'thu-thach', label: 'Thử thách nghe đoán', icon: 'nghe' },
  { type: 'bai-hay', label: 'Chiếu bài hay của bạn', icon: 'chieu-tv' },
  { type: 'thi-dua', label: 'Bảng thi đua đội', icon: 'doi' },
  { type: 'dem-nguoc', label: 'Đồng hồ đếm ngược', icon: 'dong-ho' },
]
export interface MockStep {
  id: string
  type: StepType
  title: string
  note: string
}
export const LESSON_STEPS: MockStep[] = [
  { id: 'st1', type: 'chao-lop', title: 'Chào lớp', note: 'Cả lớp hát chào đầu giờ' },
  { id: 'st2', type: 'dan-lon', title: 'Đàn lớn: Đô Rê Mi', note: 'Cô làm mẫu 3 nốt đầu' },
  {
    id: 'st3',
    type: 'thu-thach',
    title: 'Thử thách nghe đoán',
    note: 'Nghe một nốt, đoán tên nốt',
  },
  { id: 'st4', type: 'bai-hay', title: 'Chiếu bài hay của bạn', note: 'Chọn từ hộp bài nộp' },
  { id: 'st5', type: 'thi-dua', title: 'Bảng thi đua đội', note: 'Cộng điểm 4 đội' },
  { id: 'st6', type: 'dem-nguoc', title: 'Đồng hồ đếm ngược', note: '2 phút tự sáng tác' },
]
export interface MockLesson {
  id: string
  title: string
  classes: string
  steps: number
  when: string
}
export const LESSONS: MockLesson[] = [
  {
    id: 'l1',
    title: 'Ba nốt đầu tiên: Đô Rê Mi',
    classes: '2A3 · 2A1',
    steps: 6,
    when: 'Hôm nay, tiết 3',
  },
  {
    id: 'l2',
    title: 'Nhịp 2/4 và bước chân',
    classes: '2A1',
    steps: 5,
    when: `${dayLabel('2026-12-14')}, tiết 2`,
  },
  {
    id: 'l3',
    title: 'Hát và gõ phách bài Lý cây xanh',
    classes: '3A2 · 3A4',
    steps: 7,
    when: `${dayLabel('2026-12-15')}, tiết 4`,
  },
  { id: 'l4', title: 'Chuỗi hạt cầu vồng', classes: '1A1 · 1A2', steps: 4, when: 'Chưa xếp lịch' },
]

export const TEAMS = [
  {
    id: 'trong-hoi',
    name: 'Trống Hội',
    color: 'var(--team-trong-hoi)',
    tint: 'var(--team-trong-hoi-tint)',
  },
  {
    id: 'mua-lan',
    name: 'Múa Lân',
    color: 'var(--team-mua-lan)',
    tint: 'var(--team-mua-lan-tint)',
  },
  {
    id: 'thanh-am',
    name: 'Thanh Âm',
    color: 'var(--team-thanh-am)',
    tint: 'var(--team-thanh-am-tint)',
  },
  {
    id: 'sac-mau',
    name: 'Sắc Màu',
    color: 'var(--team-sac-mau)',
    tint: 'var(--team-sac-mau-tint)',
  },
] as const

export interface StudentAssignment {
  id: string
  title: string
  icon: IconName
  due: string
  state: SubState
  stars: number
}
/** "Mai nộp", "Thứ Hai 14/12", ... computed from the real calendar. */
export function dueText(iso: string): string {
  const d = daysFromToday(iso)
  if (d < 0) return 'Đã hết hạn'
  if (d === 0) return 'Hôm nay nộp'
  if (d === 1) return 'Mai nộp'
  return dayLabel(iso)
}
export const STUDENT_ASSIGNMENTS: StudentAssignment[] = [
  {
    id: 'a1',
    title: 'Bước chân nhỏ',
    icon: 'not-nhac',
    due: dueText('2026-12-12'),
    state: 'chua-lam',
    stars: 0,
  },
  {
    id: 'a2',
    title: 'Chuỗi hạt cầu vồng',
    icon: 'hinh-dan',
    due: dueText('2026-12-15'),
    state: 'da-nop',
    stars: 0,
  },
  {
    id: 'a3',
    title: 'Chép câu nhạc',
    icon: 'sua',
    due: dueText('2026-12-09'),
    state: 'da-xem',
    stars: 3,
  },
  {
    id: 'a4',
    title: 'Chơi theo Con cò',
    icon: 'dan',
    due: dueText('2026-12-14'),
    state: 'chua-lam',
    stars: 0,
  },
]
