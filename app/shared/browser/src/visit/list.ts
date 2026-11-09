import type {
  PatientData,
  ReportData,
  TemplateData,
  VisitData,
  VisitListData,
  VisitListFilters,
} from "shared-types";

/**
 * The dashboard's visit list: each visit with its patient, template and
 * report, filtered by date range, template and patient search. Shared by
 * the local and the server-backed visit repositories.
 */
export function buildVisitList(
  data: {
    visits: VisitData[];
    patients: PatientData[];
    reports: ReportData[];
    templates: TemplateData[];
  },
  filters?: VisitListFilters,
): VisitListData {
  const { visits, patients, reports, templates } = data;
  const getPatientInfo = (
    patientId: string,
  ): VisitListData[number]["patientInfo"] => {
    const patient = patients.find((p) => p.id === patientId);
    if (!patient) throw new Error(`Patient with ID ${patientId} not found`);
    return {
      id: patient.id,
      firstName: patient.name,
      lastName: patient.surname,
      email: patient.email,
      fiscalCode: patient.fiscalCode ?? null,
    };
  };

  const getReportInfo = (
    visitId: string,
  ): VisitListData[number]["reportInfo"] => {
    const report = reports.find((r) => r.visitId === visitId);
    if (report) {
      return {
        id: report.id,
      };
    }
  };

  const getTemplateInfo = (
    templateId: string,
  ): VisitListData[number]["templateInfo"] => {
    const template = templates.find((t) => t.id === templateId);
    if (!template) {
      throw new Error(`Template with ID ${templateId} not found`);
    }
    return {
      id: template.id,
      name: template.name,
    };
  };

  const result: VisitListData = visits.map((visit) => ({
    id: visit.id,
    createdAt: visit.createdAt,
    updatedAt: visit.updatedAt,
    patientInfo: getPatientInfo(visit.patientId),
    templateInfo: getTemplateInfo(visit.templateId),
    reportInfo: getReportInfo(visit.id),
  }));

  if (!filters) {
    return result;
  }

  const matchesTemplateId = (
    data: VisitListData[number],
    filters: VisitListFilters,
  ) => {
    if (!filters.templateId) return true;
    return data.templateInfo.id === filters.templateId;
  };

  const matchesDateRange = (
    data: VisitListData[number],
    filters: VisitListFilters,
  ) => {
    const visitDate = new Date(data.createdAt);
    const { dateFrom: from, dateTo: to } = filters;
    if (from) {
      const fromDate = new Date(from);
      if (visitDate < fromDate) return false;
    }
    if (to) {
      const toDate = new Date(to);
      if (visitDate > toDate) return false;
    }
    return true;
  };

  const matchesSearch = (
    data: VisitListData[number],
    filters: VisitListFilters,
  ) => {
    if (!filters?.search) return true;
    const lowerSearch = filters.search.toLowerCase();
    const { firstName, lastName, email, fiscalCode } = data.patientInfo;
    return (
      firstName.toLowerCase().includes(lowerSearch) ||
      lastName.toLowerCase().includes(lowerSearch) ||
      email.toLowerCase().includes(lowerSearch) ||
      (fiscalCode?.toLowerCase().includes(lowerSearch) ?? false)
    );
  };

  const filtered = result.filter((visit) => {
    return (
      matchesDateRange(visit, filters) &&
      matchesTemplateId(visit, filters) &&
      matchesSearch(visit, filters)
    );
  });

  return filtered;
}
