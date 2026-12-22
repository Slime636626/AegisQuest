import { t, ll, type Locale } from './lib/i18n';
import { icons } from './components/icons';
import { LocalAgentBridge } from './bridge/LocalAgentBridge';
import { createInitialChildState } from './data/child-state';
import {
  type ChildLauncherState,
  type QuestType,
  xpPercent,
  getLockMessage,
  submitQuestProof,
  redeemReward,
} from './lib/launcher-logic';

function esc(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function mountChildLauncher(root: HTMLElement): void {
  const bridge = new LocalAgentBridge();
  let state: ChildLauncherState = {
    ...createInitialChildState(),
    agentTransport: bridge.detectTransport(),
  };
  let toastTimer: number | undefined;

  const showToast = (msg: string): void => {
    state = { ...state, toast: msg };
    render();
    if (toastTimer) window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => {
      state = { ...state, toast: null };
      render();
    }, 2600);
  };

  const renderApps = (): string => {
    const L = state.locale;
    return `
      <section class="grid-3" aria-label="${esc(ll(L, 'apps'))}">
        ${state.apps
          .map(
            (app) => `
              <article class="card ${app.locked ? 'locked' : ''}">
                <div class="row">
                  <div class="row-wrap">
                    <div class="app-icon">${app.locked ? icons.lock(20) : icons.play(18)}</div>
                    <div>
                      <div style="font-weight:700;font-size:15px">${esc(app.name)}</div>
                      <div style="font-size:12px;color:var(--text-muted)">${esc(app.category)}</div>
                    </div>
                  </div>
                </div>

                ${
                  app.locked
                    ? `
                      <div class="lock-reason">${esc(getLockMessage(L, app.lockReason))}</div>
                      <button class="btn" data-action="open-ask" data-app="${esc(app.name)}">
                        ${icons.message(15)} ${esc(ll(L, 'askParent'))}
                      </button>
                    `
                    : `
                      <button class="btn btn-victory" data-action="launch-app" data-app="${esc(app.id)}" data-name="${esc(app.name)}">
                        ${icons.play(14)} ${esc(ll(L, 'launch'))}
                      </button>
                    `
                }
              </article>
            `,
          )
          .join('')}
      </section>
    `;
  };

  const renderQuests = (): string => {
    const L = state.locale;
    const filters: ('ALL' | QuestType)[] = ['ALL', 'DAILY', 'PHOTO_PROOF', 'EDUCATION'];
    const visible =
      state.questFilter === 'ALL'
        ? state.quests
        : state.quests.filter((q) => q.type === state.questFilter);

    return `
      <div class="row-wrap">
        ${filters
          .map(
            (f) => `<button class="tab-btn ${state.questFilter === f ? 'active' : ''}" data-action="filter-quest" data-filter="${f}">${f === 'ALL' ? esc(ll(L, 'allQuests')) : esc(f.replace('_', ' '))}</button>`,
          )
          .join('')}
      </div>

      <section class="grid-2" aria-label="${esc(t(L, 'child.quests'))}">
        ${visible
          .map(
            (q) => `
              <article class="card">
                <div class="row">
                  <span class="quest-badge">${esc(q.type.replace('_', ' '))}</span>
                  ${
                    q.status === 'pending'
                      ? `<span class="status-pending">${esc(ll(L, 'pendingApproval'))}</span>`
                      : q.status === 'completed'
                        ? `<span class="status-done">${icons.check(13)} Done</span>`
                        : `<span class="tabular" style="font-size:12px;color:var(--coins);font-weight:700">+${q.rewardCoins} ${esc(t(L, 'child.coins'))} · +${q.rewardXp} XP</span>`
                  }
                </div>

                <h3 style="margin:2px 0;font-size:16px">${esc(q.title)}</h3>

                <div class="bar-box" style="padding:8px 10px">
                  <div class="bar-label">
                    <span>Progress</span>
                    <strong class="tabular">${q.progressPercent}%</strong>
                  </div>
                  <div class="track">
                    <div class="fill" style="width:${q.progressPercent}%;background:${q.status === 'pending' ? 'var(--gold)' : 'var(--xp)'}"></div>
                  </div>
                </div>

                <div class="row-wrap" style="justify-content:space-between">
                  <span class="tabular" style="font-size:12px;color:var(--online);font-weight:600">+${q.rewardMinutes} min</span>
                  ${
                    q.status === 'available'
                      ? `<button class="btn btn-gold" data-action="submit-quest" data-id="${esc(q.id)}">
                           ${icons.camera(15)} ${esc(t(L, 'child.submitProof'))}
                         </button>`
                      : `<span style="font-size:12px;color:var(--text-muted)">${icons.check(13)} ${esc(ll(L, 'photoAttached'))}</span>`
                  }
                </div>
              </article>
            `,
          )
          .join('')}
      </section>
    `;
  };

  const renderShop = (): string => {
    const L = state.locale;
    return `
      <section class="grid-2" aria-label="${esc(t(L, 'child.shop'))}">
        ${state.rewards
          .map((rw) => {
            const capped = rw.claimedToday >= rw.dailyCap;
            const cantAfford = state.coins < rw.costCoins;
            return `
              <article class="card">
                <div class="row">
                  <span class="stat-pill" style="color:${rw.kind === 'instant' ? 'var(--online)' : 'var(--gold)'}">
                    ${esc(rw.kind === 'instant' ? ll(L, 'instantReward') : ll(L, 'realWorldReward'))}
                  </span>
                  <span class="tabular" style="font-size:12px;color:var(--text-muted)">
                    ${rw.claimedToday}/${rw.dailyCap} today
                  </span>
                </div>

                <h3 style="margin:2px 0;font-size:16px">${esc(rw.title)}</h3>

                <div class="row">
                  <span class="stat-pill stat-coins tabular">${icons.coin(14)} ${rw.costCoins}</span>
                  ${
                    rw.pendingApproval
                      ? `<span class="status-pending">${esc(ll(L, 'pendingApproval'))}</span>`
                      : `<button
                           class="btn ${rw.kind === 'instant' ? 'btn-victory' : 'btn-gold'}"
                           data-action="redeem"
                           data-id="${esc(rw.id)}"
                           ${capped || cantAfford ? 'disabled' : ''}
                         >
                           ${capped ? esc(ll(L, 'dailyCapReached')) : esc(ll(L, 'redeem'))}
                         </button>`
                  }
                </div>
              </article>
            `;
          })
          .join('')}
      </section>
    `;
  };

  const render = (): void => {
    const L = state.locale;
    const xpPct = xpPercent(state);
    const sharedPct = Math.min(100, Math.round((state.sharedRemainingMinutes / state.sharedLimitMinutes) * 100));
    const devicePct = Math.min(100, Math.round((state.deviceRemainingMinutes / state.deviceLimitMinutes) * 100));

    const content =
      state.activeTab === 'apps'
        ? renderApps()
        : state.activeTab === 'quests'
          ? renderQuests()
          : renderShop();

    root.innerHTML = `
      <div class="container">
        <header class="hero-header">
          <div class="hero-top">
            <div class="avatar-group">
              <div class="avatar">${icons.shield(26)}</div>
              <div>
                <h1 class="hero-name">${esc(state.heroName)} · ${esc(t(L, 'child.title'))}</h1>
                <div class="hero-meta">
                  <span class="stat-pill stat-xp tabular">${icons.sparkles(13)} ${esc(t(L, 'child.level', { level: state.level }))}</span>
                  <span class="stat-pill stat-streak tabular">${icons.flame(13)} ${esc(t(L, 'child.streak', { days: state.streakDays }))}</span>
                  <span class="stat-pill stat-coins tabular">${icons.coin(13)} ${state.coins} ${esc(t(L, 'child.coins'))}</span>
                  <span class="stat-pill stat-online">IPC: ${esc(state.agentTransport)}</span>
                </div>
              </div>
            </div>

            <div class="row-wrap">
              <button class="btn btn-gold" data-action="open-ask" data-app="General">
                ${icons.message(15)} ${esc(ll(L, 'askParent'))}
              </button>
              <div class="lang-switch" role="group" aria-label="Language switcher">
                <button class="lang-btn ${L === 'sk' ? 'active' : ''}" data-action="set-locale" data-locale="sk">SK</button>
                <button class="lang-btn ${L === 'en' ? 'active' : ''}" data-action="set-locale" data-locale="en">EN</button>
              </div>
            </div>
          </div>

          <div class="bars-grid">
            <div class="bar-box">
              <div class="bar-label">
                <span>XP</span>
                <strong class="tabular" style="color:var(--xp)">${state.xp} / ${state.xpToNextLevel}</strong>
              </div>
              <div class="track"><div class="fill" style="width:${xpPct}%;background:var(--xp)"></div></div>
            </div>

            <div class="bar-box">
              <div class="bar-label">
                <span>${esc(ll(L, 'sharedLeft'))}</span>
                <strong class="tabular" style="color:var(--online)">${state.sharedRemainingMinutes} min</strong>
              </div>
              <div class="track"><div class="fill" style="width:${sharedPct}%;background:var(--online)"></div></div>
            </div>

            <div class="bar-box">
              <div class="bar-label">
                <span>${esc(ll(L, 'deviceLeft'))}</span>
                <strong class="tabular" style="color:var(--gold)">${state.deviceRemainingMinutes} min</strong>
              </div>
              <div class="track"><div class="fill" style="width:${devicePct}%;background:var(--gold)"></div></div>
            </div>
          </div>
        </header>

        <div class="tabs-row">
          <nav class="tabs" aria-label="Launcher sections">
            <button class="tab-btn ${state.activeTab === 'apps' ? 'active' : ''}" data-action="tab" data-tab="apps">
              ${icons.grid(16)} ${esc(ll(L, 'apps'))}
            </button>
            <button class="tab-btn ${state.activeTab === 'quests' ? 'active' : ''}" data-action="tab" data-tab="quests">
              ${icons.trophy(16)} ${esc(t(L, 'child.quests'))}
            </button>
            <button class="tab-btn ${state.activeTab === 'shop' ? 'active' : ''}" data-action="tab" data-tab="shop">
              ${icons.gift(16)} ${esc(t(L, 'child.shop'))}
            </button>
          </nav>
          <div style="font-size:12px;color:var(--text-muted)">${esc(t(L, 'brand.tagline'))}</div>
        </div>

        <main>${content}</main>
      </div>

      ${
        state.askModalOpen
          ? `<div class="modal-backdrop" role="dialog" aria-modal="true">
               <div class="modal">
                 <h2 style="margin:0;font-size:18px">${esc(ll(L, 'askTitle'))} · ${esc(state.askTargetApp)}</h2>
                 <textarea id="ask-input" class="textarea" placeholder="${esc(ll(L, 'askPlaceholder'))}">${esc(state.askMessage)}</textarea>
                 <div class="row-wrap" style="justify-content:flex-end">
                   <button class="btn" data-action="close-ask">${esc(t(L, 'common.cancel'))}</button>
                   <button class="btn btn-gold" data-action="send-ask">${esc(ll(L, 'sendRequest'))}</button>
                 </div>
               </div>
             </div>`
          : ''
      }

      ${state.toast ? `<div class="toast" role="status">${esc(state.toast)}</div>` : ''}
    `;

    bindEvents();
  };

  const bindEvents = (): void => {
    root.querySelectorAll<HTMLButtonElement>('[data-action]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const action = btn.dataset.action;
        if (action === 'tab') {
          state = { ...state, activeTab: btn.dataset.tab as ChildLauncherState['activeTab'] };
          render();
        } else if (action === 'set-locale') {
          state = { ...state, locale: btn.dataset.locale as Locale };
          render();
        } else if (action === 'filter-quest') {
          state = { ...state, questFilter: btn.dataset.filter as ChildLauncherState['questFilter'] };
          render();
        } else if (action === 'launch-app') {
          const appId = btn.dataset.app ?? '';
          const appName = btn.dataset.name ?? appId;
          void bridge.requestLaunchApp(appId).then((res) => {
            showToast(res.allowed ? `Launching ${appName}` : `Blocked: ${res.reason ?? 'POLICY'}`);
          });
        } else if (action === 'submit-quest') {
          const id = btn.dataset.id ?? '';
          state = { ...state, quests: submitQuestProof(state.quests, id) };
          showToast(ll(state.locale, 'pendingApproval'));
        } else if (action === 'redeem') {
          const id = btn.dataset.id ?? '';
          const res = redeemReward(state, id);
          if (res.ok) {
            state = res.state;
            showToast(ll(state.locale, 'redeemed'));
          } else {
            showToast(res.reason ?? 'Cannot redeem');
          }
        } else if (action === 'open-ask') {
          state = { ...state, askModalOpen: true, askTargetApp: btn.dataset.app ?? 'General', askMessage: '' };
          render();
        } else if (action === 'close-ask') {
          state = { ...state, askModalOpen: false };
          render();
        } else if (action === 'send-ask') {
          const ta = root.querySelector<HTMLTextAreaElement>('#ask-input');
          state = {
            ...state,
            askModalOpen: false,
            askMessage: ta?.value ?? '',
            askSentCount: state.askSentCount + 1,
          };
          showToast(ll(state.locale, 'pendingApproval'));
        }
      });
    });
  };

  render();
}
