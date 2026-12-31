import React, { useEffect, useState } from 'react';
import {
  Bell,
  Calendar,
  ChevronRight,
  Home,
  LogOut,
  Plus,
  ScrollText,
  Shield,
  Shuffle,
  Sliders,
  Sparkles,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import { Team } from '../types';
import { BrandLogo } from './BrandLogo';
import { CrestAvatar } from './CrestAvatar';

export type NavTabId =
  | 'home'
  | 'championships'
  | 'rachao'
  | 'agenda'
  | 'teams'
  | 'notifications'
  | 'sponsors'
  | 'updates'
  | 'admin'
  | 'team-setup';

export type ChampStatusFilter = 'open' | 'ongoing' | 'finished';

export interface GroupedNavChild {
  id: string;
  label: string;
  hint: string;
  tab: NavTabId;
  champFilter?: ChampStatusFilter;
  badge?: number;
  tag?: string;
  active: boolean;
  onSelect: () => void;
}

export interface GroupedNavGroup {
  id: string;
  label: string;
  summary: string;
  Icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  items: GroupedNavChild[];
}

export interface GroupedNavPanelProps {
  appName: string;
  activeTab: NavTabId;
  activeChampFilter?: ChampStatusFilter | null;
  unreadCount: number;
  canAccessAura: boolean;
  canCreateChampionships: boolean;
  isGlobalAdminSession: boolean;
  hasTeam: boolean;
  myTeam: Team | null;
  displayName: string;
  roleLabel: string;
  onNavigateHome: () => void;
  onNavigateTab: (tab: NavTabId) => void;
  onOpenChampionshipsFilter: (status: ChampStatusFilter) => void;
  onPrimaryAction: () => void;
  onCreateOrEditTeam: () => void;
  onSignOut: () => void;
  onCloseDrawer?: () => void;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'AF';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] || ''}${parts[parts.length - 1][0] || ''}`.toUpperCase();
}

export function buildNavGroups({
  activeTab,
  activeChampFilter,
  unreadCount,
  canAccessAura,
  isGlobalAdminSession,
  hasTeam,
  onNavigateTab,
  onOpenChampionshipsFilter,
  onCreateOrEditTeam,
}: Pick<
  GroupedNavPanelProps,
  | 'activeTab'
  | 'activeChampFilter'
  | 'unreadCount'
  | 'canAccessAura'
  | 'isGlobalAdminSession'
  | 'hasTeam'
  | 'onNavigateTab'
  | 'onOpenChampionshipsFilter'
  | 'onCreateOrEditTeam'
>): GroupedNavGroup[] {
  const currentChampFilter: ChampStatusFilter = activeChampFilter || 'open';

  const groups: GroupedNavGroup[] = [
    {
      id: 'competicoes',
      label: 'Campeonatos',
      summary: 'Inscrições, placares e datas',
      Icon: Trophy,
      items: [
        {
          id: 'champ-open',
          label: 'Inscrever em torneio',
          hint: 'Ver vagas abertas',
          tab: 'championships',
          champFilter: 'open',
          active: activeTab === 'championships' && currentChampFilter === 'open',
          onSelect: () => onOpenChampionshipsFilter('open'),
        },
        {
          id: 'champ-ongoing',
          label: 'Jogos e tabelas',
          hint: 'Placares e classificação',
          tab: 'championships',
          champFilter: 'ongoing',
          active: activeTab === 'championships' && currentChampFilter === 'ongoing',
          onSelect: () => onOpenChampionshipsFilter('ongoing'),
        },
        {
          id: 'champ-finished',
          label: 'Campeões passados',
          hint: 'Torneios já encerrados',
          tab: 'championships',
          champFilter: 'finished',
          active: activeTab === 'championships' && currentChampFilter === 'finished',
          onSelect: () => onOpenChampionshipsFilter('finished'),
        },
        {
          id: 'agenda',
          label: 'Próximos jogos',
          hint: 'Dia, hora e local',
          tab: 'agenda',
          active: activeTab === 'agenda',
          onSelect: () => onNavigateTab('agenda'),
        },
      ],
    },
    {
      id: 'quadra',
      label: 'Meu Time e Rachão',
      summary: 'Elenco, sorteio e clubes',
      Icon: Users,
      items: [
        {
          id: 'my-team',
          label: hasTeam ? 'Editar meu time' : 'Criar meu time',
          hint: hasTeam ? 'Escudo e jogadores' : 'Cadastrar escudo e elenco',
          tab: 'team-setup',
          active: activeTab === 'team-setup',
          onSelect: () => onCreateOrEditTeam(),
        },
        {
          id: 'rachao',
          label: 'Sortear rachão',
          hint: 'Dividir times na hora',
          tab: 'rachao',
          tag: 'Beta',
          active: activeTab === 'rachao',
          onSelect: () => onNavigateTab('rachao'),
        },
        ...(canAccessAura
          ? [
              {
                id: 'teams-dir',
                label: 'Todos os times',
                hint: 'Equipes cadastradas',
                tab: 'teams' as const,
                active: activeTab === 'teams',
                onSelect: () => onNavigateTab('teams'),
              },
            ]
          : []),
      ],
    },
    {
      id: 'comunidade',
      label: 'Avisos e Parceiros',
      summary: 'Recados, apoios e novidades',
      Icon: Sparkles,
      items: [
        {
          id: 'notifications',
          label: 'Avisos',
          hint: 'Recados e resultados',
          tab: 'notifications',
          badge: unreadCount,
          active: activeTab === 'notifications',
          onSelect: () => onNavigateTab('notifications'),
        },
        {
          id: 'sponsors',
          label: 'Patrocinadores',
          hint: 'Quem apoia os torneios',
          tab: 'sponsors',
          active: activeTab === 'sponsors',
          onSelect: () => onNavigateTab('sponsors'),
        },
        {
          id: 'updates',
          label: 'O que mudou',
          hint: 'Novidades do aplicativo',
          tab: 'updates',
          active: activeTab === 'updates',
          onSelect: () => onNavigateTab('updates'),
        },
      ],
    },
  ];

  if (isGlobalAdminSession) {
    groups.push({
      id: 'sistema',
      label: 'Administração',
      summary: 'Regras e controle geral',
      Icon: Shield,
      items: [
        {
          id: 'admin-panel',
          label: 'Configurar app',
          hint: 'Permissões e sistema',
          tab: 'admin',
          active: activeTab === 'admin',
          onSelect: () => onNavigateTab('admin'),
        },
      ],
    });
  }

  return groups;
}

export function getActiveBreadcrumb(
  activeTab: NavTabId,
  activeChampFilter?: ChampStatusFilter | null,
  hasTeam = false
): { group: string; page: string } {
  switch (activeTab) {
    case 'championships':
      if (activeChampFilter === 'ongoing') return { group: 'Campeonatos', page: 'Jogos e tabelas' };
      if (activeChampFilter === 'finished') return { group: 'Campeonatos', page: 'Campeões passados' };
      return { group: 'Campeonatos', page: 'Inscrever em torneio' };
    case 'agenda':
      return { group: 'Campeonatos', page: 'Próximos jogos' };
    case 'team-setup':
      return {
        group: 'Meu Time e Rachão',
        page: hasTeam ? 'Editar meu time' : 'Criar meu time',
      };
    case 'rachao':
      return { group: 'Meu Time e Rachão', page: 'Sortear rachão' };
    case 'teams':
      return { group: 'Meu Time e Rachão', page: 'Todos os times' };
    case 'notifications':
      return { group: 'Avisos e Parceiros', page: 'Avisos' };
    case 'sponsors':
      return { group: 'Avisos e Parceiros', page: 'Patrocinadores' };
    case 'updates':
      return { group: 'Avisos e Parceiros', page: 'O que mudou' };
    case 'admin':
      return { group: 'Administração', page: 'Configurar app' };
    case 'home':
    default:
      return { group: 'Início', page: 'Resumo geral' };
  }
}

export function GroupedNavPanel({
  appName,
  activeTab,
  activeChampFilter = null,
  unreadCount,
  canAccessAura,
  canCreateChampionships,
  isGlobalAdminSession,
  hasTeam,
  myTeam,
  displayName,
  roleLabel,
  onNavigateHome,
  onNavigateTab,
  onOpenChampionshipsFilter,
  onPrimaryAction,
  onCreateOrEditTeam,
  onSignOut,
  onCloseDrawer,
}: GroupedNavPanelProps) {
  const groups = buildNavGroups({
    activeTab,
    activeChampFilter,
    unreadCount,
    canAccessAura,
    isGlobalAdminSession,
    hasTeam,
    onNavigateTab,
    onOpenChampionshipsFilter,
    onCreateOrEditTeam,
  });

  const activeGroupId =
    groups.find((g) => g.items.some((item) => item.active))?.id || null;

  const [expandedGroupIds, setExpandedGroupIds] = useState<string[]>(() =>
    activeGroupId ? [activeGroupId] : ['competicoes']
  );

  useEffect(() => {
    if (!activeGroupId) return;
    setExpandedGroupIds((prev) =>
      prev.includes(activeGroupId) ? prev : [...prev, activeGroupId]
    );
  }, [activeGroupId]);

  const toggleGroup = (groupId: string) => {
    setExpandedGroupIds((prev) =>
      prev.includes(groupId)
        ? prev.filter((id) => id !== groupId)
        : [...prev, groupId]
    );
  };

  const handleAction = (fn: () => void) => {
    fn();
    onCloseDrawer?.();
  };

  const primaryActionLabel = canCreateChampionships
    ? 'Criar campeonato'
    : hasTeam
    ? 'Entrar em torneio'
    : 'Criar meu time';

  return (
    <div className="aura-grouped-sidebar flex flex-col h-full select-none">
      {/* Top Row — height matches main top bar (60px) for clean architectural alignment */}
      <div className="h-[56px] lg:h-[60px] flex items-center justify-between gap-2 px-4 border-b border-[var(--app-border)] shrink-0">
        <button
          type="button"
          onClick={() => handleAction(onNavigateHome)}
          className="flex items-center gap-2.5 min-w-0 cursor-pointer"
        >
          <BrandLogo variant="mark" className="w-[26px] h-[26px] shrink-0" />
          <span className="font-display text-[19px] font-bold tracking-[0.04em] text-[var(--app-text)] truncate whitespace-nowrap leading-none">
            {appName}
          </span>
        </button>

        <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            onClick={() => handleAction(() => onNavigateTab('notifications'))}
            aria-label={unreadCount > 0 ? `Avisos (${unreadCount} não lidos)` : 'Avisos'}
            title="Avisos"
            className="relative h-9 w-9 rounded-lg flex items-center justify-center text-[var(--app-muted)] hover:text-[var(--app-text)] hover:bg-[var(--app-surface-hover)] transition-colors cursor-pointer"
          >
            <Bell className="w-[17px] h-[17px]" strokeWidth={1.9} />
            {unreadCount > 0 && (
              <span className="absolute top-1 right-1 min-w-[14px] h-[14px] px-0.5 rounded-full bg-[#F5B700] text-[#0B0E14] text-[9px] font-extrabold leading-none flex items-center justify-center tabular-nums">
                {unreadCount > 9 ? '9+' : unreadCount}
              </span>
            )}
          </button>

          {onCloseDrawer && (
            <button
              type="button"
              onClick={onCloseDrawer}
              aria-label="Fechar menu"
              className="h-9 w-9 rounded-lg flex items-center justify-center text-[var(--app-muted)] hover:text-[var(--app-text)] hover:bg-[var(--app-surface-hover)] transition-colors cursor-pointer lg:hidden"
            >
              <X className="w-[18px] h-[18px]" strokeWidth={1.9} />
            </button>
          )}
        </div>
      </div>

      {/* Primary CTA */}
      <div className="px-3.5 pt-3.5 pb-2 shrink-0">
        <button
          type="button"
          onClick={() => handleAction(onPrimaryAction)}
          className="aura-sidebar-cta w-full h-10 px-3.5 rounded-lg text-[13px] font-bold flex items-center justify-center gap-1.5 transition-colors active:scale-[0.99] whitespace-nowrap cursor-pointer"
        >
          <Plus className="w-4 h-4 shrink-0" strokeWidth={2.5} />
          <span>{primaryActionLabel}</span>
        </button>
      </div>

      {/* Scrollable Navigation Groups */}
      <nav
        aria-label="Menu de grupos"
        className="flex-1 overflow-y-auto px-2.5 py-2 space-y-0.5 scroll-touch"
      >
        {/* Top-level Home */}
        <button
          type="button"
          onClick={() => handleAction(onNavigateHome)}
          aria-current={activeTab === 'home' ? 'page' : undefined}
          className={`w-full py-2 px-2.5 rounded-lg flex items-center gap-2.5 text-left transition-colors cursor-pointer ${
            activeTab === 'home'
              ? 'aura-nav-item-active'
              : 'text-[var(--app-muted)] hover:text-[var(--app-text)] hover:bg-[var(--app-surface-hover)]'
          }`}
        >
          <Home
            className={`w-[17px] h-[17px] shrink-0 ${
              activeTab === 'home' ? 'aura-nav-accent-text' : 'opacity-80'
            }`}
            strokeWidth={activeTab === 'home' ? 2.2 : 1.85}
          />
          <span className="min-w-0 flex flex-col">
            <span
              className={`text-[13.5px] leading-tight truncate ${
                activeTab === 'home' ? 'font-semibold text-[var(--app-text)]' : 'font-medium'
              }`}
            >
              Início
            </span>
            <span className="text-[11px] leading-tight text-[var(--app-muted)] truncate mt-0.5">
              Resumo do seu time
            </span>
          </span>
        </button>

        {/* Subtle divider */}
        <div className="h-px bg-[var(--app-border)]/70 mx-2 my-2" aria-hidden="true" />

        {/* Collapsible Groups */}
        <div className="space-y-1">
          {groups.map((group) => {
            const isExpanded = expandedGroupIds.includes(group.id);
            const hasActiveChild = group.items.some((item) => item.active);
            const activeChildIndex = group.items.findIndex((item) => item.active);
            const Icon = group.Icon;

            return (
              <div key={group.id}>
                <button
                  type="button"
                  aria-expanded={isExpanded}
                  onClick={() => toggleGroup(group.id)}
                  className={`w-full py-2 px-2.5 rounded-lg flex items-center justify-between gap-2 text-left transition-colors cursor-pointer ${
                    hasActiveChild || isExpanded
                      ? 'text-[var(--app-text)] hover:bg-[var(--app-surface-hover)]/60'
                      : 'text-[var(--app-muted)] hover:text-[var(--app-text)] hover:bg-[var(--app-surface-hover)]'
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Icon
                      className={`w-[17px] h-[17px] shrink-0 transition-colors ${
                        hasActiveChild ? 'aura-nav-accent-text' : 'opacity-80'
                      }`}
                      strokeWidth={hasActiveChild ? 2.2 : 1.85}
                    />
                    <span className="min-w-0 flex flex-col">
                      <span
                        className={`text-[13.5px] leading-tight truncate ${
                          hasActiveChild || isExpanded ? 'font-semibold text-[var(--app-text)]' : 'font-medium'
                        }`}
                      >
                        {group.label}
                      </span>
                      <span className="text-[11px] leading-tight text-[var(--app-muted)] truncate mt-0.5">
                        {group.summary}
                      </span>
                    </span>
                  </span>
                  <ChevronRight
                    className={`w-3.5 h-3.5 shrink-0 transition-transform duration-200 ${
                      isExpanded ? 'rotate-90' : 'rotate-0'
                    } ${hasActiveChild ? 'aura-nav-accent-text' : 'opacity-55'}`}
                    strokeWidth={2.2}
                  />
                </button>

                {/* Smooth Grid-Row Accordion Collapse */}
                <div
                  className={`aura-accordion ${isExpanded ? 'is-open' : ''}`}
                  aria-hidden={!isExpanded}
                >
                  <div className="overflow-hidden">
                    <ul className="relative ml-[18px] pt-0.5 pb-1.5 space-y-0.5">
                      {group.items.map((item, idx) => {
                        const isLast = idx === group.items.length - 1;
                        const isTrunkActive =
                          activeChildIndex !== -1 && idx < activeChildIndex;
                        const isBranchActive = item.active;

                        return (
                          <li key={item.id} className="relative pl-4">
                            <span
                              aria-hidden="true"
                              className={`aura-tree-trunk-top ${
                                isTrunkActive || isBranchActive ? 'is-active' : ''
                              }`}
                            />
                            {!isLast && (
                              <span
                                aria-hidden="true"
                                className={`aura-tree-trunk-bottom ${
                                  isTrunkActive ? 'is-active' : ''
                                }`}
                              />
                            )}
                            <span
                              aria-hidden="true"
                              className={`aura-tree-branch ${
                                isBranchActive ? 'is-active' : ''
                              }`}
                            />

                            <button
                              type="button"
                              tabIndex={isExpanded ? 0 : -1}
                              aria-current={item.active ? 'page' : undefined}
                              onClick={() => handleAction(item.onSelect)}
                              className={`w-full min-h-[44px] py-2 px-2.5 rounded-lg flex items-center justify-between gap-2 text-left transition-colors cursor-pointer ${
                                item.active
                                  ? 'aura-nav-item-active'
                                  : 'text-[var(--app-muted)] hover:text-[var(--app-text)] hover:bg-[var(--app-surface-hover)]'
                              }`}
                            >
                              <span className="min-w-0 flex flex-col">
                                <span
                                  className={`text-[13px] leading-tight truncate flex items-center gap-1.5 ${
                                    item.active ? 'font-semibold text-[var(--app-text)]' : 'font-medium'
                                  }`}
                                >
                                  <span className="truncate">{item.label}</span>
                                  {item.tag && (
                                    <span className="px-1.5 py-0.5 rounded bg-[#F5B700]/15 border border-[#F5B700]/35 text-[9px] font-bold uppercase tracking-wider text-[#F5B700] leading-none shrink-0">
                                      {item.tag}
                                    </span>
                                  )}
                                </span>
                                <span className="text-[10.5px] leading-tight text-[var(--app-muted)] truncate mt-0.5">
                                  {item.hint}
                                </span>
                              </span>
                              {item.badge && item.badge > 0 ? (
                                <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-[#F5B700] text-[#0B0E14] text-[10px] font-extrabold leading-none flex items-center justify-center tabular-nums shrink-0">
                                  {item.badge > 9 ? '9+' : item.badge}
                                </span>
                              ) : null}
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </nav>

      {/* Quiet Account Footer */}
      <div className="border-t border-[var(--app-border)] px-3.5 py-3 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          {myTeam ? (
            <div className="shrink-0">
              <CrestAvatar
                crestType={myTeam.crestType}
                crestImageUrl={myTeam.crestImageUrl}
                crestBuilder={myTeam.crestBuilder}
                teamName={myTeam.name}
                size="sm"
              />
            </div>
          ) : (
            <div className="w-8 h-8 rounded-full bg-[var(--app-surface-hover)] border border-[var(--app-border)] flex items-center justify-center text-[11px] font-bold text-[var(--app-text)] shrink-0">
              {getInitials(displayName)}
            </div>
          )}
          <div className="min-w-0">
            <p className="text-[12.5px] font-semibold text-[var(--app-text)] truncate leading-tight">
              {displayName}
            </p>
            <p className="text-[11px] text-[var(--app-muted)] truncate leading-tight mt-0.5">
              {roleLabel}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => handleAction(onSignOut)}
          aria-label="Sair da conta"
          title="Sair"
          className="h-9 w-9 rounded-lg flex items-center justify-center text-[var(--app-muted)] hover:text-[#EF4444] hover:bg-[#EF4444]/10 transition-colors shrink-0 cursor-pointer"
        >
          <LogOut className="w-[15px] h-[15px]" strokeWidth={1.9} />
        </button>
      </div>
    </div>
  );
}

interface MobileNavDrawerProps extends GroupedNavPanelProps {
  open: boolean;
  onClose: () => void;
}

export function MobileNavDrawer({ open, onClose, ...panelProps }: MobileNavDrawerProps) {
  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', handleKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 lg:hidden flex"
      role="dialog"
      aria-modal="true"
      aria-label="Menu de navegação"
    >
      <div
        className="fixed inset-0 bg-black/55 backdrop-blur-xs transition-opacity"
        onClick={onClose}
        aria-hidden="true"
      />
      <aside className="relative z-10 w-[min(292px,84vw)] max-w-full h-full pt-safe pb-safe pl-safe bg-[var(--app-bg-soft)] border-r border-[var(--app-border)] shadow-2xl flex flex-col aura-drawer-enter">
        <GroupedNavPanel {...panelProps} onCloseDrawer={onClose} />
      </aside>
    </div>
  );
}

export const MOBILE_ICON_MAP = {
  home: Home,
  championships: Trophy,
  rachao: Shuffle,
  agenda: Calendar,
  teams: Users,
  notifications: Bell,
  sponsors: Sparkles,
  updates: ScrollText,
  admin: Sliders,
} as const;
