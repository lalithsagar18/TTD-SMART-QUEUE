import { apiClient } from './client';

export const fetchQueues = async () => {
  const { data } = await apiClient.get('/api/queues');
  return data;
};

export const fetchQueueDetails = async (id: string) => {
  const { data } = await apiClient.get(`/api/queues/${id}`);
  return data;
};

export const allocateSmartQueue = async (pilgrimId: string, priority: string = 'normal') => {
  const { data } = await apiClient.post('/api/queues/allocate', {
    pilgrim_id: pilgrimId,
    priority,
  });
  return data;
};

export const updateQueueParams = async (id: string, params: { capacity?: number; processing_rate_per_minute?: number; status?: string }) => {
  const { data } = await apiClient.put(`/api/queues/${id}`, params);
  return data;
};
