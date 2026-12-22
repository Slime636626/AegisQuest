import { t, ll, type Locale } from './lib/i18n';
import { icons } from './components/icons';
import { LocalAgentBridge } from './bridge/LocalAgentBridge';
import { ChildApiClient } from './lib/child-api';
import { createInitialChildState } from './data/child-state';
import {
  type ChildLauncherState,
  type ChildAppItem,
  type QuestItem,
  type RewardItem,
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

function asArray(value: unknown): Record<string, unknown>[] {
  return Array.isArray(value) ? (value as Record<string, unknown>[]) : [];
}

function readFileAsDataUrl(file: File): Promise<{ dataUrl: string; base64: string; mime: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result ?? '');
      const commaIdx = dataUrl.indexOf(',');
      const base64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
      resolve({
        dataUrl,
        base64,
        mime: file.type || 'image/jpeg',
      });
    };
    reader.onerror = () => reject(new Error('FILE_READ_ERROR'));
    reader.readAsDataURL(file);
  });
}

export function mountChildLauncher(root: HTMLElement): void {
  const bridge = new LocalAgentBridge();
  const api = new ChildApiClient();
  let state: ChildLauncherState = {
    ...createInitialChildState(),
    agentTransport: bridge.detectTransport(),
  };
  let toastTimer: number | undefined;
  let isLive = false;
  let sseConnected = false;
  let agentConnected = false;
  let stopSse: (() => void) | null = null;
  let pairModalOpen = false;
  let pairError: string | null = null;

  const showToast = (msg: string): void => {
    state = { ...state, toast: msg };
    render();
    if (toastTimer) window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => {
      state = { ...state, toast: null };
      render();
    }, 2600);
  };

  const disconnectSse = (): void => {
    if (stopSse) {
      stopSse();
      stopSse = null;
    }
    sseConnected = false;
  };

  const refreshMe = async (silent = false): Promise<void> => {
    if (!api.getChildToken()) return;
    const res = await api.getMe();
    if (!res.ok || !res.data) {
      if (res.offline) {
        isLive = false;
        if (!silent) showToast(ll(state.locale, 'offlinePreview'));
      } else if (res.status === 401) {
        api.setChildToken(null);
        disconnectSse();
        isLive = false;
      }
      render();
      return;
    }

    isLive = true;
    const data = res.data;
    const profile = (data.child && typeof data.child === 'object' ? data.child : data) as Record<string, unknown>;
    const rawApps = asArray(data.apps);
    const nextApps: ChildAppItem[] =
      rawApps.length > 0
        ? rawApps.map((a, idx) => ({
            id: String(a.id ?? `app-${idx}`),
            name: String(a.name ?? 'App'),
            category: String(a.category ?? 'General'),
            locked: Boolean(a.locked),
            lockReason:
              a.lockReason === 'lockedBedtime' || a.lockReason === 'lockedSchool' || a.lockReason === 'lockedBudget'
                ? a.lockReason
                : a.locked
                  ? 'lockedBudget'
                  : undefined,
          }))
        : state.apps;

    const rawQuests = asArray(data.quests);
    const nextQuests: QuestItem[] =
      rawQuests.length > 0
        ? rawQuests.map((q, idx) => {
            const qt = String(q.type ?? 'DAILY').toUpperCase();
            const type: QuestType =
              qt === 'PHOTO_PROOF' || qt === 'CHORE'
                ? 'PHOTO_PROOF'
                : qt === 'EDUCATION' || qt === 'HOMEWORK' || qt === 'READING'
                  ? 'EDUCATION'
                  : 'DAILY';
            const st = String(q.status ?? 'available').toLowerCase();
            const status: QuestItem['status'] =
              st === 'pending' ? 'pending' : st === 'completed' || st === 'approved' ? 'completed' : 'available';
            return {
              id: String(q.questId ?? q.id ?? `q-${idx}`),
              title: String(q.title ?? 'Quest'),
              type,
              rewardCoins: Number(q.coinsReward ?? q.rewardCoins ?? 30),
              rewardXp: Number(q.xpReward ?? q.rewardXp ?? 60),
              rewardMinutes: Number(q.minutesReward ?? q.rewardMinutes ?? 15),
              status,
              photoAttached: Boolean(q.photoAttached || status === 'pending'),
              progressPercent: status === 'available' ? Number(q.progressPercent ?? 0) : 100,
            };
          })
        : state.quests;

    const rawRewards = asArray(data.rewards ?? data.shopItems);
    const nextRewards: RewardItem[] =
      rawRewards.length > 0
        ? rawRewards.map((r, idx) => ({
            id: String(r.id ?? `rw-${idx}`),
            title: String(r.title ?? 'Reward'),
            costCoins: Number(r.costCoins ?? 50),
            kind: String(r.kind ?? '').toUpperCase() === 'REAL_WORLD' || r.kind === 'real_world' ? 'real_world' : 'instant',
            dailyCap: Number(r.dailyCapPerChild ?? r.dailyCap ?? 1),
            claimedToday: Number(r.claimedToday ?? 0),
            pendingApproval: Boolean(r.pendingApproval),
            bonusMinutes: typeof r.minutesDelta === 'number' ? r.minutesDelta : typeof r.bonusMinutes === 'number' ? r.bonusMinutes : undefined,
          }))
        : state.rewards;

    state = {
      ...state,
      heroName: String(profile.name ?? state.heroName),
      level: Number(profile.level ?? state.level),
      xp: Number(profile.xp ?? state.xp),
      xpToNextLevel: Number(profile.xpToNextLevel ?? state.xpToNextLevel),
      streakDays: Number(profile.streakDays ?? state.streakDays),
      coins: Number(profile.coins ?? state.coins),
      sharedRemainingMinutes: Number(
        data.sharedRemainingMinutes ?? profile.sharedRemainingMinutes ?? state.sharedRemainingMinutes,
      ),
      sharedLimitMinutes: Number(
        data.sharedLimitMinutes ?? profile.sharedLimitMinutes ?? state.sharedLimitMinutes,
      ),
      deviceRemainingMinutes: Number(
        data.deviceRemainingMinutes ?? profile.deviceRemainingMinutes ?? state.deviceRemainingMinutes,
      ),
      deviceLimitMinutes: Number(
        data.deviceLimitMinutes ?? profile.deviceLimitMinutes ?? state.deviceLimitMinutes,
      ),
      apps: nextApps,
      quests: nextQuests,
      rewards: nextRewards,
    };
    render();
  };

  const connectRealtime = (): void => {
    disconnectSse();
    if (!api.getChildToken()) return;
    stopSse = api.subscribeRealtime(
      () => {
        void refreshMe(true);
      },
      (connected) => {
        sseConnected = connected;
        render();
      },
    );
  };

  const checkBridgeStatus = async (): Promise<void> => {
    try {
      const status = await bridge.getStatus();
      agentConnected = status.connected;
      state = {
        ...state,
        agentTransport: status.transport,
      };
    } catch {
      agentConnected = false;
    }
    render();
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

                ${
                  q.photoPreviewUrl
                    ? `<img src="${esc(q.photoPreviewUrl)}" alt="${esc(ll(L, 'photoAttached'))}" style="width:100%;max-height:140px;object-fit:cover;border-radius:10px;border:1px solid var(--border)" />`
                    : ''
                }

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
                      ? `<div class="row-wrap">
                           <label class="btn" style="position:relative;overflow:hidden">
                             ${icons.camera(15)} ${esc(ll(L, 'choosePhoto'))}
                             <input
                               type="file"
                               accept="image/*"
                               capture="environment"
                               data-photo-quest-id="${esc(q.id)}"
                               style="position:absolute;inset:0;opacity:0;cursor:pointer"
                             />
                           </label>
                           <button class="btn btn-gold" data-action="submit-quest" data-id="${esc(q.id)}">
                             ${icons.check(15)} ${esc(t(L, 'child.submitProof'))}
                           </button>
                         </div>`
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
    const sharedPct = Math.min(100, Math.round((state.sharedRemainingMinutes / Math.max(1, state.sharedLimitMinutes)) * 100));
    const devicePct = Math.min(100, Math.round((state.deviceRemainingMinutes / Math.max(1, state.deviceLimitMinutes)) * 100));
    const hasToken = Boolean(api.getChildToken());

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
                  <span class="stat-pill ${agentConnected ? 'stat-online' : ''}" style="${agentConnected ? '' : 'color:var(--text-muted)'}">
                    IPC: ${esc(state.agentTransport)} (${agentConnected ? esc(ll(L, 'agentOnline')) : esc(ll(L, 'agentOffline'))})
                  </span>
                  <span class="stat-pill" style="color:${isLive ? 'var(--online)' : 'var(--gold)'}">
                    ${isLive ? esc(ll(L, 'liveConnected')) : esc(ll(L, 'offlinePreview'))}${sseConnected ? ' · SSE' : ''}
                  </span>
                </div>
              </div>
            </div>

            <div class="row-wrap">
              ${
                hasToken
                  ? `<button class="btn" data-action="disconnect-child">${esc(ll(L, 'disconnect'))}</button>`
                  : `
                    <button class="btn btn-victory" data-action="demo-connect">${esc(ll(L, 'demoConnect'))}</button>
                    <button class="btn" data-action="open-pair">${esc(ll(L, 'pairDevice'))}</button>
                  `
              }
              <button
                class="btn"
                data-action="open-shield-wizard"
                title="${esc(ll(L, 'shieldStatusBtn'))}"
                aria-label="${esc(ll(L, 'shieldStatusBtn'))}"
                style="padding:0 10px"
              >
                ${icons.shield(15)}
              </button>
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
        pairModalOpen
          ? `<div class="modal-backdrop" role="dialog" aria-modal="true">
               <div class="modal">
                 <h2 style="margin:0;font-size:18px">${esc(ll(L, 'pairTitle'))}</h2>
                 <input id="pair-token-input" class="input" placeholder="${esc(ll(L, 'pairPlaceholder'))}" />
                 ${pairError ? `<div class="lock-reason">${esc(pairError)}</div>` : ''}
                 <div class="row-wrap" style="justify-content:flex-end">
                   <button class="btn" data-action="close-pair">${esc(t(L, 'common.cancel'))}</button>
                   <button class="btn btn-gold" data-action="save-pair">${esc(ll(L, 'saveToken'))}</button>
                 </div>
               </div>
             </div>`
          : ''
      }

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
    root.querySelectorAll<HTMLInputElement>('[data-photo-quest-id]').forEach((input) => {
      input.addEventListener('change', () => {
        const questId = input.dataset.photoQuestId ?? '';
        const file = input.files?.[0];
        if (!file || !questId) return;
        void (async () => {
          try {
            const { dataUrl, base64, mime } = await readFileAsDataUrl(file);
            state = {
              ...state,
              quests: state.quests.map((q) =>
                q.id === questId
                  ? { ...q, status: 'pending', photoAttached: true, photoPreviewUrl: dataUrl, progressPercent: 100 }
                  : q,
              ),
            };
            if (api.getChildToken()) {
              const res = await api.submitQuest(questId, {
                note: file.name,
                proofBase64: base64,
                proofMime: mime,
              });
              if (!res.ok && res.offline) {
                showToast(ll(state.locale, 'offlinePreview'));
                return;
              }
            }
            showToast(ll(state.locale, 'pendingApproval'));
          } catch {
            showToast('Could not read photo');
          }
        })();
      });
    });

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
        } else if (action === 'demo-connect') {
          void (async () => {
            const res = await api.connectDemoChild();
            if (!res.ok) {
              showToast(res.offline ? ll(state.locale, 'offlinePreview') : (res.error ?? 'CONNECT_FAILED'));
              return;
            }
            connectRealtime();
            await refreshMe(true);
            showToast(ll(state.locale, 'liveConnected'));
          })();
        } else if (action === 'open-pair') {
          pairError = null;
          pairModalOpen = true;
          render();
        } else if (action === 'close-pair') {
          pairModalOpen = false;
          render();
        } else if (action === 'save-pair') {
          const val = root.querySelector<HTMLInputElement>('#pair-token-input')?.value.trim() ?? '';
          if (!val) {
            pairError = 'Token required';
            render();
            return;
          }
          api.setChildToken(val);
          pairModalOpen = false;
          connectRealtime();
          void refreshMe(false);
        } else if (action === 'disconnect-child') {
          api.setChildToken(null);
          disconnectSse();
          isLive = false;
          showToast(ll(state.locale, 'offlinePreview'));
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
          if (api.getChildToken()) {
            void api.submitQuest(id, { note: 'Completed quest' });
          }
        } else if (action === 'redeem') {
          const id = btn.dataset.id ?? '';
          const res = redeemReward(state, id);
          if (res.ok) {
            state = res.state;
            showToast(ll(state.locale, 'redeemed'));
            if (api.getChildToken()) {
              void api.redeemReward(id).then((apiRes) => {
                if (apiRes.ok) void refreshMe(true);
              });
            }
          } else {
            showToast(res.reason ?? 'Cannot redeem');
          }
        } else if (action === 'open-shield-wizard') {
          const opened = bridge.openEnrollmentWizard();
          if (!opened) {
            showToast(`${ll(state.locale, 'shieldTierLabel')}: ${bridge.getProtectionTier()}`);
          }
        } else if (action === 'open-ask') {
          state = { ...state, askModalOpen: true, askTargetApp: btn.dataset.app ?? 'General', askMessage: '' };
          render();
        } else if (action === 'close-ask') {
          state = { ...state, askModalOpen: false };
          render();
        } else if (action === 'send-ask') {
          const ta = root.querySelector<HTMLTextAreaElement>('#ask-input');
          const reason = (ta?.value ?? '').trim() || 'Requesting extra time';
          const appName = state.askTargetApp;
          state = {
            ...state,
            askModalOpen: false,
            askMessage: reason,
            askSentCount: state.askSentCount + 1,
          };
          showToast(ll(state.locale, 'pendingApproval'));
          if (api.getChildToken()) {
            void api.requestException(appName, 15, reason);
          }
        }
      });
    });
  };

  render();
  void checkBridgeStatus();
  if (api.getChildToken()) {
    connectRealtime();
    void refreshMe(true);
  }
}
