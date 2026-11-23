import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { SidebarNav } from '../SidebarNav';

const mockLogout = vi.fn().mockResolvedValue(undefined);
const completionBadgeState = { value: true };

vi.mock('../../../contexts/AuthContext', () => ({
  useAuth: () => ({
    authEnabled: true,
    logout: mockLogout,
  }),
}));

vi.mock('../../../stores/agentChatStore', () => ({
  useAgentChatStore: (selector: (state: { completionBadge: boolean }) => unknown) =>
    selector({ completionBadge: completionBadgeState.value }),
}));

describe('SidebarNav', () => {
  it('groups the existing routes without removing them', () => {
    render(<MemoryRouter initialEntries={['/']}><SidebarNav /></MemoryRouter>);
    expect(screen.getByRole('link', { name: '首页' })).toHaveAttribute('href', '/');
    fireEvent.click(screen.getByRole('button', { name: '发现机会' }));
    expect(screen.getByRole('link', { name: '选股' })).toHaveAttribute('href', '/screening');
    expect(screen.getByRole('link', { name: '资讯' })).toHaveAttribute('href', '/intelligence');
    fireEvent.click(screen.getByRole('button', { name: '分析研究' }));
    expect(screen.getByRole('link', { name: '问股' })).toHaveAttribute('href', '/chat');
    expect(screen.getByRole('link', { name: '研究能力' })).toHaveAttribute('href', '/skills');
    fireEvent.click(screen.getByRole('button', { name: '系统' }));
    expect(screen.getByRole('link', { name: '界面偏好' })).toHaveAttribute('href', '/appearance');
    expect(screen.getByRole('link', { name: '接入与配置' })).toHaveAttribute('href', '/settings');
  });

  it('shows the shared completion badge only when chat completion is pending', () => {
    completionBadgeState.value = true;

    const { rerender } = render(
      <MemoryRouter initialEntries={['/chat']}>
        <SidebarNav />
      </MemoryRouter>,
    );

    expect(screen.getByTestId('chat-completion-badge')).toBeInTheDocument();
    expect(screen.getByLabelText('问股有新消息')).toBeInTheDocument();

    completionBadgeState.value = false;
    rerender(
      <MemoryRouter initialEntries={['/chat']}>
        <SidebarNav />
      </MemoryRouter>,
    );

    expect(screen.queryByTestId('chat-completion-badge')).not.toBeInTheDocument();
  });

  it('keeps appearance available when the sidebar is collapsed', () => {
    render(
      <MemoryRouter initialEntries={['/']}>
        <SidebarNav collapsed />
      </MemoryRouter>,
    );

    expect(screen.getByRole('link', { name: '界面偏好' })).toHaveAttribute('href', '/appearance');
  });

  it('renders the alerts navigation item and marks it active', () => {
    render(
      <MemoryRouter initialEntries={['/alerts']}>
        <SidebarNav />
      </MemoryRouter>,
    );

    const alertsLink = screen.getByRole('link', { name: '告警' });
    expect(alertsLink).toHaveAttribute('href', '/alerts');
    expect(alertsLink).toHaveClass('font-medium');
  });

  it('renders the AI signals navigation item and marks it active', () => {
    render(
      <MemoryRouter initialEntries={['/decision-signals']}>
        <SidebarNav />
      </MemoryRouter>,
    );

    const signalsLink = screen.getByRole('link', { name: 'AI 建议' });
    expect(signalsLink).toHaveAttribute('href', '/decision-signals');
    expect(signalsLink).toHaveClass('font-medium');
  });

  it('renders the data center navigation item and marks it active', () => {
    render(
      <MemoryRouter initialEntries={['/data']}>
        <SidebarNav />
      </MemoryRouter>,
    );

    const link = screen.getByRole('link', { name: '数据状态' });
    expect(link).toHaveAttribute('href', '/data');
    expect(link).toHaveClass('font-medium');
  });

  it('keeps rail controls outside the scrollable navigation links', () => {
    render(<MemoryRouter><SidebarNav variant="rail" /></MemoryRouter>);

    const nav = screen.getByRole('navigation', { name: '主导航' });
    expect(nav).toHaveClass('min-h-0', 'overflow-y-auto');
    expect(nav).not.toContainElement(screen.getByRole('button', { name: '退出' }));
    expect(screen.getByRole('link', { name: '接入与配置' })).toHaveClass('shrink-0');
  });

  it.each(['/settings?category=system', '/settings/'])(
    'explicitly confirms settings draft loss before logout at %s', async (path) => {
      mockLogout.mockClear();
      render(<MemoryRouter initialEntries={[path]}><SidebarNav /></MemoryRouter>);
      fireEvent.click(screen.getByRole('button', { name: '退出' }));
      expect(await screen.findByText(/退出会丢弃本页未保存的设置/)).toBeInTheDocument();
      expect(screen.getByText(/已发出的保存请求不会因退出而撤销/)).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: '取消' }));
      expect(mockLogout).not.toHaveBeenCalled();
      fireEvent.click(screen.getByRole('button', { name: '退出' }));
      fireEvent.click(screen.getByRole('button', { name: '确认退出' }));
      expect(mockLogout).toHaveBeenCalledTimes(1);
    },
  );

  it('opens the logout confirmation and confirms logout', async () => {
    render(
      <MemoryRouter initialEntries={['/chat']}>
        <SidebarNav />
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole('button', { name: '退出' }));

    expect(await screen.findByRole('heading', { name: '退出登录' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '确认退出' }));
    expect(mockLogout).toHaveBeenCalled();
  });
});
