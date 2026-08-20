import { apiClient } from './client';

export const fetchCurrentCrowd = async () => {
  const { data } = await apiClient.get('/api/crowd/current');
  return data;
};

export const fetchLocationCrowd = async (locationId: string) => {
  const { data } = await apiClient.get(`/api/crowd/${locationId}`);
  return data;
};
