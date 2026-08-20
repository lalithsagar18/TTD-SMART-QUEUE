import { apiClient } from './client';

export const fetchAlerts = async () => {
  const { data } = await apiClient.get('/api/alerts');
  return data;
};

export const createAlert = async (alertData: { type: string; severity: string; message: string; location_id?: string }) => {
  const { data } = await apiClient.post('/api/alerts', alertData);
  return data;
};

export const resolveAlert = async (id: string) => {
  const { data } = await apiClient.put(`/api/alerts/${id}/resolve`);
  return data;
};
