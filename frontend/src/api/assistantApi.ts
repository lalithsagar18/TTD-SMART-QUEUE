import { apiClient } from './client';

export const sendAssistantMessage = async (userId: string | null, language: string, message: string) => {
  const { data } = await apiClient.post('/api/assistant/chat', {
    user_id: userId,
    language,
    message,
  });
  return data;
};
