import { apiClient } from './client';

export const fetchStaff = async () => {
  const { data } = await apiClient.get('/api/staff');
  return data;
};

export const assignStaffTask = async (assignData: { staff_id: string; location_id: string; task: string }) => {
  const { data } = await apiClient.post('/api/staff/assign', assignData);
  return data;
};

export const updateStaffStatus = async (staffId: string, statusData: { status?: string; current_task?: string; location_id?: string }) => {
  const { data } = await apiClient.put(`/api/staff/${staffId}`, statusData);
  return data;
};
