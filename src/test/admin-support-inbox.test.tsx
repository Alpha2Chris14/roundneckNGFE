import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Outlet, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import AdminSupportInbox from '@/admin/AdminSupportInbox';
import { storage } from '@/lib/storage';

vi.mock('@/context/StoreContext', () => ({
  useStore: () => ({ format: (amount: number) => `NGN ${amount.toLocaleString()}` }),
}));
vi.mock('@/context/ToastContext', () => ({ useToast: () => ({ toast: vi.fn() }) }));

const agent = { id: 8, name: 'Ada Staff', email: 'ada@example.com', phone: null, type: 'staff', locale: 'en', marketing_opt_in: false, email_verified: true, has_google: false, permissions: ['support.assign'] };
const messages = [
  { id: 1, sender_type: 'customer', body: 'Where is my delivery?', created_at: '2026-12-01T10:00:00Z' },
  { id: 2, sender_type: 'note', body: 'Check the tracking page.', created_at: '2026-12-01T10:02:00Z' },
  { id: 3, sender_type: 'staff', body: 'I am checking this for you.', created_at: '2026-12-01T10:03:00Z' },
];
const response = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

describe('admin support inbox', () => {
  beforeEach(() => {
    storage.adminToken = 'staff-support-token';
  });

  it('shows the complete chat history and sends a customer reply', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.endsWith('/admin/support/conversations/14/reply')) {
        return response({ data: { id: 4, sender_type: 'staff', body: 'Thanks for waiting.', created_at: '2026-12-01T10:05:00Z' } }, 201);
      }
      if (url.endsWith('/admin/support/conversations/14')) {
        return response({ data: { id: 14, name: 'Sam Customer', email: 'sam@example.com', status: 'open', messages } });
      }
      return response({ data: [{ id: 14, name: 'Sam Customer', email: 'sam@example.com', subject: 'Delivery question', status: 'open', unread_count: 1 }] });
    });
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });

    render(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={['/admin/support']}>
          <Routes><Route path="/admin" element={<Outlet context={{ user: agent }} />}><Route path="support" element={<AdminSupportInbox />} /></Route></Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(await screen.findByText('Where is my delivery?')).toBeTruthy();
    expect(screen.getByText('Check the tracking page.')).toBeTruthy();
    expect(screen.getByText('I am checking this for you.')).toBeTruthy();
    fireEvent.change(screen.getByPlaceholderText('💬 Write a helpful reply to the customer…'), { target: { value: 'Thanks for waiting.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send reply' }));

    await waitFor(() => expect(fetchMock.mock.calls.some(([url]) => String(url).endsWith('/admin/support/conversations/14/reply'))).toBe(true));
    const request = fetchMock.mock.calls.find(([url]) => String(url).endsWith('/admin/support/conversations/14/reply'));
    expect(JSON.parse(String(request?.[1]?.body))).toEqual({ message: 'Thanks for waiting.', internal: false });
  });
});
