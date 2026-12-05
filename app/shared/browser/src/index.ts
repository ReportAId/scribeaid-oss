import { doctorService as _doctorService } from "./doctor/service";
import { patientService as _patientService } from "./patient/service";
import { reportService as _reportService } from "./report/service";
import { visitService as _visitService } from "./visit/service";
import { configService as _configService } from "./config/service";
import { transcriptionService as _transcriptionService } from "./transcription/service";
import { audioService as _audioService } from "./audio/service";
import { monitoringService as _monitoringService } from "./monitoring/service";
import { templateService as _templateService } from "./template/service";

// Set here the dependencies for each service
_patientService.injectDeps({});
_configService.injectDeps({});
_transcriptionService.injectDeps({});
_monitoringService.injectDeps({});
_doctorService.injectDeps({});

_visitService.injectDeps({
  patientService: _patientService,
  templateService: _templateService,
  doctorService: _doctorService,
});

_reportService.injectDeps({
  visitService: _visitService,
  patientService: _patientService,
  templateService: _templateService,
});

// Re-export errors
export {
  NotMedicalContentError,
  ReportGenerationError,
  VisitCheckWarningError,
} from "./report/provider";

export {
  readAudioBackup,
  clearAudioBackup,
  transcribeAudioBackup,
} from "./audio/backup";
export { deleteAllData } from "./account";
export { isServerStorage } from "./storage";
export { getDeploymentSettings } from "./deployment-settings";
export type { DeploymentSettings } from "./deployment-settings";

// Re-export services
export const audioService = _audioService;
export const doctorService = _doctorService;
export const patientService = _patientService;
export const reportService = _reportService;
export const visitService = _visitService;
export const configService = _configService;
export const transcriptionService = _transcriptionService;
export const monitoringService = _monitoringService;
export const templateService = _templateService;
