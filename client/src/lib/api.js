import axios from 'axios';

const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || '/api',
  timeout: 20_000,
  headers: { 'Content-Type': 'application/json' },
});

function toMessage(err) {
  return (
    err?.response?.data?.error ||
    (err?.code === 'ECONNABORTED' ? 'Request timed out. Please try again.' : null) ||
    err?.message ||
    'Something went wrong.'
  );
}

export async function checkCoupons({ coupons, dateFrom, dateTo }) {
  try {
    const { data } = await api.post('/check', {
      coupons,
      ...(dateFrom ? { dateFrom } : {}),
      ...(dateTo ? { dateTo } : {}),
    });
    return data;
  } catch (err) {
    throw new Error(toMessage(err));
  }
}

export async function fetchDraws() {
  try {
    const { data } = await api.get('/draws');
    return data.draws || [];
  } catch (err) {
    throw new Error(toMessage(err));
  }
}

export async function fetchWinners({ drawId, from, to } = {}) {
  try {
    const { data } = await api.get('/winners', {
      params: {
        ...(drawId ? { drawId } : {}),
        ...(from ? { from } : {}),
        ...(to ? { to } : {}),
      },
    });
    return data;
  } catch (err) {
    throw new Error(toMessage(err));
  }
}

export async function fetchStatus() {
  try {
    const { data } = await api.get('/status');
    return data;
  } catch {
    return null;
  }
}
