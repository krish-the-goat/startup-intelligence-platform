import { render, screen } from '@testing-library/react';
import CompanyCard from '../CompanyCard';
import { describe, it, expect, vi } from 'vitest';
import { BrowserRouter } from 'react-router-dom';

describe('CompanyCard', () => {
  it('renders company name', () => {
    const entry = {
      id: '1',
      company: { id: 'c1', name: 'Test Corp', domain: 'test.com', status: 'ready', description: '' },
      status: 'active'
    };
    render(
      <BrowserRouter>
        {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
        <CompanyCard entry={entry as any} onDelete={vi.fn()} />
      </BrowserRouter>
    );
    expect(screen.getByText('Test Corp')).toBeDefined();
  });
});
