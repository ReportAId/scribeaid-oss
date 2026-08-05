import type { Api } from "shared-types";
import { doctor } from "./doctor";
import { config } from "./config";
import { patient } from "./patient";
import { transcription } from "./transcription";
import { report } from "./report";
import { visit } from "./visit";
import { monitoring } from "./monitoring";
import { audio } from "./audio";
import { template } from "./template";

export const __api: Api = {
  printEnv() {
    console.log("Running in the browser");
  },
  ...config,
  ...doctor,
  ...patient,
  ...transcription,
  ...report,
  ...visit,
  ...monitoring,
  ...audio,
  ...template,
};
