import { apiClient } from './client';

export const fetchPilgrims = async () => {
  const { data } = await apiClient.get('/api/pilgrims');
  return data;
};

export const fetchPilgrimDetails = async (id: string) => {
  const { data } = await apiClient.get(`/api/pilgrims/${id}`);
  return data;
};

export const registerPilgrim = async (pilgrimData: { name: str; mobile: str; email?: str; darshan_type?: str }) => {
  const { data } = await apiClient.post('/api/pilgrims', pilgrimData);
  return data;
};

export const updatePilgrim = async (id: string, updateData: { name?: str; mobile?: str; status?: str; queue_id?: str }) => {
  const { data } = await apiClient.put(`/api/pilgrims/${id}`, updateData);
  return data;
};

type str = string;
