import {
  type ClassList,
  parseCreateClassRequest,
  parsePasteRosterRequest,
  parseUpdateClassRequest,
  parseUpdateStudentRequest,
  ROUTES,
} from '@vonhac/contracts'
import { Hono } from 'hono'
import { readBody } from '../../http/body'
import type { AppEnv } from '../identity/types'
import type { ClassroomService } from './service'

/** Teacher-side class and roster routes. The teacher middleware is mounted by the app. */
export function classroomRoutes(service: ClassroomService): Hono<AppEnv> {
  const r = new Hono<AppEnv>()
  const R = ROUTES.gv

  r.get(R.classes, (c) => {
    const body: ClassList = { classes: service.list(c.get('teacher').id) }
    return c.json(body)
  })
  r.post(R.classes, async (c) => {
    const req = await readBody(c, parseCreateClassRequest)
    return c.json(service.create(c.get('teacher').id, req), 201)
  })
  r.get(R.class, (c) => c.json(service.detail(c.get('teacher').id, c.req.param('classId'))))
  r.patch(R.class, async (c) => {
    const req = await readBody(c, parseUpdateClassRequest)
    return c.json(service.update(c.get('teacher').id, c.req.param('classId'), req))
  })
  r.delete(R.class, (c) => {
    service.remove(c.get('teacher').id, c.req.param('classId'))
    return c.body(null, 204)
  })
  r.post(R.roster, async (c) => {
    const req = await readBody(c, parsePasteRosterRequest)
    return c.json(service.pasteRoster(c.get('teacher').id, c.req.param('classId'), req))
  })
  r.patch(R.student, async (c) => {
    const req = await readBody(c, parseUpdateStudentRequest)
    const { classId, studentId } = c.req.param()
    return c.json(service.renameStudent(c.get('teacher').id, classId, studentId, req.displayName))
  })
  r.delete(R.student, (c) => {
    const { classId, studentId } = c.req.param()
    service.removeStudent(c.get('teacher').id, classId, studentId)
    return c.body(null, 204)
  })
  r.post(R.pictureCode, async (c) => {
    const { classId, studentId } = c.req.param()
    const pictureCode = await service.issuePictureCode(c.get('teacher').id, classId, studentId)
    return c.json({ pictureCode })
  })
  r.delete(R.pictureCode, (c) => {
    const { classId, studentId } = c.req.param()
    service.clearPictureCode(c.get('teacher').id, classId, studentId)
    return c.body(null, 204)
  })
  return r
}
