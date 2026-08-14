import { apiClient } from './client';

export const fetchLocations = async () => {
  const { data } = await apiClient.get('/api/locations');
  return data;
};
