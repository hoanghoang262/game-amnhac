/**
 * Who may act as a teacher. Cloudflare Access only proves the visitor owns a Google account; this
 * decides whether that account is a teacher here. Replaceable later by a database-backed list.
 */
export interface TeacherDirectory {
  isAllowed(email: string): boolean | Promise<boolean>
}

/** Fixed allow-list (env `VONHAC_TEACHER_EMAILS`); matching ignores case and surrounding spaces. */
export function staticTeacherDirectory(emails: readonly string[]): TeacherDirectory {
  const allowed = new Set(emails.map((e) => e.trim().toLowerCase()).filter(Boolean))
  return { isAllowed: (email) => allowed.has(email.trim().toLowerCase()) }
}
