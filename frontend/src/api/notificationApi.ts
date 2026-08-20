import { apiClient } from './client';

export const fetchNotifications = async (userId?: string) => {
  const { data } = await apiClient.get('/api/notifications', {
    params: { user_id: userId },
  });
  return data;
};

export const markNotificationRead = async (id: string) => {
  const { data } = await apiClient.put(`/api/notifications/${id}/read`);
  return data;
};

export const markAllNotificationsRead = async (userId?: string) => {
  const { data } = await apiClient.put('/api/notifications/read-all', null, {
    params: { user_id: userId },
  });
  return data;
};
