import { LESSON_STEPS, type MockStep } from '@/shared/mock/data'

/** Prototype-only module state: the lesson script currently being edited / run. */
export const draft: { steps: MockStep[]; title: string } = {
  steps: [...LESSON_STEPS],
  title: 'Ba nốt đầu tiên: Đô Rê Mi',
}
