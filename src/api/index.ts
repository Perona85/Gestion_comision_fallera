const API_BASE = '/api';

const getHeaders = () => {
  const token = localStorage.getItem('token');
  return {
    'Content-Type': 'application/json',
    ...(token ? { 'Authorization': `Bearer ${token}` } : {}),
  };
};

const handleResponse = async (res: Response) => {
  const text = await res.text();
  
  if (!res.ok) {
    let errorMsg = text;
    try {
      const json = JSON.parse(text);
      errorMsg = json.error || text;
    } catch (e) {
      if (text.includes('403 Forbidden') || res.status === 403) {
        errorMsg = 'Accés Denegat (403). No tens permisos suficients o la sessió ha expirat.';
      } else if (text.startsWith('<!doctype html>') || text.includes('<html>')) {
        errorMsg = `Error del servidor (${res.status}). La resposta no és un JSON vàlid.`;
      }
    }
    throw new Error(errorMsg);
  }

  try {
    return JSON.parse(text);
  } catch (e) {
    console.error('Failed to parse JSON response:', text);
    throw new Error('La respuesta del servidor no es un JSON válido');
  }
};

export const api = {
  auth: {
    login: async (data: any) => {
      const res = await fetch(`${API_BASE}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });
      return handleResponse(res);
    },
    register: async (data: any) => {
      const res = await fetch(`${API_BASE}/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });
      return handleResponse(res);
    },
    changePassword: async (newPassword: string) => {
      const res = await fetch(`${API_BASE}/auth/change-password`, {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify({ newPassword }),
      });
      return handleResponse(res);
    },
    me: {
      get: () => fetch(`${API_BASE}/auth/me`, { headers: getHeaders() }).then(handleResponse),
      update: (data: any) => fetch(`${API_BASE}/auth/me`, {
        method: 'PUT',
        headers: getHeaders(),
        body: JSON.stringify(data),
      }).then(handleResponse),
      addFamily: (data: any) => fetch(`${API_BASE}/auth/me/family`, {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify(data),
      }).then(handleResponse),
      removeFamily: (memberId: string) => fetch(`${API_BASE}/auth/me/family/${memberId}`, {
        method: 'DELETE',
        headers: getHeaders(),
      }).then(handleResponse),
    }
  },
  admin: {
    pendingFamily: () => fetch(`${API_BASE}/admin/pending-family`, { headers: getHeaders() }).then(handleResponse),
    verifyFamily: (data: { userId: number, memberId: string, status: 'approved' | 'rejected', note?: string }) => fetch(`${API_BASE}/admin/verify-family`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(data),
    }).then(handleResponse),
    export: () => fetch(`${API_BASE}/admin/export`, { headers: getHeaders() }).then(res => res.blob()),
    import: (data: any) => fetch(`${API_BASE}/admin/import`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(data),
    }).then(handleResponse),
  },
  shop: {
    getProducts: () => fetch(`${API_BASE}/products`, { headers: getHeaders() }).then(handleResponse),
    getAdminProducts: () => fetch(`${API_BASE}/admin/products`, { headers: getHeaders() }).then(handleResponse),
    saveProduct: (p: any) => fetch(`${API_BASE}/admin/products${p.id ? `/${p.id}` : ''}`, {
      method: p.id ? 'PUT' : 'POST',
      headers: getHeaders(),
      body: JSON.stringify(p),
    }).then(handleResponse),
    deleteProduct: (id: number) => fetch(`${API_BASE}/admin/products/${id}`, {
      method: 'DELETE',
      headers: getHeaders(),
    }).then(handleResponse),
    getOrders: () => fetch(`${API_BASE}/orders`, { headers: getHeaders() }).then(handleResponse),
    placeOrder: (order: any) => fetch(`${API_BASE}/orders`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(order),
    }).then(handleResponse),
    getAdminOrders: () => fetch(`${API_BASE}/admin/orders`, { headers: getHeaders() }).then(handleResponse),
    verifyOrder: (id: number, status: string) => fetch(`${API_BASE}/admin/orders/${id}/verify`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({ status }),
    }).then(handleResponse),
  },
  falla: {
    get: () => fetch(`${API_BASE}/falla`).then(handleResponse),
    update: (data: any) => fetch(`${API_BASE}/falla`, {
      method: 'PUT',
      headers: getHeaders(),
      body: JSON.stringify(data),
    }).then(handleResponse),
  },
  users: {
    list: () => fetch(`${API_BASE}/users`, { headers: getHeaders() }).then(handleResponse),
    balances: () => fetch(`${API_BASE}/users/balances`, { headers: getHeaders() }).then(handleResponse),
    create: (data: any) => fetch(`${API_BASE}/users`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(data),
    }).then(handleResponse),
    update: (id: number, data: any) => fetch(`${API_BASE}/users/${id}`, {
      method: 'PUT',
      headers: getHeaders(),
      body: JSON.stringify(data),
    }).then(handleResponse),
    delete: (id: number) => fetch(`${API_BASE}/users/${id}`, {
      method: 'DELETE',
      headers: getHeaders(),
    }).then(handleResponse),
    getPayments: (id: number) => fetch(`${API_BASE}/users/${id}/payments`, { headers: getHeaders() }).then(handleResponse),
    representatives: () => fetch(`${API_BASE}/representatives`, { headers: getHeaders() }).then(handleResponse),
  },
  representatives: {
    list: () => fetch(`${API_BASE}/representatives`, { headers: getHeaders() }).then(handleResponse),
    history: () => fetch(`${API_BASE}/representatives/history`, { headers: getHeaders() }).then(handleResponse),
    getByYear: (year: number) => fetch(`${API_BASE}/representatives/year/${year}`, { headers: getHeaders() }).then(handleResponse),
    save: (data: any) => fetch(`${API_BASE}/representatives`, { 
      method: 'POST', 
      headers: getHeaders(), 
      body: JSON.stringify(data) 
    }).then(handleResponse),
    delete: (id: number | string) => fetch(`${API_BASE}/representatives/${id}`, { 
      method: 'DELETE', 
      headers: getHeaders() 
    }).then(handleResponse),
  },
  roles: {
    list: () => fetch(`${API_BASE}/roles`, { headers: getHeaders() }).then(handleResponse),
    create: (data: any) => fetch(`${API_BASE}/roles`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(data),
    }).then(handleResponse),
    update: (id: number, data: any) => fetch(`${API_BASE}/roles/${id}`, {
      method: 'PUT',
      headers: getHeaders(),
      body: JSON.stringify(data),
    }).then(handleResponse),
    delete: (id: number) => fetch(`${API_BASE}/roles/${id}`, {
      method: 'DELETE',
      headers: getHeaders(),
    }).then(handleResponse),
  },
  categories: {
    list: () => fetch(`${API_BASE}/categories`).then(handleResponse),
    create: (data: any) => fetch(`${API_BASE}/categories`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(data),
    }).then(handleResponse),
    update: (id: number, data: any) => fetch(`${API_BASE}/categories/${id}`, {
      method: 'PUT',
      headers: getHeaders(),
      body: JSON.stringify(data),
    }).then(handleResponse),
    delete: (id: number) => fetch(`${API_BASE}/categories/${id}`, {
      method: 'DELETE',
      headers: getHeaders(),
    }).then(handleResponse),
  },
  events: {
    list: () => fetch(`${API_BASE}/events`, { headers: getHeaders() }).then(handleResponse),
    getRegistrations: (id: number) => fetch(`${API_BASE}/events/${id}/registrations`, { headers: getHeaders() }).then(handleResponse),
    create: (data: any) => fetch(`${API_BASE}/events`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(data),
    }).then(handleResponse),
    update: (id: number, data: any) => fetch(`${API_BASE}/events/${id}`, {
      method: 'PUT',
      headers: getHeaders(),
      body: JSON.stringify(data),
    }).then(handleResponse),
    delete: (id: number) => fetch(`${API_BASE}/events/${id}`, {
      method: 'DELETE',
      headers: getHeaders(),
    }).then(handleResponse),
    register: (id: number, data: any) => fetch(`${API_BASE}/events/${id}/register`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(data),
    }).then(handleResponse),
    unregister: (id: number) => fetch(`${API_BASE}/events/${id}/register`, {
      method: 'DELETE',
      headers: getHeaders(),
    }).then(handleResponse),
  },
  transactions: {
    list: () => fetch(`${API_BASE}/transactions`, { headers: getHeaders() }).then(handleResponse),
    listPending: () => fetch(`${API_BASE}/transactions/pending`, { headers: getHeaders() }).then(handleResponse),
    create: (data: any) => fetch(`${API_BASE}/transactions`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(data),
    }).then(handleResponse),
    approve: (id: number) => fetch(`${API_BASE}/transactions/${id}/approve`, {
      method: 'POST',
      headers: getHeaders(),
    }).then(handleResponse),
    unverify: (id: number) => fetch(`${API_BASE}/transactions/${id}/unverify`, {
      method: 'POST',
      headers: getHeaders(),
    }).then(handleResponse),
    delete: (id: number) => fetch(`${API_BASE}/transactions/${id}`, {
      method: 'DELETE',
      headers: getHeaders(),
    }).then(handleResponse),
  },
  stats: {
    get: (year?: number) => fetch(`${API_BASE}/stats${year ? `?year=${year}` : ''}`, { headers: getHeaders() }).then(handleResponse),
  },
  settings: {
    getEmail: () => fetch(`${API_BASE}/settings/email`, { headers: getHeaders() }).then(handleResponse),
    updateEmail: (data: any) => fetch(`${API_BASE}/settings/email`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(data),
    }).then(handleResponse),
    testEmail: (to: string) => fetch(`${API_BASE}/settings/email/test`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({ to }),
    }).then(handleResponse),
  },
  history: {
    list: () => fetch(`${API_BASE}/history`, { headers: getHeaders() }).then(handleResponse),
  },
  census: {
    list: () => fetch(`${API_BASE}/census`, { headers: getHeaders() }).then(handleResponse),
  },
  charges: {
    create: (data: { 
      user_ids?: number[], 
      concept: string, 
      amount: number, 
      family_member_ids?: string[],
      apply_to_all?: boolean,
      include_families?: boolean
    }) => fetch(`${API_BASE}/user-charges`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(data),
    }).then(handleResponse),
    update: (id: number, data: { concept: string, amount: number }) => fetch(`${API_BASE}/user-charges/${id}`, {
      method: 'PUT',
      headers: getHeaders(),
      body: JSON.stringify(data),
    }).then(handleResponse),
    listPending: () => fetch(`${API_BASE}/user-charges/pending`, { headers: getHeaders() }).then(handleResponse),
    approve: (id: number) => fetch(`${API_BASE}/user-charges/${id}/approve`, { method: 'POST', headers: getHeaders() }).then(handleResponse),
    delete: (id: number) => fetch(`${API_BASE}/user-charges/${id}`, { method: 'DELETE', headers: getHeaders() }).then(handleResponse),
  },
  quotas: {
    list: () => fetch(`${API_BASE}/quotas`, { headers: getHeaders() }).then(handleResponse),
    verify: (data: { user_id: number, year: number, month: number, amount: number, status?: 'paid' | 'exempt' }) => fetch(`${API_BASE}/quotas/verify`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(data),
    }).then(handleResponse),
    unverify: (data: { user_id: number, year: number, month: number }) => fetch(`${API_BASE}/quotas/unverify`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(data),
    }).then(handleResponse),
  },
  payments: {
    bulkDelete: (data: { items: any[], user_id: number }) => fetch(`${API_BASE}/payments/bulk-delete`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(data),
    }).then(handleResponse),
  },
  audit: {
    list: () => fetch(`${API_BASE}/audit-logs`, { headers: getHeaders() }).then(handleResponse),
  },
  get: (url: string) => fetch(url.startsWith('/api') ? url : `${API_BASE}${url}`, { headers: getHeaders() }).then(handleResponse),
  post: (url: string, data: any) => fetch(url.startsWith('/api') ? url : `${API_BASE}${url}`, {
    method: 'POST',
    headers: getHeaders(),
    body: JSON.stringify(data),
  }).then(handleResponse),
};
