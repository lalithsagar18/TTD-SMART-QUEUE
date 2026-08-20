import { apiClient } from './client';

export const fetchPredictionStatus = async () => {
  const { data } = await apiClient.get('/api/ml/status');
  return data;
};

export const getPrediction = async (locationId: string, horizon: string) => {
  const { data } = await apiClient.post('/api/ml/predict', {
    location_id: locationId,
    horizon,
  });
  return data;
};

export const fetchPredictionHistory = async (locationId?: string) => {
  const { data } = await apiClient.get('/api/ml/history', {
    params: { location_id: locationId },
  });
  return data;
};

export const fetchPredictionsList = async () => {
  const { data } = await apiClient.get('/api/ml/predictions');
  return data;
};
