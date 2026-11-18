import type { ElectronAPI } from "@electron-toolkit/preload";

export interface ITranscriptionProvider {
  init(): Promise<void>;
  stop(): Promise<void>;

  sendAudioChunk(base64: string, mime: string): void;

  onStart(callback: () => void): () => void;
  onChunk(callback: (chunk: string) => void): () => void;
  onError(callback: (error: Error) => void): () => void;
  onComplete(callback: (fullText: string) => void): () => void;
}

export interface ITranscriptionProcessor {
  process(input: {
    transcription: string;
    doctorNotes: string;
    skipStructuredData?: boolean;
  }): Promise<any>;
  reprocess(
    transcription: string,
    originalSummary?: string | null,
    domInfo?: any | null,
  ): Promise<any>;
  summarize(input: {
    transcription: string;
    doctorNotes?: string;
  }): Promise<any>;
}

export interface ITranscriptionService {
  start(): Promise<void>;
  stop(): void;

  sendAudioChunk(base64: string, mime: string): void;

  onStart(callback: () => void): () => void;
  onChunk(callback: (chunk: string) => void): () => void;
  onError(callback: (error: Error) => void): () => void;
  onComplete(callback: (fullText: string) => void): () => void;

  getTranscription(): string;
  getStatus(): { isTranscribing: boolean; error: string | null };
  processTranscription(input: {
    visitId: string;
    transcription: string;
    doctorNotes: string;
    customTemplate?: any[];
  }): Promise<any>;
}

export type AudioData = Buffer | ArrayBuffer | Blob | Uint8Array;

export interface IAudioRepository {
  getFromFile(filePath: string): Promise<AudioData>;
  saveToFile(data: AudioData): Promise<string>;
  deleteFile(filePath: string): Promise<void>;
}

export interface IAudioProvider {
  startRecording(): Promise<void>;
  stopRecording(): Promise<Buffer>;
  getRecording(): Promise<Buffer>;
  pauseRecording(): Promise<void>;
  resumeRecording(): Promise<void>;

  onRecordedChunk(callback: (chunk: string, mime: string) => void): () => void;
  onRecordingStart(callback: () => void): () => void;
  onRecordingStop(callback: () => void): () => void;
  onRecordingPause(callback: () => void): () => void;
  onRecordingResume(callback: () => void): () => void;

  startByteStream(): ReadableStream<Float32Array>;
  stopByteStream(): void;
}

export interface IAudioProcessor {
  processAudio(input: { audio: AudioData; notes: string }): Promise<string>;
}

export interface IAudioService {
  startRecording(): Promise<void>;
  stopRecording(): Promise<AudioData>;
  pauseRecording(): Promise<void>;
  resumeRecording(): Promise<void>;
  getRecording(filePath?: string): Promise<AudioData>;
  saveRecording(audio: AudioData): Promise<string>;
  processAudio(input: { audio: AudioData; visitId?: string }): Promise<string>;
  onRecordedChunk: IAudioProvider["onRecordedChunk"];
  onRecordingStart: IAudioProvider["onRecordingStart"];
  onRecordingStop: IAudioProvider["onRecordingStop"];
  onRecordingPause: IAudioProvider["onRecordingPause"];
  onRecordingResume: IAudioProvider["onRecordingResume"];
  startByteStream: IAudioProvider["startByteStream"];
  stopByteStream: IAudioProvider["stopByteStream"];
}

export type DoctorData = {
  id: string;
  name: string;
  surname: string;
  email: string;
  specialty: string;
  initials?: string | null;
  createdAt: string;
  updatedAt: string;
  isDefault?: boolean;
};

export interface IDoctorRepository {
  getById(doctorId: string): Promise<DoctorData>;
  getByEmail(email: string): Promise<DoctorData>;
  create(input: {
    name: string;
    surname: string;
    email: string;
    specialty: string;
    initials?: string | null;
  }): Promise<DoctorData>;
  getCurrentDoctor(): Promise<DoctorData>;
  setCurrentDoctor(doctor: DoctorData): Promise<void>;
}

export interface IDoctorService {
  getDoctorByEmail: IDoctorRepository["getByEmail"];
  createDoctor: IDoctorRepository["create"];
  setCurrentDoctor: IDoctorRepository["setCurrentDoctor"];
  getCurrentDoctor: IDoctorRepository["getCurrentDoctor"];
  updateCurrentDoctor(input: {
    name?: string;
    surname?: string;
    specialty?: string;
  }): Promise<DoctorData>;
}

export interface IConversationRepository {
  getAll(): Promise<any>;
  createMany(conversations: any[]): Promise<any>;
}

export interface IConversationService {
  getConversations: IConversationRepository["getAll"];
  saveConversations: IConversationRepository["createMany"];
  generateSummary(transcription: string): Promise<any>;
}

export interface IMonitoringService {
  open(): void;
}

type ReportSection = {
  id: string;
  title: string;
  description: string;
  content: string;
  order: number;
};

export type ReportData = {
  id: string;
  visitId: string;
  templateId: string | null;
  content: string;
  sections: ReportSection[];
  pdfUrl: string | null;
  createdAt: string;
  updatedAt: string;
};

export type ReportPdfData = Buffer | ArrayBuffer | Blob | Uint8Array;

export interface IReportProcessor {
  createPdf(report: ReportData): Promise<ReportPDFData>;
}

/** Outcome of the backend check that the recording is a visit. */
export interface VisitCheck {
  verdict: "visit" | "dictation" | "uncertain" | "not_visit" | "check_failed";
  reason: string;
  error?: string;
}

export interface IReportProvider {
  generateReport(input: {
    transcription: string;
    doctorNotes?: string;
    templateSections: TemplateSection[];
    /** The doctor chose to go on after a visit-check warning. */
    confirmed?: boolean;
  }): Promise<{
    content: string;
    sections: ReportSection[];
    visitCheck?: VisitCheck;
  }>;
}

export interface IReportRepository {
  create(input: {
    visitId: string;
    content: string;
    sections: ReportData["sections"];
    templateId: string;
  }): Promise<ReportData>;
  getAll(): Promise<ReportData[]>;
  getById(reportId: string): Promise<ReportData>;
  getByVisitId(visitId: string): Promise<ReportData>;
  updateSectionContent(
    reportId: string,
    sectionId: string,
    content: string,
  ): Promise<ReportData>;
}

export interface IReportService {
  getReportById: IReportRepository["getById"];
  getReportByVisitId: IReportRepository["getByVisitId"];
  getAllReports: IReportRepository["getAll"];
  updateReportSection: IReportRepository["updateSectionContent"];
  getPdfReport(reportId: string): Promise<ReportPDFData>;
  /** Rebuild the patient's summary and conditions from their saved reports. */
  refreshPatientSummary(reportId: string): Promise<PatientData>;
  updateVisitAndCreateReport({
    visitId,
    recordingUrl,
    transcription,
    doctorNotes,
  }: {
    visitId: string;
    recordingUrl: string | null;
    transcription: string;
    doctorNotes?: string;
    confirmed?: boolean;
  }): Promise<ReportData & { visitCheck?: VisitCheck }>;
}

/** How the doctor identifies the patient when starting a visit. */
export type PatientIdentifier = "email" | "fiscalCode";

export type AppConfig = {
  greetingTemplate: string;
  isConfigured: boolean;
  doctorFirstName: string;
  doctorLastName: string;
  doctorEmail: string;
  patientIdentifier: PatientIdentifier;
  /** Ask the doctor to confirm the patient's consent before each visit. */
  requireConsent: boolean;
  /** Printed at the top of every report (name, practice, address...). */
  reportHeader: string;
  /** Logo printed next to the header, as a data URL; "" for none. */
  reportLogo: string;
};

export interface IConfigRepository {
  getAppConfig(): Promise<AppConfig | null>;
  setAppConfig(config: Partial<Omit<AppConfig, "isConfigured">>): Promise<void>;
  deleteAppConfig(): Promise<void>;
}

export interface IConfigService {
  getAppConfig(): Promise<AppConfig>;
  setAppConfig: IConfigRepository["setAppConfig"];
  resetAppConfig: IConfigRepository["deleteAppConfig"];
}

export type PatientData = {
  id: string;
  doctorId: string;
  email: string;
  fiscalCode?: string | null;
  name: string;
  surname: string;
  sex: string;
  birthDate: string;
  birthPlace: string;
  createdAt: string;
  updatedAt: string;
  summary: string | null;
  pathologies: string[] | null;
};

export type PatientSummaryData = {
  summary: string;
  pathologies: string[];
};

export interface IPatientRepository {
  create(input: {
    email: string;
    fiscalCode?: string | null;
    name: string;
    surname: string;
    sex: string;
    birthDate: string;
    birthPlace: string;
  }): Promise<PatientData>;
  getById(patientId: string): Promise<PatientData | null>;
  getByEmail(email: string): Promise<PatientData | null>;
  getByFiscalCode(fiscalCode: string): Promise<PatientData | null>;
  getAll(): Promise<PatientData[]>;
  getAllByDoctorId(doctorId: string): Promise<PatientData[]>;
  updatePatientSummaryAndPathologies(
    patientId: string,
    patientSummary: PatientSummaryData,
  ): Promise<PatientData>;
}

export interface IPatientProcessor {
  generateSummary(input: { patient: PatientData; reports: any[] }): Promise<{
    summary: string;
    pathologies: string[];
  }>;
}

export interface IPatientService {
  createPatient(input: {
    email: string;
    fiscalCode?: string | null;
    name: string;
    surname: string;
    sex?: string;
    birthDate?: string;
    birthPlace?: string;
  }): Promise<PatientData>;
  getPatient: IPatientRepository["getById"];
  getPatients: IPatientRepository["getAllByDoctorId"];
  getAllPatients: IPatientRepository["getAll"];
  getPatientByEmail: IPatientRepository["getByEmail"];
  getPatientByFiscalCode: IPatientRepository["getByFiscalCode"];
  getPatientSummary(
    patientId: string,
    reports: ReportData[],
    options?: { fresh?: boolean },
  ): Promise<{
    summary: string;
    pathologies: string[];
  }>;
  updatePatientSummaryAndPathologies(
    patientId: string,
    patientSummary: PatientSummaryData,
  ): Promise<PatientData>;
}

export type TemplateSection = {
  id: string;
  title: string;
  description: string;
  group?: string;
  order?: number;
};

export type TemplateData = {
  id: string;
  name: string;
  description?: string;
  createdAt: string;
  updatedAt: string;
  source: "default" | "custom";
  sections: TemplateSection[];
};

export interface ITemplateRepository {
  getById(templateId: string): Promise<TemplateData>;
  getAll(): Promise<TemplateData[]>;
  getSections(group?: string): Promise<TemplateSection[]>;
  create(input: {
    name: string;
    description?: string;
    sections: TemplateSection[];
  }): Promise<TemplateData>;
}

export interface ITemplateService {
  getTemplateById: ITemplateRepository["getById"];
  getTemplates: ITemplateRepository["getAll"];
  createTemplate(input: {
    name: string;
    description?: string;
    sections: TemplateSection[];
  }): Promise<TemplateData>;
  getTemplateSections(group?: string): Promise<TemplateSection[]>;
}

export type VisitData = {
  id: string;
  patientId: string;
  doctorId: string;
  templateId: string;
  reportId?: string | null;
  notes?: string | null;
  recordingUrl?: string | null;
  transcription?: string | null;
  createdAt: string;
  updatedAt: string;
};

export type VisitListData = {
  id: string;
  createdAt: string;
  updatedAt: string;
  patientInfo: {
    id: string;
    firstName: string;
    lastName: string;
    email: string;
    fiscalCode?: string | null;
  };
  reportInfo?: {
    id: string;
  };
  templateInfo: {
    id: string;
    name: string;
  };
}[];

export type VisitListFilters = {
  search?: string;
  templateId?: string;
  dateFrom?: string;
  dateTo?: string;
};

export interface IVisitRepository {
  create(input: {
    doctorId: string;
    patientId: string;
    templateId: string;
  }): Promise<any>;
  getById(visitId: string): Promise<VisitData>;
  getAll(doctorId): Promise<VisitData[]>;
  getAllByPatientId(patientId: string): Promise<VisitData[]>;
  list(doctorId: string, filters?: VisitListFilters): Promise<VisitListData>;
  updateTemplate(visitId: string, content: string): Promise<VisitData>;
  addTranscriptToVisit(
    visitId: string,
    recordingUrl: string | null,
    transcript: string,
  ): Promise<VisitData>;
  addReportToVisit(visitId: string, reportId: string): Promise<VisitData>;
  updateVisitNotes(visitId: string, notes: string): Promise<VisitData>;
}

export type VisitNotes = {
  title: string;
  content: string;
}[];

export interface IVisitService {
  createVisit(input: {
    /** At least one of email and fiscalCode is required. */
    email?: string | null;
    fiscalCode?: string | null;
    templateId?: string;
    firstName?: string;
    lastName?: string;
  }): Promise<VisitData>;
  getAllVisits: IVisitRepository["getAll"];
  getVisit: IVisitRepository["getById"];
  getVisitsByPatientId: IVisitRepository["getAllByPatientId"];
  listVisits: (filters?: VisitListFilters) => Promise<VisitListData>;
  addTranscriptToVisit: IVisitRepository["addTranscriptToVisit"];
  addReportToVisit: IVisitRepository["addReportToVisit"];
  updateVisitNotes(visitId: string, notes: VisitNotes): Promise<VisitData>;
}

export type Api = {
  // Debug
  printEnv: () => void;

  // App config
  getAppConfig: IConfigService["getAppConfig"];
  setAppConfig: IConfigService["setAppConfig"];
  resetAppConfig: IConfigService["resetAppConfig"];

  // Dashboard
  openMonitoring: IMonitoringService["open"];

  // Doctor
  createDoctor: IDoctorService["createDoctor"];
  getDoctorByEmail: IDoctorService["getDoctorByEmail"];
  getCurrentDoctor: IDoctorService["getCurrentDoctor"];
  setCurrentDoctor: IDoctorService["setCurrentDoctor"];
  updateCurrentDoctor: IDoctorService["updateCurrentDoctor"];

  // Patient
  getPatient: IPatientService["getPatient"];
  getPatients: IPatientService["getPatients"];
  getAllPatients: IPatientService["getAllPatients"];
  getPatientByEmail: IPatientService["getPatientByEmail"];
  getPatientByFiscalCode: IPatientService["getPatientByFiscalCode"];
  createPatient: IPatientService["createPatient"];
  getPatientSummary: IPatientService["getPatientSummary"];

  // Report
  getReportById: IReportService["getReportById"];
  getReportByVisitId: IReportService["getReportByVisitId"];
  getAllReports: IReportService["getAllReports"];
  getPdfReport: IReportService["getPdfReport"];
  updateReportSection: IReportService["updateReportSection"];
  updateVisitAndCreateReport: IReportService["updateVisitAndCreateReport"];
  refreshPatientSummary: IReportService["refreshPatientSummary"];

  // Template
  getTemplateById: ITemplateService["getTemplateById"];
  getTemplates: ITemplateService["getTemplates"];
  createTemplate: ITemplateService["createTemplate"];
  getTemplateSections: ITemplateService["getTemplateSections"];

  // Visit
  createVisit: IVisitService["createVisit"];
  addTranscriptToVisit: IVisitService["addTranscriptToVisit"];
  getVisit: IVisitService["getVisit"];
  listVisits: IVisitService["listVisits"];
  getAllVisits: IVisitService["getAllVisits"];
  updateVisitNotes: IVisitService["updateVisitNotes"];

  // Transcription
  startTranscription: ITranscriptionService["start"];
  endTranscription: ITranscriptionService["stop"];
  onTranscriptionStart: ITranscriptionService["onStart"];
  onTranscriptionChunk: ITranscriptionService["onChunk"];
  onTranscriptionError: ITranscriptionService["onError"];
  onTranscriptionComplete: ITranscriptionService["onComplete"];
  getAccumulatedTranscription: ITranscriptionService["getTranscription"];
  getTranscriptionStatus: ITranscriptionService["getStatus"];
  processTranscription: ITranscriptionService["processTranscription"];
  sendTranscriptionAudioChunk: ITranscriptionService["sendAudioChunk"];

  // Audio
  processAudio: IAudioService["processAudio"];
  startRecording: IAudioService["startRecording"];
  pauseRecording: IAudioService["pauseRecording"];
  resumeRecording: IAudioService["resumeRecording"];
  stopRecording: IAudioService["stopRecording"];
  getRecording: IAudioService["getRecording"];
  deleteRecording: IAudioRepository["deleteFile"];
  saveRecording: IAudioService["saveRecording"];
  onRecordedChunk: IAudioService["onRecordedChunk"];
  onRecordingStart: IAudioService["onRecordingStart"];
  onRecordingStop: IAudioService["onRecordingStop"];
  onRecordingPause: IAudioService["onRecordingPause"];
  onRecordingResume: IAudioService["onRecordingResume"];
  startRecordingByteStream: IAudioService["startByteStream"];
  stopRecordingByteStream: IAudioService["stopByteStream"];
};

declare global {
  interface Window {
    api: Api;
    electron?: ElectronAPI;
  }
}
