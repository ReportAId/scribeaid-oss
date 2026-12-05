import type {
  IConversationService,
  IConversationRepository,
} from "shared-types";

export class ConversationService implements IConversationService {
  private repository: IConversationRepository;

  constructor(deps: { repository: IConversationRepository }) {
    // Initialize with dependencies if needed
    this.repository = deps.repository;
  }

  injectDeps(deps: { repository?: IConversationRepository }): void {
    // Inject dependencies if needed
    if (deps.repository) this.repository = deps.repository;
  }

  getConversations(): Promise<any> {
    return this.repository.getAll();
  }

  saveConversations(conversations: any[]): Promise<any> {
    return this.repository.createMany(conversations);
  }

  generateSummary(transcription: string): Promise<any> {
    throw new Error("Method not implemented.");
  }
}
