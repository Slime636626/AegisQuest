import { SERVICE_SIGNATURES } from '@shared-core/services';
import { t, gl, type Locale } from './lib/i18n';
import { icons } from './components/icons';
import { createInitialState } from './data/mock-state';
import {
  type GuardState,
  poolPercent,
  totalOverdraftMinutes,
  formatOverdraftAlert,
  reviewQuestProof,
  reviewAskRequest,
  testDomainPolicy,
  buildGdprExportPayload,
  buildBreakGlassSignature,
  getEnrollmentCommand,
} from './lib/guard-logic';

function esc(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function mountParentApp(root: HTMLElement): void {
  let state: GuardState = createInitialState();
  let toastTimer: number | undefined;
  const draftComments = new Map<string, string>();

  const showToast = (msg: string): void => {
    state = { ...state, toast: msg };
    render();
    if (toastTimer) window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => {
      state = { ...state, toast: null };
      render();
    }, 2800);
  };

  const pendingCount = (): number =>
    state.questProofs.filter((q) => q.status === 'pending').length +
    state.askRequests.filter((a) => a.status === 'pending').length;

  const renderOverview = (): string => {
    const L = state.locale;
    const overdraft = totalOverdraftMinutes(state.children);
    const totalDevices = state.children.reduce((s, c) => s + c.devices.length, 0);
    const onlineDevices = state.children.reduce(
      (s, c) => s + c.devices.filter((d) => d.online).length,
      0,
    );

    return `
      ${
        overdraft > 0
          ? `<div class="alert-banner" role="alert">
               ${icons.alert(18)}
               <span>${esc(formatOverdraftAlert(L, overdraft))}</span>
             </div>`
          : ''
      }
      <div class="grid-4">
        <div class="card">
          <span class="kpi-label">${esc(gl(L, 'activeChildren'))}</span>
          <span class="kpi-value tabular">${state.children.length}</span>
        </div>
        <div class="card">
          <span class="kpi-label">${esc(gl(L, 'pendingApprovals'))}</span>
          <span class="kpi-value tabular" style="color: var(--pending)">${pendingCount()}</span>
        </div>
        <div class="card">
          <span class="kpi-label">${esc(gl(L, 'devicesOnline'))}</span>
          <span class="kpi-value tabular" style="color: var(--safe)">${onlineDevices}/${totalDevices}</span>
        </div>
        <div class="card">
          <span class="kpi-label">${esc(gl(L, 'blockedServices'))}</span>
          <span class="kpi-value tabular">${state.networkPolicy.blockedServices.length}</span>
        </div>
      </div>

      <div class="grid-2">
        ${state.children
          .map((child) => {
            const sp = poolPercent(child.sharedPool);
            const spColor =
              sp >= 100 ? 'var(--danger)' : sp >= 80 ? 'var(--pending)' : 'var(--safe)';
            return `
              <section class="card" aria-label="${esc(child.name)}">
                <div class="row">
                  <div>
                    <h2 class="card-title">${esc(child.name)} · ${child.age}y</h2>
                    <div style="font-size:12px;color:var(--text-muted)">${icons.mapPin(13)} ${esc(child.zone)}</div>
                  </div>
                  <span class="status-pill ${sp >= 100 ? 'pill-danger' : 'pill-safe'} tabular">
                    ${child.sharedPool.usedMinutes} / ${child.sharedPool.limitMinutes} min
                  </span>
                </div>

                <div class="progress-wrap">
                  <div class="row" style="font-size:12px">
                    <strong>${esc(gl(L, 'sharedPool'))}</strong>
                    <span class="tabular" style="color:var(--text-muted)">${sp}%</span>
                  </div>
                  <div class="progress-track">
                    <div class="progress-fill" style="width:${sp}%;background:${spColor}"></div>
                  </div>
                </div>

                <div style="display:flex;flex-direction:column;gap:8px;padding-top:4px;border-top:1px solid var(--border)">
                  ${child.devices
                    .map((dev) => {
                      const dp = poolPercent(dev.devicePool);
                      const dpColor =
                        dp >= 100 ? 'var(--danger)' : dp >= 80 ? 'var(--pending)' : 'var(--text-guard)';
                      return `
                        <div class="progress-wrap">
                          <div class="row" style="font-size:13px">
                            <span style="display:inline-flex;align-items:center;gap:6px">
                              <span style="width:8px;height:8px;border-radius:50%;background:${dev.online ? 'var(--safe)' : 'var(--danger)'}"></span>
                              <strong>${esc(dev.name)}</strong>
                              <span class="status-pill pill-neutral">${esc(dev.platform)}</span>
                            </span>
                            <span class="tabular" style="font-size:12px;color:var(--text-muted)">
                              ${esc(gl(L, 'perDevicePool'))}: ${dev.devicePool.usedMinutes}/${dev.devicePool.limitMinutes}m
                            </span>
                          </div>
                          <div class="progress-track">
                            <div class="progress-fill" style="width:${dp}%;background:${dpColor}"></div>
                          </div>
                        </div>
                      `;
                    })
                    .join('')}
                </div>
              </section>
            `;
          })
          .join('')}
      </div>
    `;
  };

  const renderInbox = (): string => {
    const L = state.locale;
    return `
      <section class="card">
        <h2 class="card-title">${icons.camera(18)} ${esc(gl(L, 'questProofs'))}</h2>
        <div class="grid-2">
          ${state.questProofs
            .map((item) => {
              const badgeClass =
                item.status === 'approved'
                  ? 'pill-safe'
                  : item.status === 'denied'
                    ? 'pill-danger'
                    : 'pill-pending';
              const badgeLabel = gl(L, item.status);
              return `
                <article class="card" style="box-shadow:none;background:var(--bg-canvas)">
                  <div class="row">
                    <div>
                      <div style="font-size:12px;font-weight:600;color:var(--text-muted)">${esc(item.childName)} · ${esc(item.questType)} · ${esc(item.submittedAt)}</div>
                      <h3 style="margin:2px 0 0;font-size:15px">${esc(item.title)}</h3>
                    </div>
                    <span class="status-pill ${badgeClass}">${esc(badgeLabel)}</span>
                  </div>

                  <div class="proof-preview">
                    <div class="proof-thumb">${icons.camera(22)}</div>
                    <div style="font-size:13px">
                      <div>${esc(item.proofCaption)}</div>
                      <div style="margin-top:4px;font-size:12px;color:var(--safe);font-weight:600" class="tabular">
                        +${item.rewardCoins} Coins · +${item.rewardMinutes} min
                      </div>
                    </div>
                  </div>

                  ${
                    item.status === 'pending'
                      ? `
                        <input
                          class="input"
                          data-comment-id="${esc(item.id)}"
                          placeholder="${esc(gl(L, 'commentPlaceholder'))}"
                          value="${esc(draftComments.get(item.id) ?? '')}"
                        />
                        <div class="row-wrap">
                          <button class="btn btn-safe" data-action="approve-quest" data-id="${esc(item.id)}">
                            ${icons.check(15)} ${esc(t(L, 'common.approve'))}
                          </button>
                          <button class="btn btn-danger" data-action="deny-quest" data-id="${esc(item.id)}">
                            ${icons.x(15)} ${esc(t(L, 'common.deny'))}
                          </button>
                        </div>
                      `
                      : item.parentComment
                        ? `<div style="font-size:12px;color:var(--text-muted)">Note: ${esc(item.parentComment)}</div>`
                        : ''
                  }
                </article>
              `;
            })
            .join('')}
        </div>
      </section>

      <section class="card">
        <h2 class="card-title">${icons.clock(18)} ${esc(gl(L, 'askRequests'))}</h2>
        ${state.askRequests
          .map((req) => {
            const badgeClass =
              req.status === 'approved'
                ? 'pill-safe'
                : req.status === 'denied'
                  ? 'pill-danger'
                  : 'pill-pending';
            return `
              <div class="row" style="flex-wrap:wrap;padding:10px 0;border-bottom:1px solid var(--border)">
                <div>
                  <strong>${esc(req.childName)}</strong> requested
                  <strong>+${req.requestedMinutes} min</strong> for <strong>${esc(req.appName)}</strong>
                  <div style="font-size:13px;color:var(--text-muted)">"${esc(req.reason)}" · ${esc(req.submittedAt)}</div>
                </div>
                <div class="row-wrap">
                  ${
                    req.status === 'pending'
                      ? `
                        <button class="btn btn-safe" data-action="approve-ask" data-id="${esc(req.id)}">
                          ${icons.check(15)} ${esc(t(L, 'common.approve'))}
                        </button>
                        <button class="btn btn-danger" data-action="deny-ask" data-id="${esc(req.id)}">
                          ${icons.x(15)} ${esc(t(L, 'common.deny'))}
                        </button>
                      `
                      : `<span class="status-pill ${badgeClass}">${esc(gl(L, req.status))}</span>`
                  }
                </div>
              </div>
            `;
          })
          .join('')}
      </section>
    `;
  };

  const renderRules = (): string => {
    const L = state.locale;
    const pol = state.networkPolicy;
    const blockedSet = new Set(pol.blockedServices);

    return `
      <section class="card">
        <h2 class="card-title">${icons.rules(18)} ${esc(gl(L, 'timeWindows'))}</h2>
        ${state.rules
          .map(
            (r) => `
              <div class="row" style="padding:8px 0;border-bottom:1px solid var(--border)">
                <div>
                  <div style="font-weight:600">${esc(r.label)} <span class="status-pill pill-neutral">${esc(r.type)}</span></div>
                  <div style="font-size:13px;color:var(--text-muted)">${esc(r.detail)}</div>
                </div>
                <button
                  class="toggle ${r.enabled ? 'on' : ''}"
                  data-action="toggle-rule"
                  data-id="${esc(r.id)}"
                  role="switch"
                  aria-checked="${r.enabled}"
                  aria-label="${esc(r.label)}"
                ></button>
              </div>
            `,
          )
          .join('')}
      </section>

      <section class="card">
        <div class="row" style="flex-wrap:wrap">
          <h2 class="card-title">${icons.globe(18)} ${esc(gl(L, 'serviceSignatures'))}</h2>
          <div class="row-wrap">
            <span style="font-size:12px;font-weight:600;color:var(--text-muted)">${esc(gl(L, 'browserMode'))}:</span>
            <button
              class="btn ${pol.browserMode === 'BLOCKLIST_PLUS_SERVICES' ? 'btn-primary' : ''}"
              data-action="set-browser-mode"
              data-mode="BLOCKLIST_PLUS_SERVICES"
            >${esc(gl(L, 'modeBlocklist'))}</button>
            <button
              class="btn ${pol.browserMode === 'ALLOWLIST_ONLY' ? 'btn-primary' : ''}"
              data-action="set-browser-mode"
              data-mode="ALLOWLIST_ONLY"
            >${esc(gl(L, 'modeAllowlist'))}</button>
          </div>
        </div>

        <div class="grid-3">
          ${SERVICE_SIGNATURES.map((sig) => {
            const isBlocked = blockedSet.has(sig.id);
            return `
              <div class="service-tile ${isBlocked ? 'blocked' : ''}">
                <div>
                  <div style="font-size:13px;font-weight:600">${esc(sig.name)}</div>
                  <div style="font-size:11px;color:var(--text-muted)">${esc(sig.category)} · ${sig.domains[0]}</div>
                </div>
                <button
                  class="toggle danger ${isBlocked ? 'on' : ''}"
                  data-action="toggle-service"
                  data-id="${esc(sig.id)}"
                  role="switch"
                  aria-checked="${isBlocked}"
                  aria-label="Block ${esc(sig.name)}"
                ></button>
              </div>
            `;
          }).join('')}
        </div>
      </section>

      <div class="grid-2">
        <section class="card">
          <h3 class="card-title">${esc(gl(L, 'allowlist'))}</h3>
          <div class="row-wrap">
            ${pol.allowlistDomains
              .map(
                (d) => `<span class="chip">${esc(d)} <button class="chip-remove" data-action="remove-allow" data-domain="${esc(d)}" aria-label="Remove ${esc(d)}">×</button></span>`,
              )
              .join('')}
          </div>
          <div class="row">
            <input id="allow-input" class="input" placeholder="e.g. duolingo.com" />
            <button class="btn btn-safe" data-action="add-allow">${esc(gl(L, 'addDomain'))}</button>
          </div>
        </section>

        <section class="card">
          <h3 class="card-title">${esc(gl(L, 'blocklist'))}</h3>
          <div class="row-wrap">
            ${pol.blockedDomains
              .map(
                (d) => `<span class="chip">${esc(d)} <button class="chip-remove" data-action="remove-block" data-domain="${esc(d)}" aria-label="Remove ${esc(d)}">×</button></span>`,
              )
              .join('')}
          </div>
          <div class="row">
            <input id="block-input" class="input" placeholder="e.g. distract.example" />
            <button class="btn btn-danger" data-action="add-block">${esc(gl(L, 'addDomain'))}</button>
          </div>
        </section>
      </div>

      <section class="card">
        <h3 class="card-title">${esc(gl(L, 'testDomain'))}</h3>
        <div class="row">
          <input id="domain-test-input" class="input" value="${esc(state.domainTestInput)}" placeholder="www.tiktok.com" />
          <button class="btn btn-primary" data-action="test-domain">${esc(gl(L, 'testBtn'))}</button>
        </div>
        ${
          state.domainTestResult
            ? `<div class="status-pill ${state.domainTestResult.blocked ? 'pill-danger' : 'pill-safe'}" style="align-self:flex-start">
                 ${state.domainTestResult.blocked ? `BLOCKED (${esc(state.domainTestResult.reason ?? '')}${state.domainTestResult.matchedService ? `: ${esc(state.domainTestResult.matchedService)}` : ''})` : 'ALLOWED'}
               </div>`
            : ''
        }
      </section>
    `;
  };

  const renderLocation = (): string => {
    const L = state.locale;
    return `
      <section class="card">
        <h2 class="card-title">${icons.mapPin(18)} ${esc(gl(L, 'geofenceZones'))}</h2>
        <div style="border:1px solid var(--border);border-radius:var(--radius-md);background:#F3F3EE;padding:12px">
          <svg viewBox="0 0 460 250" width="100%" height="230" role="img" aria-label="Geofence map">
            <path d="M0 60 H460 M0 125 H460 M0 190 H460 M90 0 V250 M220 0 V250 M350 0 V250" stroke="#E2E2DA" stroke-width="1"/>
            ${state.zones
              .map(
                (z) => `
                  <circle cx="${z.cx}" cy="${z.cy}" r="${Math.round(z.radiusMeters / 3)}" fill="rgba(21,128,61,0.12)" stroke="#15803D" stroke-width="1.5" stroke-dasharray="4 3"/>
                  <circle cx="${z.cx}" cy="${z.cy}" r="5" fill="#18181B"/>
                  <text x="${z.cx}" y="${z.cy - 10}" text-anchor="middle" font-size="11" font-weight="700" fill="#18181B">${esc(z.name)} (${z.radiusMeters}m)</text>
                  ${
                    z.activeChildren.length > 0
                      ? `<rect x="${z.cx - 32}" y="${z.cy + 10}" width="64" height="18" rx="9" fill="#18181B"/>
                         <text x="${z.cx}" y="${z.cy + 23}" text-anchor="middle" font-size="10" font-weight="600" fill="#EAB308">${esc(z.activeChildren.join(', '))}</text>`
                      : ''
                  }
                `,
              )
              .join('')}
          </svg>
        </div>
      </section>

      <section class="card">
        <h2 class="card-title">${icons.shield(18)} ${esc(gl(L, 'gdprSection'))}</h2>
        <p style="margin:0;font-size:14px;color:var(--text-muted)">${esc(gl(L, 'gdprDesc'))}</p>
        <div class="row-wrap">
          <button class="btn btn-primary" data-action="gdpr-export">
            ${icons.download(16)} ${esc(t(L, 'parent.gdprExport'))}
          </button>
          <button class="btn btn-danger" data-action="gdpr-open-erase">
            ${icons.trash(16)} ${esc(t(L, 'parent.gdprErase'))}
          </button>
        </div>
        ${
          state.gdprEraseCompleted
            ? `<div class="status-pill pill-danger" style="align-self:flex-start">Erasure request queued via /api/gdpr/erase</div>`
            : ''
        }
      </section>
    `;
  };

  const renderDevices = (): string => {
    const L = state.locale;
    const platforms: GuardState['enrollmentPlatform'][] = [
      'android',
      'windows',
      'linux',
      'apple',
      'smart-tv',
    ];
    const info = getEnrollmentCommand(state.enrollmentPlatform);
    const allDevices = state.children.flatMap((c) => c.devices);

    return `
      <section class="card">
        <h2 class="card-title">${icons.devices(18)} ${esc(gl(L, 'enrollment'))}</h2>
        <div class="row-wrap">
          ${platforms
            .map(
              (p) => `<button class="btn ${state.enrollmentPlatform === p ? 'btn-primary' : ''}" data-action="select-platform" data-platform="${p}">${esc(p)}</button>`,
            )
            .join('')}
        </div>
        <div style="font-size:14px;font-weight:600">${esc(info.title)}</div>
        <div class="code-block">${esc(info.command)}</div>
        <div style="font-size:13px;color:var(--text-muted)">${esc(info.hint)}</div>
      </section>

      <section class="card">
        <h2 class="card-title">${icons.key(18)} ${esc(gl(L, 'breakGlassTitle'))}</h2>
        <p style="margin:0;font-size:14px;color:var(--text-muted)">${esc(gl(L, 'breakGlassDesc'))}</p>
        <div class="row">
          <select id="bg-device-select" class="select">
            ${allDevices
              .map(
                (d) => `<option value="${esc(d.id)}" ${d.id === state.selectedDeviceForBreakGlass ? 'selected' : ''}>${esc(d.name)} (${esc(d.platform)})</option>`,
              )
              .join('')}
          </select>
          <button class="btn btn-primary" data-action="sign-break-glass">
            ${icons.key(15)} ${esc(gl(L, 'generateToken'))}
          </button>
        </div>
        ${
          state.breakGlassToken
            ? `<div class="code-block">${esc(state.breakGlassToken)}</div>`
            : ''
        }
      </section>

      <section class="card">
        <h2 class="card-title">${icons.alert(18)} ${esc(gl(L, 'tamperLog'))}</h2>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Time</th>
                <th>Device</th>
                <th>Severity</th>
                <th>Event</th>
              </tr>
            </thead>
            <tbody>
              ${state.tamperLog
                .map(
                  (ev) => `
                    <tr>
                      <td class="tabular">${esc(ev.timestamp)}</td>
                      <td><strong>${esc(ev.deviceName)}</strong></td>
                      <td><span class="status-pill ${ev.severity === 'HIGH' ? 'pill-danger' : 'pill-pending'}">${esc(ev.severity)}</span></td>
                      <td>${esc(ev.message)}</td>
                    </tr>
                  `,
                )
                .join('')}
            </tbody>
          </table>
        </div>
      </section>
    `;
  };

  const render = (): void => {
    const L = state.locale;
    const navItems: { id: GuardState['activeTab']; label: string; icon: string; badge?: number }[] = [
      { id: 'overview', label: t(L, 'parent.overview'), icon: icons.overview(17) },
      { id: 'inbox', label: gl(L, 'inbox'), icon: icons.inbox(17), badge: pendingCount() },
      { id: 'rules', label: t(L, 'parent.rules'), icon: icons.rules(17) },
      { id: 'location', label: t(L, 'parent.location'), icon: icons.mapPin(17) },
      { id: 'devices', label: t(L, 'parent.devices'), icon: icons.devices(17) },
    ];

    const body =
      state.activeTab === 'overview'
        ? renderOverview()
        : state.activeTab === 'inbox'
          ? renderInbox()
          : state.activeTab === 'rules'
            ? renderRules()
            : state.activeTab === 'location'
              ? renderLocation()
              : renderDevices();

    root.innerHTML = `
      <div class="shell">
        <aside class="sidebar">
          <div class="brand-lockup">
            <div class="brand-mark">${icons.shield(20)}</div>
            <div>
              <div class="brand-title">${esc(t(L, 'parent.title'))}</div>
              <div class="brand-sub">${esc(t(L, 'brand.tagline'))}</div>
            </div>
          </div>

          <nav class="nav" aria-label="Primary navigation">
            ${navItems
              .map(
                (n) => `
                  <button class="nav-btn ${state.activeTab === n.id ? 'active' : ''}" data-action="nav" data-tab="${n.id}">
                    ${n.icon}
                    <span>${esc(n.label)}</span>
                    ${n.badge ? `<span class="nav-badge tabular">${n.badge}</span>` : ''}
                  </button>
                `,
              )
              .join('')}
          </nav>

          <div class="sidebar-footer">
            <div class="lang-toggle" role="group" aria-label="Language switcher">
              <button class="lang-btn ${L === 'sk' ? 'active' : ''}" data-action="set-locale" data-locale="sk">SK</button>
              <button class="lang-btn ${L === 'en' ? 'active' : ''}" data-action="set-locale" data-locale="en">EN</button>
            </div>
          </div>
        </aside>

        <main class="main">
          <header class="topbar">
            <div>
              <h1 class="page-title">${esc(navItems.find((n) => n.id === state.activeTab)?.label ?? '')}</h1>
              <p class="page-subtitle">${esc(t(L, 'parent.title'))} · Nordic Carbon &amp; Gold</p>
            </div>
            <span class="status-pill pill-safe">${icons.shield(14)} ${esc(t(L, 'common.online'))}</span>
          </header>

          ${body}
        </main>
      </div>

      ${
        state.gdprModalOpen
          ? `<div class="modal-backdrop" role="dialog" aria-modal="true">
               <div class="modal">
                 <h2 class="card-title" style="color:var(--danger)">${icons.alert(18)} ${esc(gl(L, 'confirmEraseTitle'))}</h2>
                 <p style="margin:0;font-size:14px;color:var(--text-muted)">${esc(gl(L, 'confirmEraseBody'))}</p>
                 <div class="row-wrap" style="justify-content:flex-end">
                   <button class="btn" data-action="gdpr-cancel-erase">${esc(t(L, 'common.cancel'))}</button>
                   <button class="btn btn-danger" data-action="gdpr-confirm-erase">${esc(gl(L, 'confirmEraseBtn'))}</button>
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
    root.querySelectorAll<HTMLInputElement>('[data-comment-id]').forEach((input) => {
      input.addEventListener('input', () => {
        draftComments.set(input.dataset.commentId ?? '', input.value);
      });
    });

    const bgSelect = root.querySelector<HTMLSelectElement>('#bg-device-select');
    bgSelect?.addEventListener('change', () => {
      state = { ...state, selectedDeviceForBreakGlass: bgSelect.value };
    });

    root.querySelectorAll<HTMLButtonElement>('[data-action]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const action = btn.dataset.action;
        if (action === 'nav') {
          state = { ...state, activeTab: btn.dataset.tab as GuardState['activeTab'] };
          render();
        } else if (action === 'set-locale') {
          state = { ...state, locale: btn.dataset.locale as Locale };
          render();
        } else if (action === 'approve-quest' || action === 'deny-quest') {
          const id = btn.dataset.id ?? '';
          const status = action === 'approve-quest' ? 'approved' : 'denied';
          state = {
            ...state,
            questProofs: reviewQuestProof(state.questProofs, id, status, draftComments.get(id) ?? ''),
          };
          showToast(`${gl(state.locale, status)}`);
        } else if (action === 'approve-ask' || action === 'deny-ask') {
          const id = btn.dataset.id ?? '';
          const status = action === 'approve-ask' ? 'approved' : 'denied';
          state = {
            ...state,
            askRequests: reviewAskRequest(state.askRequests, id, status, ''),
          };
          showToast(`${gl(state.locale, status)}`);
        } else if (action === 'toggle-rule') {
          const id = btn.dataset.id;
          state = {
            ...state,
            rules: state.rules.map((r) => (r.id === id ? { ...r, enabled: !r.enabled } : r)),
          };
          render();
        } else if (action === 'toggle-service') {
          const id = btn.dataset.id ?? '';
          const set = new Set(state.networkPolicy.blockedServices);
          if (set.has(id)) set.delete(id);
          else set.add(id);
          state = {
            ...state,
            networkPolicy: { ...state.networkPolicy, blockedServices: [...set] },
          };
          render();
        } else if (action === 'set-browser-mode') {
          const mode = btn.dataset.mode as GuardState['networkPolicy']['browserMode'];
          state = { ...state, networkPolicy: { ...state.networkPolicy, browserMode: mode } };
          render();
        } else if (action === 'add-allow') {
          const input = root.querySelector<HTMLInputElement>('#allow-input');
          const d = (input?.value ?? '').trim().toLowerCase();
          if (d && !state.networkPolicy.allowlistDomains.includes(d)) {
            state = {
              ...state,
              networkPolicy: {
                ...state.networkPolicy,
                allowlistDomains: [...state.networkPolicy.allowlistDomains, d],
              },
            };
            render();
          }
        } else if (action === 'remove-allow') {
          const d = btn.dataset.domain;
          state = {
            ...state,
            networkPolicy: {
              ...state.networkPolicy,
              allowlistDomains: state.networkPolicy.allowlistDomains.filter((x) => x !== d),
            },
          };
          render();
        } else if (action === 'add-block') {
          const input = root.querySelector<HTMLInputElement>('#block-input');
          const d = (input?.value ?? '').trim().toLowerCase();
          if (d && !state.networkPolicy.blockedDomains.includes(d)) {
            state = {
              ...state,
              networkPolicy: {
                ...state.networkPolicy,
                blockedDomains: [...state.networkPolicy.blockedDomains, d],
              },
            };
            render();
          }
        } else if (action === 'remove-block') {
          const d = btn.dataset.domain;
          state = {
            ...state,
            networkPolicy: {
              ...state.networkPolicy,
              blockedDomains: state.networkPolicy.blockedDomains.filter((x) => x !== d),
            },
          };
          render();
        } else if (action === 'test-domain') {
          const input = root.querySelector<HTMLInputElement>('#domain-test-input');
          const domain = (input?.value ?? '').trim();
          state = {
            ...state,
            domainTestInput: domain,
            domainTestResult: testDomainPolicy(domain, state.networkPolicy),
          };
          render();
        } else if (action === 'select-platform') {
          state = {
            ...state,
            enrollmentPlatform: btn.dataset.platform as GuardState['enrollmentPlatform'],
          };
          render();
        } else if (action === 'sign-break-glass') {
          const signed = buildBreakGlassSignature(state.selectedDeviceForBreakGlass);
          state = { ...state, breakGlassToken: signed.token };
          showToast(`Signed via ${signed.endpoint}`);
        } else if (action === 'gdpr-export') {
          const json = buildGdprExportPayload(state);
          const blob = new Blob([json], { type: 'application/json' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = 'aegisquest-gdpr-export.json';
          a.click();
          URL.revokeObjectURL(url);
          showToast('GDPR export downloaded');
        } else if (action === 'gdpr-open-erase') {
          state = { ...state, gdprModalOpen: true };
          render();
        } else if (action === 'gdpr-cancel-erase') {
          state = { ...state, gdprModalOpen: false };
          render();
        } else if (action === 'gdpr-confirm-erase') {
          state = { ...state, gdprModalOpen: false, gdprEraseCompleted: true };
          showToast('GDPR erase request queued');
        }
      });
    });
  };

  render();
}
