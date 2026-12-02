/*
 * AI 사용로그: Codex · Claude · Gemini 통합 사용량 (data/ai-usage.json)
 * tools/ai-usage/collect.mjs가 매일 생성합니다. 파일이 없으면 기존 Codex 화면을 그대로 둡니다.
 * main.js가 Codex 화면을 그린 뒤, 같은 자리를 도구 전환 화면으로 다시 그립니다.
 */
(() => {
  const D = window.PORTFOLIO || {};
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const nf = new Intl.NumberFormat("ko-KR");
  const compact = (n) => (n >= 1e9 ? (n / 1e9).toFixed(2) + "B" : n >= 1e6 ? (n / 1e6).toFixed(1) + "M" : n >= 1e3 ? (n / 1e3).toFixed(1) + "K" : String(n));
  const pct = (v, t) => (t ? ((v / t) * 100).toFixed(1) : "0.0") + "%";
  const dot = (s) => s.replaceAll("-", ".");
  const COLOR = { codex: "var(--tool-codex)", claude: "var(--tool-claude)", gemini: "var(--tool-gemini)" };
  let view = "all";
  try { view = localStorage.getItem("aiUsageView") || "all"; } catch {}

  function render(J) {
    const tools = J.tools;
    const ids = tools.map((t) => t.id);
    if (view !== "all" && !ids.includes(view)) view = "all";
    const tool = tools.find((t) => t.id === view);
    const T = tool ? tool.totals : J.totals;
    const range = tool ? tool.range : J.range;
    const name = tool ? tool.name : "AI";

    // 머리말 · 전환 버튼
    $("#usageTitle").textContent = `${name} 사용 요약`;
    $("#usageMeta").innerHTML = range.activeDays
      ? `${esc(dot(range.from))} – ${esc(dot(range.to))} · 활동일 ${range.activeDays}일 · ${esc(tool ? tool.detail : "Codex · Claude · Gemini")} 로컬 기록 자동 집계 · ${esc(J.generatedAt.slice(0, 10))} 업데이트`
      : `${esc(tool?.detail || "")} 기록이 아직 없습니다`;
    $("#usageSwitch").innerHTML = [{ id: "all", name: "전체", totals: J.totals }, ...tools].map((t) => `
      <button class="chip chip--tool" type="button" data-view="${esc(t.id)}" aria-pressed="${t.id === view}">
        ${t.id !== "all" ? `<i style="background:${COLOR[t.id]}"></i>` : ""}${esc(t.name)}<span class="count">${nf.format(t.totals.requests)}</span>
      </button>`).join("");

    // KPI · 활동
    $("#usageKpis").innerHTML = [
      ["작업 세션", T.sessions, "개"], ["작업 요청", T.requests, "건"], ["도구 실행", T.toolRuns, "회"], ["코드 패치", T.patches, "회"],
    ].map(([l, v, u]) => `<div class="kpi"><div class="kpi__label">${l}</div><div class="kpi__value">${nf.format(v)}<small>${u}</small></div></div>`).join("");
    $("#usageActivity").innerHTML = [
      ["요청당 도구 실행", `약 ${(T.toolRuns / Math.max(1, T.requests)).toFixed(1)}회`],
      ["캐시 재사용률", `약 ${Math.round(T.cacheHitRate * 100)}%`],
      ["입력 · 출력 토큰", `${compact(T.inputTokens)} · ${compact(T.outputTokens)}`],
      ["활동일", `${nf.format(range.activeDays)}일`],
    ].map(([l, v]) => `<div class="act"><span>${l}</span><b>${esc(v)}</b></div>`).join("");

    // 도구별 비중 (전체 보기에서만)
    const share = $("#toolShare");
    share.hidden = Boolean(tool);
    if (!tool) {
      const total = J.totals.requests;
      share.innerHTML = `
        <div class="toolshare__bar" role="img" aria-label="도구별 작업 요청 비중: ${tools.map((t) => `${t.name} ${pct(t.totals.requests, total)}`).join(", ")}">
          ${tools.map((t) => `<span style="flex:${t.totals.requests} 1 0;background:${COLOR[t.id]}"></span>`).join("")}
        </div>
        <ul class="toolshare__legend">${tools.map((t) => `
          <li><i style="background:${COLOR[t.id]}"></i><b>${esc(t.name)}</b><span>${nf.format(t.totals.requests)}건 · ${pct(t.totals.requests, total)}</span><em>${esc(t.detail)}</em></li>`).join("")}
        </ul>`;
    }

    // 프로젝트별 요청
    const key = tool ? tool.id : "requests";
    const projects = J.projects.map((p) => ({ ...p, value: p[key] })).filter((p) => p.value > 0).sort((a, b) => b.value - a.value);
    const projMax = Math.max(1, ...projects.map((p) => p.value));
    const projTotal = projects.reduce((a, p) => a + p.value, 0);
    $("#jobTitle").textContent = `프로젝트별 ${name} 작업 요청`;
    const bars = $("#jobBars");
    bars.innerHTML = projects.length ? projects.map((p, i) => {
      let bg = COLOR[view] || "var(--bar)";
      if (!tool) {
        let at = 0;
        bg = "linear-gradient(90deg," + ids.filter((id) => p[id]).map((id) => { const a = at; at += (p[id] / p.requests) * 100; return `${COLOR[id]} ${a}% ${at}%`; }).join(",") + ")";
      }
      return `<li class="hbar" data-i="${i}" tabindex="0" aria-label="${esc(p.name)} ${p.value}건, ${pct(p.value, projTotal)}">
        <span class="hbar__name">${esc(p.name)}</span>
        <span class="hbar__track"><span class="hbar__fill" style="width:${(p.value / projMax) * 100}%;background:${bg}"></span></span>
        <span class="hbar__val">${nf.format(p.value)}</span></li>`;
    }).join("") : `<li class="usage__empty">기록 없음</li>`;
    bars._data = { projects, projTotal, tools };

    // 단계 차트는 Codex 기록에만 있음
    $("#stagePanel").classList.toggle("is-muted", Boolean(tool) && tool.id !== "codex");
    $("#stageNote").textContent = "Codex 기록 기준 · 도구 사용 패턴으로 단계 분류 (Claude · Gemini 기록은 단계 정보 없음)";

    // 최근 활동일 30일
    const pick = (d) => (tool ? d[tool.id]?.requests || 0 : ids.reduce((a, id) => a + (d[id]?.requests || 0), 0));
    const days = J.daily.filter((d) => pick(d) > 0).slice(-30);
    const panel = $("#dailyPanel");
    panel.hidden = !days.length;
    $("#dailyTitle").textContent = `최근 활동일 30일 ${name} 작업 요청`;
    if (days.length) {
      const max = Math.max(1, ...days.map(pick));
      const cols = $("#dailyCols");
      cols.setAttribute("aria-label", `최근 활동일 ${days.length}일 ${name} 요청 수, 최대 ${max}건`);
      cols.innerHTML = days.map((d, i) => {
        const total = pick(d);
        let bg = COLOR[view] || "var(--bar)";
        if (!tool) {
          let at = 0;
          bg = "linear-gradient(0deg," + ids.filter((id) => d[id]?.requests).map((id) => { const a = at; at += (d[id].requests / total) * 100; return `${COLOR[id]} ${a}% ${at}%`; }).join(",") + ")";
        }
        return `<span class="col" data-i="${i}" style="--h:${(total / max) * 100}%"><i style="background:${bg}"></i></span>`;
      }).join("");
      $("#dailyAxis").innerHTML = `<span>${esc(dot(days[0].date.slice(5)))}</span><span>최대 ${nf.format(max)}건</span><span>${esc(dot(days.at(-1).date.slice(5)))}</span>`;
      cols._data = { days, tools: tool ? [tool] : tools };
    }
  }

  function bind(J) {
    const tip = $("#tooltip");
    const show = (e, html) => {
      tip.innerHTML = html; tip.hidden = false;
      const r = tip.getBoundingClientRect();
      let x = e.clientX + 14, y = e.clientY + 14;
      if (x + r.width > innerWidth - 8) x = e.clientX - r.width - 14;
      if (y + r.height > innerHeight - 8) y = e.clientY - r.height - 14;
      tip.style.left = x + "px"; tip.style.top = y + "px";
    };
    const hide = () => { tip.hidden = true; };
    // main.js가 붙인 Codex 전용 이벤트를 떼기 위해 빈 복제본으로 교체합니다.
    for (const id of ["jobBars", "dailyCols"]) { const el = document.getElementById(id); el.replaceWith(el.cloneNode(false)); }

    const projectTip = (e) => {
      const r = e.target.closest(".hbar"); const d = $("#jobBars")._data; if (!r || !d) return hide();
      const p = d.projects[r.dataset.i];
      const parts = view === "all" ? d.tools.filter((t) => p[t.id]).map((t) => `${esc(t.name)} ${nf.format(p[t.id])}건`).join(" · ") : "";
      show(e, `<b>${esc(p.name)}</b><span>${nf.format(p.value)}건 · ${pct(p.value, d.projTotal)}${parts ? "<br/>" + parts : ""}</span>`);
    };
    const dayTip = (e) => {
      const c = e.target.closest(".col"); const d = $("#dailyCols")._data; if (!c || !d) return hide();
      const day = d.days[c.dataset.i];
      const rows = d.tools.filter((t) => day[t.id]).map((t) => `${esc(t.name)} 요청 ${nf.format(day[t.id].requests)}건 · 도구 ${nf.format(day[t.id].toolRuns)}회`).join("<br/>");
      show(e, `<b>${esc(day.date)}</b><span>${rows}</span>`);
    };
    // 마우스는 올리면, 터치 기기는 탭하면 보입니다. 바깥을 탭하면 닫힙니다.
    for (const [id, fn] of [["jobBars", projectTip], ["dailyCols", dayTip]]) {
      $("#" + id).addEventListener("mousemove", fn);
      $("#" + id).addEventListener("click", fn);
      $("#" + id).addEventListener("mouseleave", hide);
    }
    document.addEventListener("click", (e) => { if (!e.target.closest("#jobBars, #dailyCols")) hide(); });

    $("#usageSwitch").addEventListener("click", (e) => {
      const b = e.target.closest("[data-view]"); if (!b) return;
      view = b.dataset.view;
      try { localStorage.setItem("aiUsageView", view); } catch {}
      render(J);
    });
    render(J);
  }

  const start = () => { const J = D.ai?.usageAll; if (J?.schemaVersion === 1 && Array.isArray(J.tools)) { try { bind(J); } catch (e) { console.warn("ai-usage.json 적용 실패", e); } } };
  const kpis = $("#usageKpis");
  if (!kpis) return;
  if (kpis.children.length) start();
  else {
    const mo = new MutationObserver(() => { if (kpis.children.length) { mo.disconnect(); start(); } });
    mo.observe(kpis, { childList: true });
  }
})();
