import { apiClient } from './client';

export const fetchAnalyticsData = async (days: number = 7) => {
  const { data } = await apiClient.get('/api/analytics', {
    params: { days },
  });
  return data;
};
