import { render, screen } from '@testing-library/react';
import { MemoryRouter, Outlet, Route, Routes } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { AccountLayout } from '@/pages/Account';

vi.mock('@/context/AuthContext', () => ({
  useAuth: () => ({ user: { name: 'Taylor Customer', email: 'taylor@example.com', email_verified: true }, logout: vi.fn() }),
}));

describe('customer account layout', () => {
  it('shows the customer identity and account sections in the sidebar', () => {
    render(
      <MemoryRouter initialEntries={['/account']}>
        <Routes><Route path="/account" element={<AccountLayout />}><Route index element={<Outlet />} /></Route></Routes>
      </MemoryRouter>,
    );

    expect(screen.getByText('Taylor Customer')).toBeTruthy();
    expect(screen.getByText('taylor@example.com')).toBeTruthy();
    expect(screen.getByRole('link', { name: /addresses/i })).toBeTruthy();
    expect(screen.getByRole('link', { name: /profile/i })).toBeTruthy();
    expect(screen.getByRole('link', { name: /dashboard/i })).toBeTruthy();
    expect(screen.getByRole('link', { name: /my orders/i })).toBeTruthy();
  });
});
