import { db } from '@/lib/db'
import { AbsenceJustificationStatus, ClassEnrollmentStatus, StudentStatus, EnrollmentOrigin, EnrollmentStatus, StudentDocumentStatus } from '@/lib/generated/prisma'
import { computeBirthdays } from '@/lib/dashboard/birthdays'
import { ageFromDob, programForAge } from '@/lib/dashboard/program'
import { pickStudentRank } from '@/lib/dashboard/rank-resolution'
import { computeBalance, formatTime, santoDomingoMonthRange } from '@/lib/dashboard/balance'
import { getAdminScope, scopeSchoolFilter } from '@/lib/dashboard/scope'
import type { AdminScope } from '@/lib/dashboard/scope'
import {
  PENDING_STUDENT_EXCLUDED,
  PENDING_STUDENT_STATUS,
  isPendingStudent,
} from '@/lib/dashboard/pending-students'
import { getCurriculumForSchool } from '@/lib/dashboard/curriculum-queries'
import { buildStudentRegistrationView } from '@/lib/dashboard/registration-data'
import { isManagedByGuardian, readGuardianMetadata } from '@/lib/family/guardians'
import { createPrivateDocumentUrl } from '@/lib/document-storage'

/** Predicado único para los pendientes "sin plan/sin horario" y su filtro. */
function pendingStudentWhere(scope: AdminScope) {
  return {
    ...scopeSchoolFilter(scope),
    status: PENDING_STUDENT_STATUS,
    excludeFromPendingCounts: PENDING_STUDENT_EXCLUDED,
  }
}

/** Alcance compartido por el conteo de Hoy y el roster de Asistencia. */
function justificationScopeWhere(
  scope: AdminScope,
  filters: { classId?: string; date?: Date } = {},
) {
  return {
    ...(filters.classId ? { classId: filters.classId } : {}),
    ...(filters.date ? { date: filters.date } : {}),
    ...(scope.isSuperAdmin ? {} : { student: { schoolId: scope.schoolId! } }),
  }
}

function techniqueWithRanks<T extends { beltRankKatas: { beltRankId: string }[]; originKata?: { name: string } | null }>(technique: T) {
  const { beltRankKatas, originKata, ...rest } = technique
  return { ...rest, rankIds: beltRankKatas.map(({ beltRankId }) => beltRankId), originKataName: originKata?.name ?? null }
}
import type {
  AdminBalanceRow,
  AdminDashboardSummary,
  AdminBeltRankSummary,
  AdminCurriculumData,
  AdminEnrollmentSummary,
  AdminExpectedAttendanceRoster,
  AdminExpectedAttendanceInstructor,
  AdminExpectedAttendanceStaff,
  AdminExpectedAttendanceStudent,
  AdminInstructor,
  AdminInstructorCandidate,
  AdminScheduleSummary,
  AdminStudentDetail,
  AdminStudentSummary,
  AttendanceRecord,
  DashboardBirthday,
  InstructorAttendanceBoardData,
  PlanSummary,
  ReviewSummary,
  ScholarshipType,
} from '@/types/dashboard'

export async function getAdminDashboardSummary(userId: string): Promise<AdminDashboardSummary | null> {
  const scope = await getAdminScope(userId)

  if (!scope) {
    return null
  }

  const studentWhere = scopeSchoolFilter(scope)
  const classWhere = scope.isSuperAdmin ? {} : { branch: { schoolId: scope.schoolId! } }
  const pendingWhere = pendingStudentWhere(scope)

  const [studentCount, classCount, activeEnrollmentCount, pendingCases] = await Promise.all([
    db.student.count({ where: studentWhere }),
    db.class.count({ where: classWhere }),
    db.classEnrollment.count({
      where: {
        status: ClassEnrollmentStatus.ACTIVE,
        ...(scope.isSuperAdmin ? {} : { student: { schoolId: scope.schoolId! } }),
      },
    }),
    (async () => {
      const [noPlan, noSchedule, justifications, oldestJustification] = await Promise.all([
        db.student.count({ where: { ...pendingWhere, planId: null } }),
        db.student.count({
          where: {
            ...pendingWhere,
            classEnrollments: { none: { status: ClassEnrollmentStatus.ACTIVE } },
          },
        }),
        db.absenceJustification.count({
          where: { ...justificationScopeWhere(scope), status: AbsenceJustificationStatus.PENDING },
        }),
        db.absenceJustification.findFirst({
          where: { ...justificationScopeWhere(scope), status: AbsenceJustificationStatus.PENDING },
          orderBy: [{ date: 'asc' }, { createdAt: 'asc' }],
          select: { classId: true, date: true },
        }),
      ])
      return {
        noPlan,
        noSchedule,
        justifications,
        oldestJustification: oldestJustification
          ? { classId: oldestJustification.classId, date: oldestJustification.date.toISOString().slice(0, 10) }
          : null,
      }
    })(),
  ])

  return { studentCount, classCount, activeEnrollmentCount, pendingCases }
}

export async function getAdminStudents(userId: string): Promise<AdminStudentSummary[] | null> {
  const scope = await getAdminScope(userId)

  if (!scope) {
    return null
  }

  const students = await db.student.findMany({
    where: scopeSchoolFilter(scope),
    orderBy: [{ lastName: 'asc' }, { firstName: 'asc' }],
    select: {
      id: true,
      firstName: true,
      lastName: true,
      gender: true,
      memberNumber: true,
      currentRank: true,
      status: true,
      excludeFromPendingCounts: true,
      schoolId: true,
      userId: true,
      email: true,
      registrationData: true,
      dateOfBirth: true,
      contactPhone: true,
      medicalInfo: true,
      emergencyContact: true,
      giSize: true,
      beltSize: true,
      branchId: true,
      invitationTokens: {
        where: { usedAt: null, expiresAt: { gt: new Date() } },
        orderBy: { createdAt: 'desc' },
        take: 1,
        select: { id: true },
      },
      branch: { select: { name: true } },
      plan: { select: { id: true, name: true } },
      scholarshipType: true,
      scholarshipNote: true,
      isCompetitor: true,
      classEnrollments: {
        where: { status: ClassEnrollmentStatus.ACTIVE },
        select: { class: { select: { id: true, name: true } } },
      },
      techniques: {
        select: {
          approved: true,
          inPractice: true,
          approvedAt: true,
          notes: true,
          technique: {
            select: {
              id: true,
              name: true,
              japaneseName: true,
              kanji: true,
              description: true,
              category: true,
              kihonCategory: true, kumiteCategory: true,
              order: true,
              difficulty: true,
              embusen: true,
              movementsCount: true,
              videoUrl: true,
              repetitionsCount: true,
              stance: true,
              level: true,
              kumiteType: true,
              distance: true,
              role: true,
              applicationType: true,
              originKataId: true,
              originKata: { select: { name: true } },
              beltRankKatas: { select: { beltRankId: true }, orderBy: [{ beltRank: { program: 'asc' } }, { beltRank: { order: 'asc' } }, { order: 'asc' }] },
            },
          },
        },
      },
      rankHistory: {
        orderBy: { promotedAt: 'desc' },
        take: 1,
        select: { promotedAt: true },
      },
      _count: {
        select: { documents: { where: { status: StudentDocumentStatus.PENDING } } },
      },
    },
  })

  const ranks = await db.beltRank.findMany({
    where: scope.isSuperAdmin ? {} : { OR: [{ schoolId: scope.schoolId! }, { schoolId: null }] },
    orderBy: [{ program: 'asc' }, { order: 'asc' }],
    select: { program: true, name: true, order: true, kyuDan: true, beltColor: true, beltSecondaryColor: true, schoolId: true },
  })

  const studentIds = students.map((student) => student.id)
  const attendanceCounts = studentIds.length
    ? await db.attendance.groupBy({
        by: ['studentId'],
        where: { studentId: { in: studentIds }, status: 'CONFIRMED' },
        _count: { _all: true },
      })
    : []
  const confirmedByStudent = new Map(attendanceCounts.map(({ studentId, _count }) => [studentId, _count._all]))

  const TARGET_ATTENDANCES = 30

  return students.map((student) => {
    const studentProgram = programForAge(ageFromDob(new Date(student.dateOfBirth)))
    const rankCandidates = ranks.filter((rank) => rank.name === student.currentRank)
    const currentBeltRank =
      rankCandidates.find((rank) => rank.program === studentProgram && rank.schoolId === student.schoolId) ??
      rankCandidates.find((rank) => rank.program === studentProgram) ??
      rankCandidates.find((rank) => rank.schoolId === student.schoolId) ??
      rankCandidates[0] ??
      null
    const nextBeltRank = currentBeltRank
      ? ranks.find((rank) => rank.program === currentBeltRank.program && rank.order === currentBeltRank.order + 1 && rank.schoolId === currentBeltRank.schoolId) ??
        ranks.find((rank) => rank.program === currentBeltRank.program && rank.order === currentBeltRank.order + 1 && rank.schoolId === null) ??
        null
      : null
    const confirmedCount = confirmedByStudent.get(student.id) ?? 0
    const guardianManaged = isManagedByGuardian(student.registrationData, student.email)

    return {
      id: student.id,
      firstName: student.firstName,
      lastName: student.lastName,
      gender: student.gender,
      memberNumber: student.memberNumber,
      currentRank: student.currentRank,
      kyuDan: currentBeltRank?.kyuDan ?? null,
      beltColor: currentBeltRank?.beltColor ?? null,
      beltSecondaryColor: currentBeltRank?.beltSecondaryColor ?? null,
      status: student.status,
      email: student.email,
      accountStatus: student.userId ? 'ACTIVO' : student.invitationTokens.length > 0 ? 'INVITADO' : 'SIN_CUENTA',
      branchName: student.branch.name,
      branchId: student.branchId,
      dateOfBirth: student.dateOfBirth.toISOString().slice(0, 10),
      contactPhone: student.contactPhone,
      medicalInfo: student.medicalInfo,
      emergencyContact: student.emergencyContact,
      giSize: student.giSize,
      beltSize: student.beltSize,
      guardianManaged,
      guardianName: guardianManaged ? readGuardianMetadata(student.registrationData).guardian?.name?.trim() || null : null,
      activeClassNames: student.classEnrollments.map(({ class: enrolledClass }) => enrolledClass.name),
      activeScheduleIds: student.classEnrollments.map(({ class: enrolledClass }) => enrolledClass.id),
      planId: student.plan?.id ?? null,
      planName: student.plan?.name ?? null,
      scholarshipType: student.scholarshipType as ScholarshipType,
      scholarshipNote: student.scholarshipNote,
      isCompetitor: student.isCompetitor,
      needsPlan: !student.plan?.id,
      needsSchedule: student.classEnrollments.length === 0,
      countsForPending: isPendingStudent({
        status: student.status,
        excludeFromPendingCounts: student.excludeFromPendingCounts,
      }),
      techniques: student.techniques.map(({ technique }) => techniqueWithRanks(technique)),
      studentCount: student.techniques.length,
      kataMasteredCount: student.techniques.filter(({ approved }) => approved).length,
      kataTotalCount: student.techniques.length,
      pendingDocumentCount: student._count.documents,
      attendancePercent: Math.min(100, Math.round((confirmedCount / TARGET_ATTENDANCES) * 100)),
      rankAwardedAt: student.rankHistory[0]?.promotedAt.toISOString() ?? null,
      nextRankName: nextBeltRank?.name ?? null,
      nextRankKyuDan: nextBeltRank?.kyuDan ?? null,
      nextRankBeltColor: nextBeltRank?.beltColor ?? null,
    }
  })
}

/**
 * Enrollment PENDING tiene dos fuentes que se muestran por separado:
 * - FORM: formulario de inscripción → "Inscripciones pendientes" (badge de Hoy).
 * - ASSISTANT: asistente del chat (clase de prueba, cotización) → "Clases de
 *   prueba y consultas". Son leads, no inscripciones.
 */
function pendingEnrollmentWhere(scope: AdminScope, origin?: EnrollmentOrigin) {
  return {
    ...scopeSchoolFilter(scope),
    status: EnrollmentStatus.PENDING,
    ...(origin ? { origin } : {}),
  }
}

/** Solo formulario de inscripción: lo que cuenta "Inscripciones pendientes". */
export async function getAdminPendingEnrollmentCount(userId: string): Promise<number> {
  const scope = await getAdminScope(userId)

  if (!scope) {
    return 0
  }

  return db.enrollment.count({
    where: pendingEnrollmentWhere(scope, EnrollmentOrigin.FORM),
  })
}

/** Solo asistente: clases de prueba y cotizaciones pendientes. */
export async function getAdminPendingLeadCount(userId: string): Promise<number> {
  const scope = await getAdminScope(userId)

  if (!scope) {
    return 0
  }

  return db.enrollment.count({
    where: pendingEnrollmentWhere(scope, EnrollmentOrigin.ASSISTANT),
  })
}

export async function getAdminPendingDocumentCount(userId: string): Promise<number> {
  const scope = await getAdminScope(userId)

  if (!scope) {
    return 0
  }

  return db.studentDocument.count({
    where: {
      status: StudentDocumentStatus.PENDING,
      student: scope.isSuperAdmin
        ? { status: StudentStatus.ACTIVE }
        : { schoolId: scope.schoolId!, status: StudentStatus.ACTIVE },
    },
  })
}

export async function getAdminNewStudentCount(userId: string): Promise<number> {
  const scope = await getAdminScope(userId)

  if (!scope) {
    return 0
  }

  const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000)

  return db.student.count({
    where: {
      ...scopeSchoolFilter(scope),
      createdAt: { gte: sevenDaysAgo },
    },
  })
}

export async function getAdminEnrollments(userId: string): Promise<AdminEnrollmentSummary[] | null> {
  const scope = await getAdminScope(userId)

  if (!scope) {
    return null
  }

  const enrollments = await db.enrollment.findMany({
    where: pendingEnrollmentWhere(scope),
    orderBy: { createdAt: 'desc' },
    select: {
      id: true,
      origin: true,
      applicantName: true,
      contactEmail: true,
      contactPhone: true,
      interest: true,
      schedule: true,
      quote: true,
      notes: true,
      status: true,
      createdAt: true,
	  applicants: { where: { studentId: null }, select: { id: true, name: true, dateOfBirth: true, profileData: true } },
    },
  })

  return enrollments.map((enrollment) => ({
    ...enrollment,
    createdAt: enrollment.createdAt.toISOString(),
    applicants: enrollment.applicants.map((applicant) => ({ ...applicant, dateOfBirth: applicant.dateOfBirth.toISOString(), profileData: applicant.profileData as Record<string, unknown> | null })),
  }))
}

export async function getAdminBeltRanks(userId: string): Promise<AdminBeltRankSummary[] | null> {
  const scope = await getAdminScope(userId)

  if (!scope) {
    return null
  }

  const { ranks } = await getCurriculumForSchool(scope.isSuperAdmin ? null : scope.schoolId)
  return ranks
}

export async function getAdminCurriculum(userId: string): Promise<AdminCurriculumData | null> {
  const scope = await getAdminScope(userId)

  if (!scope) {
    return null
  }

  return getCurriculumForSchool(scope.isSuperAdmin ? null : scope.schoolId)
}

export async function getAdminStudentDetail(userId: string, studentId: string): Promise<AdminStudentDetail | null> {
  const scope = await getAdminScope(userId)

  if (!scope) {
    return null
  }

  const student = await db.student.findFirst({
    where: {
      id: studentId,
      ...(scopeSchoolFilter(scope)),
    },
    select: {
      id: true,
      firstName: true,
      lastName: true,
      gender: true,
      memberNumber: true,
      currentRank: true,
      currentRankId: true,
      status: true,
      schoolId: true,
      userId: true,
      email: true,
      contactPhone: true,
      registrationData: true,
      dateOfBirth: true,
      enrollmentDate: true,
      medicalInfo: true,
      emergencyContact: true,
      giSize: true,
      beltSize: true,
      invitationTokens: {
        where: { usedAt: null, expiresAt: { gt: new Date() } },
        orderBy: { createdAt: 'desc' },
        take: 1,
        select: { id: true },
      },
      branch: { select: { name: true } },
      plan: {
        select: {
          id: true,
          name: true,
          monthlyHours: true,
          isUnlimited: true,
        },
      },
      planStartDate: true,
      scholarshipType: true,
      scholarshipNote: true,
      isCompetitor: true,
      classEnrollments: {
        where: { status: ClassEnrollmentStatus.ACTIVE },
        select: { class: { select: { id: true, name: true } } },
      },
documents: {
	    orderBy: { uploadedAt: 'desc' },
	    select: { id: true, type: true, status: true, fileName: true, storageKey: true, mimeType: true, fileSize: true, reviewNotes: true, uploadedAt: true },
	    },
      enrollments: {
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          origin: true,
          status: true,
          applicantName: true,
          createdAt: true,
          registrationData: true,
          applicants: { select: { id: true, name: true, dateOfBirth: true, profileData: true, studentId: true } },
        },
      },
      techniques: {
        select: {
          id: true,
          approved: true,
          approvedAt: true,
          inPractice: true,
          practiceHours: true,
          practiceRepetitions: true,
          notes: true,
          practiceLogs: {
            orderBy: { date: 'desc' },
            select: { id: true, date: true, repetitions: true, place: true, notes: true },
          },
          technique: {
            select: {
              id: true,
              name: true,
              japaneseName: true,
              kanji: true,
              description: true,
              category: true,
              kihonCategory: true, kumiteCategory: true,
              order: true,
              difficulty: true,
              embusen: true,
              movementsCount: true,
              videoUrl: true,
              repetitionsCount: true,
              stance: true,
              level: true,
              kumiteType: true,
              distance: true,
              role: true,
              applicationType: true,
              originKataId: true,
              originKata: { select: { name: true } },
              beltRankKatas: { select: { beltRankId: true }, orderBy: [{ beltRank: { program: 'asc' } }, { beltRank: { order: 'asc' } }, { order: 'asc' }] },
            },
          },
        },
      },
      _count: {
        select: {
          attendances: { where: { status: 'CONFIRMED' } },
        },
      },
      attendances: {
        orderBy: { date: 'desc' },
        take: 200,
        select: {
          id: true,
          date: true,
          present: true,
          hoursTrained: true,
          sessionType: true,
          status: true,
          notes: true,
          class: { select: { name: true } },
          confirmedBy: { select: { name: true } },
        },
      },
      rankHistory: {
        orderBy: { promotedAt: 'desc' },
        select: {
          id: true,
          promotedAt: true,
          examinerName: true,
          notes: true,
          beltRank: { select: { name: true, order: true } },
          promoter: { select: { name: true } },
        },
      },
    },
  })

  if (!student) {
    return null
  }

  const ranks = await db.beltRank.findMany({
    where: { OR: [{ schoolId: student.schoolId }, { schoolId: null }] },
    orderBy: [{ program: 'asc' }, { order: 'asc' }],
    select: {
      id: true,
      program: true,
      name: true,
      order: true,
      kyuDan: true,
      japaneseName: true,
      kanji: true,
      beltColor: true,
      beltSecondaryColor: true,
      isMaximumRank: true,
      minMonths: true,
      maxMonths: true,
      minAttendancePercent: true,
      estimatedDurationMonths: true,
      description: true,
      examDay: true,
      schoolId: true,
      katas: { orderBy: { order: 'asc' }, select: { kata: { select: { id: true, name: true, japaneseName: true, kanji: true, description: true, category: true, kihonCategory: true, kumiteCategory: true, order: true, difficulty: true, embusen: true, movementsCount: true, videoUrl: true, repetitionsCount: true, stance: true, level: true, kumiteType: true, distance: true, role: true, applicationType: true, originKataId: true, originKata: { select: { name: true } }, beltRankKatas: { select: { beltRankId: true }, orderBy: [{ beltRank: { program: 'asc' } }, { beltRank: { order: 'asc' } }, { order: 'asc' }] } } } } },
      _count: { select: { katas: true } },
    },
  })

  // Catálogo completo de la escuela (todas las categorías), para poder asignar
  // cualquier técnica al expediente del alumno, no solo las enlazadas a grados.
  const catalogTechniques = await db.technique.findMany({
    where: { OR: [{ schoolId: student.schoolId }, { schoolId: null }] },
    orderBy: [{ order: 'asc' }, { name: 'asc' }],
    select: {
      id: true,
      name: true,
      japaneseName: true,
      kanji: true,
      description: true,
      category: true,
      kihonCategory: true,
      kumiteCategory: true,
      order: true,
      difficulty: true,
      embusen: true,
      movementsCount: true,
      videoUrl: true,
      repetitionsCount: true,
      stance: true,
      level: true,
      kumiteType: true,
      distance: true,
      role: true,
      applicationType: true,
      originKataId: true,
      originKata: { select: { name: true } },
      beltRankKatas: { select: { beltRankId: true }, orderBy: [{ beltRank: { program: 'asc' } }, { beltRank: { order: 'asc' } }, { order: 'asc' }] },
    },
  })

  const studentProgram = student.dateOfBirth
    ? programForAge(ageFromDob(new Date(student.dateOfBirth)))
    : 'ADULT'
  // Prefiere el grado del mismo programa del alumno: hay nombres repetidos entre
  // programas (p. ej. "Amarillo" existe en ADULT y YOUTH). Sin este filtro el admin
  // tomaba el de ADULT para un niño y calculaba un "siguiente cinturón" distinto al
  // que ve el alumno en su dashboard y el instructor en su panel.
  const currentRankRow =
    pickStudentRank(ranks, {
      currentRank: student.currentRank,
      currentRankId: student.currentRankId,
      studentProgram,
      schoolId: student.schoolId,
    }) ??
    ranks.find(({ program, order }) => program === studentProgram && order === 1) ??
    null
  const currentRankOrder = currentRankRow?.order ?? null
  const program = currentRankRow?.program ?? studentProgram
  const nextBeltRank =
    currentRankOrder !== null
      ? ranks.find(({ program: rankProgram, order }) => rankProgram === program && order === currentRankOrder + 1)
      : null
  const TARGET_ATTENDANCES = 30
  const attendedCount = student._count.attendances

  const documents = await Promise.all(
    student.documents.map(async ({ storageKey, ...document }) => {
      let url: string | null = null
      if (document.mimeType.startsWith('image/')) {
        try {
          url = await createPrivateDocumentUrl(storageKey, 600)
        } catch (error) {
          console.error('Error generando URL firmada para documento:', document.id, error)
        }
      }
      return { ...document, uploadedAt: document.uploadedAt.toISOString(), url }
    }),
  )

  const guardianManaged = isManagedByGuardian(student.registrationData, student.email)

  return {
    id: student.id,
    firstName: student.firstName,
    lastName: student.lastName,
    gender: student.gender,
    memberNumber: student.memberNumber,
    currentRank: student.currentRank,
    currentRankOrder,
    status: student.status,
    branchName: student.branch.name,
    email: student.email,
    accountStatus: student.userId ? 'ACTIVO' : student.invitationTokens.length > 0 ? 'INVITADO' : 'SIN_CUENTA',
    contactPhone: student.contactPhone,
    dateOfBirth: student.dateOfBirth?.toISOString() ?? null,
    enrollmentDate: student.enrollmentDate?.toISOString() ?? null,
    medicalInfo: student.medicalInfo,
    emergencyContact: student.emergencyContact,
    giSize: student.giSize,
    beltSize: student.beltSize,
    guardianManaged,
    guardianName: guardianManaged ? readGuardianMetadata(student.registrationData).guardian?.name?.trim() || null : null,
    documents,
    availableRanks: ranks.filter((rank) => rank.program === program).map((rank) => ({
      id: rank.id,
      program: rank.program,
      name: rank.name,
      order: rank.order,
      kyuDan: rank.kyuDan,
      japaneseName: rank.japaneseName,
      kanji: rank.kanji,
      beltColor: rank.beltColor,
      beltSecondaryColor: rank.beltSecondaryColor,
      isMaximumRank: rank.isMaximumRank,
      minMonths: rank.minMonths,
      maxMonths: rank.maxMonths,
      minAttendancePercent: rank.minAttendancePercent,
      estimatedDurationMonths: rank.estimatedDurationMonths,
      description: rank.description,
      examDay: rank.examDay,
      techniqueCount: rank._count.katas,
      studentCount: 0,
techniques: rank.katas.map(({ kata }) => techniqueWithRanks(kata)),
    })),
    rankHistory: student.rankHistory.map((entry) => ({
      id: entry.id,
      rankName: entry.beltRank.name,
      rankOrder: entry.beltRank.order,
      promotedAt: entry.promotedAt.toISOString(),
      promoterName: entry.promoter?.name ?? null,
      examinerName: entry.examinerName,
      notes: entry.notes,
    })),
    techniques: student.techniques.map((entry) => ({
      id: entry.id,
      status: entry.approved ? 'APPROVED' as const : entry.inPractice ? 'IN_PROGRESS' as const : 'PENDING' as const,
      approved: entry.approved,
      approvedAt: entry.approvedAt?.toISOString() ?? null,
      inPractice: entry.inPractice,
      practiceHours: entry.practiceHours,
      practiceRepetitions: entry.practiceRepetitions,
      notes: entry.notes,
      technique: techniqueWithRanks(entry.technique),
      practiceLogs: entry.practiceLogs.map((log) => ({
        id: log.id,
        date: log.date.toISOString(),
        repetitions: log.repetitions,
        place: log.place,
        notes: log.notes,
      })),
    })),
    attendanceHistory: student.attendances.map((entry) => ({
      id: entry.id,
      date: entry.date.toISOString(),
      present: entry.present,
      hoursTrained: entry.hoursTrained,
      sessionType: entry.sessionType,
      status: entry.status,
      className: entry.class?.name ?? null,
      confirmedByName: entry.confirmedBy?.name ?? null,
      notes: entry.notes,
    })),
    catalogTechniques: catalogTechniques.map(techniqueWithRanks),
    rankAwardedAt: student.rankHistory[0]?.promotedAt.toISOString() ?? null,
    attendancePercent: Math.min(100, Math.round((attendedCount / TARGET_ATTENDANCES) * 100)),
    attendedCount,
    targetAttendances: TARGET_ATTENDANCES,
    nextRankName: nextBeltRank?.name ?? null,
    nextRankKyuDan: nextBeltRank?.kyuDan ?? null,
    nextRankBeltColor: nextBeltRank?.beltColor ?? null,
    nextRankRequiredKatas: nextBeltRank?._count.katas ?? 0,
    planId: student.plan?.id ?? null,
    planName: student.plan?.name ?? null,
    planMonthlyHours: student.plan?.monthlyHours ?? null,
    isUnlimitedPlan: student.plan?.isUnlimited ?? false,
    planStartDate: student.planStartDate?.toISOString() ?? null,
    scholarshipType: student.scholarshipType as ScholarshipType,
    scholarshipNote: student.scholarshipNote,
    isCompetitor: student.isCompetitor,
    activeScheduleIds: student.classEnrollments.map(({ class: enrolledClass }) => enrolledClass.id),
    activeScheduleNames: student.classEnrollments.map(({ class: enrolledClass }) => enrolledClass.name),
    registration: buildStudentRegistrationView({
      registrationData: student.registrationData,
      enrollments: student.enrollments,
    }),
  }
}

export async function getAdminAttendanceBoard(userId: string): Promise<InstructorAttendanceBoardData | null> {
  const scope = await getAdminScope(userId)

  if (!scope) {
    return null
  }

  const attendances = await db.attendance.findMany({
    where: scope.isSuperAdmin ? {} : { student: { schoolId: scope.schoolId! } },
    orderBy: { date: 'desc' },
    take: 200,
    include: {
      student: { select: { id: true, firstName: true, lastName: true } },
      confirmedBy: { select: { name: true } },
      practiceLogs: {
        select: {
          id: true,
          techniqueId: true,
          repetitions: true,
          place: true,
          studentTechnique: { select: { technique: { select: { id: true, name: true } } } },
          technique: { select: { id: true, name: true } },
        },
      },
    },
  })

  const records: AttendanceRecord[] = attendances.map((attendance) => ({
    id: attendance.id,
    studentId: attendance.student.id,
    studentName: `${attendance.student.firstName} ${attendance.student.lastName}`,
    date: attendance.date.toISOString(),
    hoursTrained: attendance.hoursTrained,
    sessionType: attendance.sessionType,
    status: attendance.status,
    present: attendance.present,
    confirmedByName: attendance.confirmedBy?.name ?? null,
    notes: attendance.notes,
    punchedAt: attendance.punchedAt.toISOString(),
    practiceLogs: attendance.practiceLogs.map((log) => ({
      id: log.id,
      techniqueId: log.studentTechnique?.technique.id ?? log.technique?.id ?? log.techniqueId ?? null,
      techniqueName: log.studentTechnique?.technique.name ?? log.technique?.name ?? 'Técnica',
      repetitions: log.repetitions,
      place: log.place,
    })),
  }))

  const availableDates = [...new Set(records.map(({ date }) => date.slice(0, 10)))].sort().reverse()

  return {
    pendingCount: records.filter(({ status }) => status === 'PENDING').length,
    confirmedCount: records.filter(({ status }) => status === 'CONFIRMED').length,
    totalHours: Number(records.filter(({ status }) => status === 'CONFIRMED').reduce((sum, { hoursTrained }) => sum + hoursTrained, 0).toFixed(1)),
    instructorName: 'Administración',
    records,
    availableDates,
  }
}

export async function getAdminAttendanceRoster(
  userId: string,
  classId: string,
  date: string,
): Promise<AdminExpectedAttendanceRoster | null> {
  const scope = await getAdminScope(userId)

  if (!scope) {
    return null
  }

  const sessionDate = new Date(`${date}T00:00:00.000Z`)
  const dayAfter = new Date(sessionDate.getTime() + 86_400_000)

  const scheduledClass = await db.class.findFirst({
    where: {
      id: classId,
      active: true,
      ...(scope.isSuperAdmin ? {} : { branch: { schoolId: scope.schoolId! } }),
    },
    select: {
      id: true,
      name: true,
      dayOfWeek: true,
      branch: { select: { name: true } },
      instructor: { select: { id: true, name: true, email: true } },
      enrollments: {
        where: { status: ClassEnrollmentStatus.ACTIVE, student: { status: StudentStatus.ACTIVE } },
        orderBy: { student: { lastName: 'asc' } },
        select: {
          student: {
            select: {
              id: true,
              firstName: true,
              lastName: true,
              currentRank: true,
              userId: true,
              user: { select: { roles: true } },
            },
          },
        },
      },
    },
  })

  if (!scheduledClass) {
    return null
  }

  // El instructor a cargo puede tener además expediente de alumno e inscripción activa
  // en la clase. Se muestra aparte y no entra en la lista de alumnos del pase de lista.
  const instructorUserId = scheduledClass.instructor?.id ?? null
  const instructorEnrollment = instructorUserId
    ? scheduledClass.enrollments.find(({ student }) => student.userId === instructorUserId) ?? null
    : null
  const instructor: AdminExpectedAttendanceInstructor | null = scheduledClass.instructor
    ? {
        id: scheduledClass.instructor.id,
        name: scheduledClass.instructor.name?.trim() || scheduledClass.instructor.email,
        isEnrolled: Boolean(instructorEnrollment),
        currentRank: instructorEnrollment?.student.currentRank ?? null,
      }
    : null

  // Un inscrito cuya cuenta tiene rol INSTRUCTOR (p. ej. un sensei que también entrena)
  // se muestra aparte y no cuenta como alumno. El instructor a cargo ya se muestra en el
  // encabezado, así que no se duplica aquí.
  const enrolledPersonIsInstructor = (enrollment: (typeof scheduledClass.enrollments)[number]) => {
    const { student } = enrollment
    if (student.userId === instructorUserId) return false
    return student.user?.roles.includes('INSTRUCTOR') ?? false
  }

  const staff: AdminExpectedAttendanceStaff[] = scheduledClass.enrollments
    .filter(enrolledPersonIsInstructor)
    .map(({ student }) => ({
      id: student.id,
      name: `${student.firstName} ${student.lastName}`.trim(),
      currentRank: student.currentRank,
    }))

  const studentEnrollments = scheduledClass.enrollments.filter((enrollment) => (
    enrollment.student.userId !== instructorUserId && !enrolledPersonIsInstructor(enrollment)
  ))

  const enrolledStudentIds = studentEnrollments.map(({ student }) => student.id)
  const enrolledStudentIdSet = new Set(enrolledStudentIds)

  const [classSession, punches, justifications] = await Promise.all([
    db.classSession.findUnique({
      where: { classId_date: { classId, date: sessionDate } },
      select: {
        takenAt: true,
        takenBy: { select: { name: true } },
        attendances: {
          select: { studentId: true, present: true, status: true, hoursTrained: true, notes: true, isOutOfSchedule: true },
        },
      },
    }),
    db.attendance.findMany({
      where: {
        studentId: { in: enrolledStudentIds },
        sessionId: null,
        date: { gte: sessionDate, lt: dayAfter },
      },
      select: { studentId: true, present: true, status: true, hoursTrained: true, notes: true, isOutOfSchedule: true },
    }),
    db.absenceJustification.findMany({
      where: justificationScopeWhere(scope, { classId, date: sessionDate }),
      select: {
        id: true,
        studentId: true,
        reason: true,
        status: true,
        reviewedAt: true,
        reviewedBy: { select: { name: true } },
      },
    }),
  ])

  const rosterByStudent = new Map((classSession?.attendances ?? []).map((attendance) => [attendance.studentId, attendance]))
  const punchByStudent = new Map(punches.map((attendance) => [attendance.studentId, attendance]))
  const justificationByStudent = new Map(justifications.map((justification) => [justification.studentId, justification]))

  function justificationFor(studentId: string) {
    const justification = justificationByStudent.get(studentId)
    if (!justification) return null
    return {
      id: justification.id,
      reason: justification.reason,
      status: justification.status,
      reviewedByName: justification.reviewedBy?.name ?? null,
      reviewedAt: justification.reviewedAt?.toISOString() ?? null,
    }
  }

  const students: AdminExpectedAttendanceStudent[] = studentEnrollments.map(({ student }) => {
    const base = {
      id: student.id,
      firstName: student.firstName,
      lastName: student.lastName,
      currentRank: student.currentRank,
    }
    const roster = rosterByStudent.get(student.id)
    if (roster) {
      return {
        ...base,
        state: roster.present ? 'PRESENT' : 'ABSENT',
        status: roster.status,
        hoursTrained: roster.hoursTrained,
        notes: roster.notes,
        outOfSchedule: roster.isOutOfSchedule,
        justification: justificationFor(student.id),
      }
    }

    const punch = punchByStudent.get(student.id)
    if (punch) {
      return {
        ...base,
        state: punch.present ? 'PUNCH' : 'ABSENT',
        status: punch.status,
        hoursTrained: punch.hoursTrained,
        notes: punch.notes,
        outOfSchedule: punch.isOutOfSchedule,
        justification: justificationFor(student.id),
      }
    }

    return {
      ...base,
      state: 'NONE',
      status: null,
      hoursTrained: 0,
      notes: null,
      outOfSchedule: false,
      justification: justificationFor(student.id),
    }
  })

  const registered = students.filter((student) => student.state !== 'NONE').length
  const present = students.filter((student) => student.state === 'PRESENT' || student.state === 'PUNCH').length
  const absent = students.filter((student) => student.state === 'ABSENT').length
  const unmergedPunches = punches.filter((punch) => !rosterByStudent.has(punch.studentId)).length
  const auditedStudentRecords = (classSession?.attendances ?? []).filter((attendance) => enrolledStudentIdSet.has(attendance.studentId)).length
  const audited = auditedStudentRecords + unmergedPunches

  return {
    classId: scheduledClass.id,
    className: scheduledClass.name,
    branchName: scheduledClass.branch.name,
    date,
    dayMatches: scheduledClass.dayOfWeek === sessionDate.getUTCDay(),
    classDayOfWeek: scheduledClass.dayOfWeek,
    passTaken: Boolean(classSession?.takenAt),
    passTakenAt: classSession?.takenAt?.toISOString() ?? null,
    passTakenByName: classSession?.takenBy?.name ?? null,
    instructor,
    staff,
    students,
    summary: {
      audited,
      expected: students.length,
      registered,
      present,
      absent,
      noRecord: students.length - registered,
      justificationsPending: justifications.filter((justification) => justification.status === 'PENDING').length,
    },
  }
}

export async function getAdminUpcomingBirthdays(userId: string): Promise<DashboardBirthday[] | null> {
  const scope = await getAdminScope(userId)

  if (!scope) {
    return null
  }

  const students = await db.student.findMany({
    where: {
      ...(scopeSchoolFilter(scope)),
      status: StudentStatus.ACTIVE,
    },
    select: { id: true, firstName: true, lastName: true, dateOfBirth: true, currentRank: true },
  })

  const ranks = await db.beltRank.findMany({ select: { name: true, kyuDan: true } })
  const rankByName = new Map(ranks.map((rank) => [rank.name, rank]))

  return computeBirthdays(
    students.map((student) => {
      const rank = rankByName.get(student.currentRank ?? '')
      return {
        id: student.id,
        name: `${student.firstName} ${student.lastName}`,
        role: 'student' as const,
        birthDate: student.dateOfBirth,
        detail: rank ? `${rank.name} (${rank.kyuDan ?? ''})`.trim() : 'Alumno',
      }
    }),
  )
}

export async function getAdminPlans(userId: string): Promise<PlanSummary[] | null> {
  const scope = await getAdminScope(userId)

  if (!scope) {
    return null
  }

  const plans = await db.plan.findMany({
    where: scope.isSuperAdmin ? {} : { schoolId: scope.schoolId },
    orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
    select: {
      id: true,
      name: true,
      description: true,
      monthlyHours: true,
      price: true,
      isUnlimited: true,
      active: true,
      sortOrder: true,
      _count: { select: { students: true } },
    },
  })

  return plans.map(({ _count, price, ...plan }) => ({
    ...plan,
    price: price?.toNumber() ?? null,
    studentCount: _count.students,
  }))
}

export async function getAdminReviews(userId: string): Promise<ReviewSummary[] | null> {
  const scope = await getAdminScope(userId)

  if (!scope) {
    return null
  }

  const reviews = await db.review.findMany({
    where: scope.isSuperAdmin ? {} : { schoolId: scope.schoolId },
    orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
  })

  return reviews.map((review) => ({
    id: review.id,
    authorName: review.authorName,
    relationship: review.relationship,
    email: review.email,
    rating: review.rating,
    message: review.message,
    status: review.status,
    createdAt: review.createdAt.toISOString(),
    approvedAt: review.approvedAt?.toISOString() ?? null,
  }))
}

export async function getAdminInstructors(userId: string): Promise<AdminInstructor[] | null> {
  const scope = await getAdminScope(userId)

  if (!scope) {
    return null
  }

  const instructors = await db.user.findMany({
    where: {
      roles: { has: 'INSTRUCTOR' },
      ...(scope.isSuperAdmin ? {} : { OR: [{ schoolId: scope.schoolId! }, { schoolId: null }] }),
    },
    orderBy: [{ name: 'asc' }],
    select: { id: true, name: true, email: true },
  })

  return instructors.map((instructor) => ({
    id: instructor.id,
    name: instructor.name ?? instructor.email,
  }))
}

export async function getAdminInstructorCandidates(userId: string): Promise<AdminInstructorCandidate[] | null> {
  const scope = await getAdminScope(userId)

  if (!scope) {
    return null
  }

  const students = await db.student.findMany({
    where: {
      ...scopeSchoolFilter(scope),
      userId: { not: null },
      status: StudentStatus.ACTIVE,
    },
    orderBy: [{ lastName: 'asc' }, { firstName: 'asc' }],
    select: {
      id: true,
      firstName: true,
      lastName: true,
      memberNumber: true,
      currentRank: true,
      user: { select: { id: true, email: true, roles: true } },
    },
  })

  return students
    .filter((student) => student.user !== null)
    .map((student) => ({
      studentId: student.id,
      userId: student.user!.id,
      name: `${student.firstName} ${student.lastName}`.trim(),
      email: student.user!.email,
      memberNumber: student.memberNumber,
      currentRank: student.currentRank,
      isInstructor: student.user!.roles.includes('INSTRUCTOR'),
    }))
}

export async function getAdminSchedules(userId: string): Promise<AdminScheduleSummary[] | null> {
  const scope = await getAdminScope(userId)

  if (!scope) {
    return null
  }

  const classes = await db.class.findMany({
    where: scope.isSuperAdmin ? {} : { branch: { schoolId: scope.schoolId! } },
    orderBy: [{ dayOfWeek: 'asc' }, { startTime: 'asc' }],
    select: {
      id: true,
      name: true,
      description: true,
      audience: true,
      active: true,
      dayOfWeek: true,
      startTime: true,
      endTime: true,
      branch: { select: { id: true, name: true } },
      instructor: { select: { id: true, name: true } },
      _count: { select: { enrollments: { where: { status: ClassEnrollmentStatus.ACTIVE } } } },
      enrollments: { where: { status: ClassEnrollmentStatus.ACTIVE }, select: { studentId: true } },
    },
  })

  return classes.map(({ branch, instructor, _count, enrollments, startTime, endTime, ...scheduledClass }) => ({
    ...scheduledClass,
    startTime: formatTime(startTime),
    endTime: formatTime(endTime),
    branchId: branch.id,
    branchName: branch.name,
    instructorId: instructor?.id ?? null,
    instructorName: instructor?.name ?? null,
    activeStudentCount: _count.enrollments,
    enrolledStudentIds: enrollments.map(({ studentId }) => studentId),
  }))
}

export async function getAdminBalanceReport(userId: string): Promise<AdminBalanceRow[] | null> {
  const scope = await getAdminScope(userId)

  if (!scope) {
    return null
  }

  const { start, end } = santoDomingoMonthRange()

  const students = await db.student.findMany({
    where: {
      ...scopeSchoolFilter(scope),
      status: StudentStatus.ACTIVE,
    },
    orderBy: [{ lastName: 'asc' }, { firstName: 'asc' }],
    select: {
      id: true,
      firstName: true,
      lastName: true,
      memberNumber: true,
      currentRank: true,
      scholarshipType: true,
      isCompetitor: true,
      plan: {
        select: {
          id: true,
          name: true,
          monthlyHours: true,
          isUnlimited: true,
        },
      },
      attendances: {
        where: { date: { gte: start, lt: end } },
        select: { present: true, status: true, hoursTrained: true, isOutOfSchedule: true },
      },
    },
  })

  return students.map((student) => {
    const confirmedHours = student.attendances
      .filter((attendance) => attendance.present && attendance.status === 'CONFIRMED')
      .reduce((sum, attendance) => sum + attendance.hoursTrained, 0)
    const balance = computeBalance({
      confirmedHours,
      planMonthlyHours: student.plan?.monthlyHours ?? null,
      isUnlimited: student.plan?.isUnlimited ?? false,
      scholarshipType: student.scholarshipType,
      isCompetitor: student.isCompetitor,
    })

    return {
      studentId: student.id,
      studentName: `${student.firstName} ${student.lastName}`,
      memberNumber: student.memberNumber,
      currentRank: student.currentRank,
      planId: student.plan?.id ?? null,
      planName: student.plan?.name ?? null,
      planMonthlyHours: student.plan?.monthlyHours ?? null,
      isUnlimited: student.plan?.isUnlimited ?? false,
      scholarshipType: student.scholarshipType as ScholarshipType,
      isCompetitor: student.isCompetitor,
      confirmedHours: Number(confirmedHours.toFixed(2)),
      balanceDiff: balance.diff,
      balanceLevel: balance.level,
      balanceAlert: balance.alert,
      balanceMessage: balance.message,
      outOfScheduleCount: student.attendances.filter((attendance) => attendance.isOutOfSchedule && attendance.status === 'CONFIRMED').length,
    }
  })
}