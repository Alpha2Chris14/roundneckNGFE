import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import AdminResources from '@/admin/AdminResources';
import { storage } from '@/lib/storage';

vi.mock('@/context/StoreContext', () => ({
  useStore: () => ({ currency: 'NGN', format: (amount: number) => `NGN ${amount.toLocaleString()}` }),
}));

describe('admin resources', () => {
  it('loads a protected resource and forwards supported URL filters to the API', async () => {
    storage.adminToken = 'staff-orders-token';
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify({
      data: [{ id: 7, number: 'SO-7', email: 'customer@example.com', payment_status: 'paid', status: 'confirmed', currency: 'NGN', total: 1550000, placed_at: '2026-12-01T10:00:00Z' }],
      meta: { total: 1, current_page: 1, last_page: 1 },
    }), { status: 200, headers: { 'Content-Type': 'application/json' } }));
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });

    render(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={['/admin/orders?status=confirmed']}>
          <Routes><Route path="/admin/orders" element={<AdminResources section="orders" />} /></Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(await screen.findByText('SO-7')).toBeTruthy();
    expect(String(fetchMock.mock.calls[0][0])).toContain('status=confirmed');
    expect((fetchMock.mock.calls[0][1]?.headers as Record<string, string>).Authorization).toBe('Bearer staff-orders-token');
  });

  it('only offers valid next statuses for the selected order', async () => {
    storage.adminToken = 'staff-orders-token';
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify({
      data: [{ id: 7, number: 'SO-7', email: 'customer@example.com', payment_status: 'paid', status: 'confirmed', currency: 'NGN', total: 1550000, placed_at: '2026-12-01T10:00:00Z' }],
      meta: { total: 1, current_page: 1, last_page: 1 },
    }), { status: 200, headers: { 'Content-Type': 'application/json' } }));
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });

    render(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={['/admin/orders']}>
          <Routes><Route path="/admin/orders" element={<AdminResources section="orders" />} /></Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    fireEvent.click(await screen.findByRole('button', { name: 'Change status' }));
    const status = screen.getByLabelText('New status');
    const values = within(status).getAllByRole('option').map((option) => (option as HTMLOptionElement).value);
    expect(values).toEqual(['', 'processing', 'shipped', 'cancelled', 'on_hold', 'refunded']);
    expect(values).not.toContain('active');
    expect(values).not.toContain('published');
  });

  it('converts an everyday refund amount into the API currency units', async () => {
    storage.adminToken = 'staff-orders-token';
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      if (String(input).endsWith('/admin/orders/7/refund')) return new Response(JSON.stringify({ data: { id: 33 } }), { status: 201, headers: { 'Content-Type': 'application/json' } });
      return new Response(JSON.stringify({
        data: [{ id: 7, number: 'SO-7', email: 'customer@example.com', payment_status: 'paid', status: 'confirmed', currency: 'NGN', total: 1550000, placed_at: '2026-12-01T10:00:00Z' }],
        meta: { total: 1, current_page: 1, last_page: 1 },
      }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    });
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });

    render(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={['/admin/orders']}>
          <Routes><Route path="/admin/orders" element={<AdminResources section="orders" />} /></Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    fireEvent.click(await screen.findByRole('button', { name: 'Refund' }));
    fireEvent.change(screen.getByLabelText(/Amount to refund/), { target: { value: '15500.00' } });
    fireEvent.change(screen.getByLabelText('Reason'), { target: { value: 'Customer request' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() => expect(fetchMock.mock.calls.some(([url]) => String(url).endsWith('/admin/orders/7/refund'))).toBe(true));
    const request = fetchMock.mock.calls.find(([url]) => String(url).endsWith('/admin/orders/7/refund'));
    expect(JSON.parse(String(request?.[1]?.body))).toMatchObject({ amount: 1550000, reason: 'Customer request' });
  });

  it('saves homepage video URLs as an array in store settings', async () => {
    storage.adminToken = 'staff-settings-token';
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      if (String(input).endsWith('/admin/settings') && init?.method === 'PUT') {
        return new Response(JSON.stringify({ data: { homepage_videos: ['https://www.instagram.com/reel/C0ffee_12/'] } }), { status: 200, headers: { 'Content-Type': 'application/json' } });
      }
      return new Response(JSON.stringify({ data: { homepage_videos: null } }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    });
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });

    render(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={['/admin/settings']}>
          <Routes><Route path="/admin/settings" element={<AdminResources section="settings" />} /></Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    fireEvent.click(await screen.findByRole('button', { name: 'Save store settings' }));
    fireEvent.change(screen.getByLabelText('Settings to update'), {
      target: { value: 'homepage_videos = ["https://www.instagram.com/reel/C0ffee_12/"]\nceo_name = Roundneckng CEO' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() => expect(fetchMock.mock.calls.some(([url, init]) => String(url).endsWith('/admin/settings') && init?.method === 'PUT')).toBe(true));
    const request = fetchMock.mock.calls.find(([url, init]) => String(url).endsWith('/admin/settings') && init?.method === 'PUT');
    expect(JSON.parse(String(request?.[1]?.body))).toEqual({
      settings: {
        homepage_videos: ['https://www.instagram.com/reel/C0ffee_12/'],
        ceo_name: 'Roundneckng CEO',
      },
    });
  });

  it('shows an explicit state for unconfigured values instead of a dash', async () => {
    storage.adminToken = 'staff-settings-token';
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify({
      data: { store_name: null },
    }), { status: 200, headers: { 'Content-Type': 'application/json' } }));
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });

    render(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={['/admin/settings']}>
          <Routes><Route path="/admin/settings" element={<AdminResources section="settings" />} /></Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(await screen.findByText('Not set')).toBeTruthy();
    expect(screen.queryByText('—')).toBeNull();
  });

  it('edits role permissions by name and submits selected permission names', async () => {
    storage.adminToken = 'staff-role-token';
    const savedBodies: Record<string, unknown>[] = [];
    const role = {
      id: 12,
      name: 'Merchandiser',
      description: 'Catalog staff',
      users_count: 0,
      permissions_count: 2,
      permissions: [{ id: 901, name: 'products.view' }, { id: 902, name: 'inventory.view' }],
    };
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.endsWith('/admin/permissions')) {
        return new Response(JSON.stringify({ data: { catalog: ['products.view', 'products.update'], inventory: ['inventory.view'] } }), { status: 200, headers: { 'Content-Type': 'application/json' } });
      }
      if (url.endsWith('/admin/roles/12') && init?.method === 'PUT') {
        savedBodies.push(JSON.parse(String(init.body)) as Record<string, unknown>);
        return new Response(JSON.stringify({ data: role }), { status: 200, headers: { 'Content-Type': 'application/json' } });
      }
      return new Response(JSON.stringify({ data: [role], meta: { total: 1, current_page: 1, last_page: 1 } }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    });
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });

    render(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={['/admin/team?resource=roles']}>
          <Routes><Route path="/admin/team" element={<AdminResources section="team" />} /></Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    fireEvent.click(await screen.findByRole('button', { name: 'Edit' }));
    const selectedPermission = await screen.findByRole('checkbox', { name: 'products.view' });
    expect((selectedPermission as HTMLInputElement).checked).toBe(true);
    expect(screen.queryByRole('checkbox', { name: '901' })).toBeNull();
    fireEvent.click(selectedPermission);
    fireEvent.click(screen.getByRole('checkbox', { name: 'products.update' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() => expect(savedBodies).toHaveLength(1));
    expect(savedBodies[0]).toEqual({ name: 'Merchandiser', permissions: ['inventory.view', 'products.update'] });
    expect(fetchMock.mock.calls.some(([url]) => String(url).endsWith('/admin/permissions'))).toBe(true);
  });
});
