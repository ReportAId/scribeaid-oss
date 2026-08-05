export class Logger {
  static LEVELS = {
    ALL: 0,
    DEBUG: 1,
    INFO: 2,
    WARN: 3,
    ERROR: 4,
  } as const;

  private logLevel: keyof typeof Logger.LEVELS;
  private name: string;

  constructor(
    name: string,
    options: { logLevel: keyof typeof Logger.LEVELS } = {
      logLevel: "DEBUG",
    },
  ) {
    this.name = name;
    this.logLevel = options.logLevel;
  }

  setLogLevel(level: keyof typeof Logger.LEVELS) {
    this.logLevel = level;
  }

  private formatMessage(message: string): string {
    return `[${this.logLevel}] [${this.name}] ${message}`;
  }

  debug(message: string, ...optionalParams: any[]) {
    const value = Logger.LEVELS[this.logLevel];
    if (value > Logger.LEVELS.DEBUG) return;
    console.debug(this.formatMessage(message), ...optionalParams);
  }

  info(message: string, ...optionalParams: any[]) {
    const value = Logger.LEVELS[this.logLevel];
    if (value > Logger.LEVELS.INFO) return;
    console.info(this.formatMessage(message), ...optionalParams);
  }

  warn(message: string, ...optionalParams: any[]) {
    const value = Logger.LEVELS[this.logLevel];
    if (value > Logger.LEVELS.WARN) return;
    console.warn(this.formatMessage(message), ...optionalParams);
  }

  error(message: string, ...optionalParams: any[]) {
    const value = Logger.LEVELS[this.logLevel];
    if (value > Logger.LEVELS.ERROR) return;
    console.error(this.formatMessage(message), ...optionalParams);
  }
}
