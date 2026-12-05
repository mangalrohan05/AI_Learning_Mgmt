import { chatService, ChatRequestData, ChatResponse } from './chatService';

export type TutorRequestData = Omit<ChatRequestData, 'mode'>;
export type TutorResponse = ChatResponse;

export class TutorService {
  /**
   * Delegates cleanly to unified ChatService in tutor mode so RAG retrieval,
   * rate/length checks, and citations share one single canonical implementation.
   */
  public async tutorCourse(
    courseId: string,
    userId: string,
    data: TutorRequestData
  ): Promise<TutorResponse> {
    return chatService.chatCourse(courseId, userId, {
      ...data,
      mode: 'tutor',
      persist: false,
    });
  }
}

export const tutorService = new TutorService();
