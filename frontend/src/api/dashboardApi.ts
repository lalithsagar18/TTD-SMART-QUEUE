import { apiClient } from './client';

export const fetchDashboardData = async () => {
  const { data } = await apiClient.get('/api/dashboard');
  return data;
};
