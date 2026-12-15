(() => {
  "use strict";

  const STORAGE_KEYS = {
    PROGRESS: "vocab_app_progress_v1",
    SETTINGS: "vocab_app_settings_v1",
    CUSTOM_GROUPS: "vocab_app_custom_groups_v1",
    SYNC: "vocab_app_sync_v1"
  };

  // 云同步服务端点：在线访问用同源接口，电脑本地双击 file:// 打开时直连 Netlify 免 VPN 中转接口
  const DEFAULT_CLOUD_ORIGIN = "https://lsvocab118.netlify.app";
  function getSyncApiUrl() {
    if (window.location.protocol === "http:" || window.location.protocol === "https:") {
      if (window.location.hostname.endsWith("netlify.app")) {
        return "/.netlify/functions/sync";
      }
    }
    return `${DEFAULT_CLOUD_ORIGIN}/.netlify/functions/sync`;
  }

  // 中文近义/同语义簇（防止同一题出现意思相近的选项）
  const SEMANTIC_CLUSTERS = [
    ["冒充", "假冒", "伪装", "假的", "虚构", "合成"],
    ["控制", "抑制", "限制", "局限", "阻碍", "遏制"],
    ["区分", "辨别", "分别", "区别", "分开", "明显不同"],
    ["证实", "认可", "证明", "有效", "可行", "成立", "站得住脚"],
    ["利用", "开发", "使用", "误用", "滥用"],
    ["足够", "充分", "大量", "实质性", "相当大"],
    ["显著", "惊人", "相当", "极大地", "深刻地"],
    ["期待", "预期", "期望", "预见", "预知", "预测", "预言"],
    ["促进", "便利", "有助于", "激励", "激发"],
    ["痛苦", "苦难", "沮丧", "厌恶", "反感", "无聊", "厌倦"],
    ["保持", "保留", "维持", "持续", "耐用", "持久"],
    ["取消", "搁置", "推迟", "中断", "扰乱"],
    ["激增", "攀升", "新高", "增加", "积累", "扩大", "延伸", "扩展"],
    ["缩小", "收缩", "缩水", "降低", "低估", "削弱", "破坏"],
    ["代表", "象征", "体现", "说明", "举例"],
    ["模仿", "仿效", "重复"],
    ["建立", "制定", "规划", "形成", "实施", "施行"],
    ["获得", "习得", "收获", "取得"],
    ["监督", "监管", "指导", "管理", "主管", "上司"],
    ["理想", "可取", "最佳", "完美"],
    ["明确", "精确", "确定", "明白"],
    ["处理", "应对", "解决", "补救", "纠正"],
    ["忽略", "疏忽", "分心", "干扰"],
    ["主要", "主流", "首领"],
    ["同时", "立刻", "迅速"],
    ["对抗", "反抗", "叛逆", "违背", "抵制", "抵抗", "反对", "斗争", "打击"],
    ["相似", "类似", "一样", "同样", "一致", "相符"],
    ["敏感", "易受影响", "不敏感"],
    ["合理", "明智", "有意义", "说得通"],
    ["假设", "以为", "归因", "归结", "取决于", "基于"],
    ["变化", "改变", "不同", "不断变化"],
    ["承受", "忍受", "承担", "接受"],
    ["同意", "赞成", "支持", "偏爱", "偏袒"],
    ["指控", "指责", "违法", "罪犯", "法律责任"],
    ["工资", "养老金", "拨款", "补助金", "资助"],
    ["解释", "解读", "理解", "可理解"],
    ["缺乏", "不足", "无能", "无力"],
    ["机会", "途径", "方法", "方案", "准则", "标准"],
    ["合并", "混合", "结合", "组成", "构成"],
    ["流行", "盛行", "普遍", "潮流", "趋势"],
    ["精力", "体力", "身体", "锻炼", "健身"]
  ];

  // 提取用于查重的停用字符（无实义虚词/词缀字）
  const STOP_CHARS = new Set([
    "的", "地", "得", "了", "着", "过", "性", "化", "作", "为", "也", "可",
    "常", "作", "某", "人", "物", "事", "之", "于", "在", "对", "与", "和",
    "或", "及", "把", "被", "将", "使", "让", "以", "从", "向", "到", "有",
    "无", "不", "很", "较", "更", "最", "一", "个", "种", "些", "等", "中",
    "上", "下", "来", "去", "做", "成", "出", "起", "原", "形", "见", "注",
    "常", "美", "英", "搭", "配", "词", "短", "语"
  ]);

  const state = {
    groups: [],
    allWords: [],
    wordByKey: new Map(),
    progress: {},
    settings: {
      groupId: "all",
      mode: "smart",
      autoSpeak: true,
      showPos: true,
      theme: "light"
    },
    queue: [],
    currentIndex: 0,
    roundStats: {
      answered: 0,
      firstTryCorrect: 0,
      wrongKeys: []
    },
    currentQuestion: null,
    sync: {
      key: "",
      lastSyncedAt: 0,
      status: "idle", // idle | syncing | synced | error
      lastError: ""
    }
  };

  // DOM 缓存
  const el = {};

  function cacheDom() {
    const ids = [
      "groupSelect", "modeSelect", "toggleAutoSpeak", "togglePosHint",
      "openWordlistBtn", "totalWordCount", "openSyncBtn", "syncDot", "syncBtnLabel",
      "toggleThemeBtn", "themeIcon",
      "progressFill", "progressText", "accuracyText", "masteredCount", "wrongCount",
      "quizCard", "wordGroupTag", "wordStatusTag", "starBtn", "markMasteredBtn",
      "currentWord", "speakBtn", "wordPhonetic", "wordPos", "wordSubHint", "optionsGrid",
      "revealAllBtn", "nextBtn",
      "completeCard", "completeSummary", "retryWrongBtn", "restartRoundBtn",
      "emptyCard", "emptyTitle", "emptyDesc", "backToAllBtn",
      "wordlistModal", "closeWordlistBtn", "searchInput", "modalGroupFilter",
      "openImportBtn", "resetProgressBtn", "importPanel", "importGroupName",
      "importTextarea", "confirmImportBtn", "cancelImportBtn", "wordlistBody",
      "syncModal", "closeSyncBtn", "syncModalDot", "syncStatusTitle", "syncStatusDetail",
      "syncKeyInput", "toggleSyncKeyVis", "saveAndSyncBtn", "disconnectSyncBtn",
      "exportBackupBtn", "importBackupBtn", "importBackupFile"
    ];
    ids.forEach((id) => {
      el[id] = document.getElementById(id);
    });
  }

  // 安全读取 localStorage
  function loadJSON(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  }

  function saveJSON(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // 忽略隐私模式等存储受限情况
    }
  }

  function getWordKey(item) {
    return `${item.groupId}::${item.id}`;
  }

  function getSpeakText(item) {
    if (item.speak) return item.speak;
    const raw = String(item.word || "").split("/")[0];
    return raw
      .replace(/（.*?）|\(.*?\)/g, "")
      .replace(/\.\.\.|……/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  // 标准化中文释义（去掉括号补充说明、标点，拆分成多个义项）
  function cleanMeaningForCompare(meaning) {
    return (meaning || "")
      .replace(/（[^）]*）|\([^)]*\)/g, "")
      .replace(/……|\.\.\.|[A-Za-z]/g, "")
      .trim();
  }

  function splitGlosses(meaning) {
    const cleaned = cleanMeaningForCompare(meaning);
    return cleaned
      .split(/[；;、,，/]+/)
      .map((s) => s.trim())
      .filter(Boolean);
  }

  function extractContentChars(meaning) {
    const cleaned = cleanMeaningForCompare(meaning);
    const chars = new Set();
    for (const ch of cleaned) {
      if (/[\u4e00-\u9fa5]/.test(ch) && !STOP_CHARS.has(ch)) {
        chars.add(ch);
      }
    }
    return chars;
  }

  function extractClusterIds(meaning) {
    const cleaned = cleanMeaningForCompare(meaning);
    const matched = new Set();
    SEMANTIC_CLUSTERS.forEach((cluster, idx) => {
      for (const kw of cluster) {
        if (cleaned.includes(kw)) {
          matched.add(idx);
          break;
        }
      }
    });
    return matched;
  }

  // 提取英文词根前缀，防止同源词（如 distinct / distinction / distinguish）混入同一题选项
  function extractEnglishStem(word) {
    const base = word
      .replace(/（.*?）|\(.*?\)/g, "")
      .toLowerCase()
      .replace(/[^a-z\s-]/g, " ")
      .trim();
    const tokens = base.split(/[\s-]+/).filter((t) => t.length >= 4);
    return tokens.map((t) => t.slice(0, Math.min(5, t.length)));
  }

  // 预计算词条的查重/相似度特征缓存，保证 2000+ 词出题零卡顿
  function precomputeWordMeta(item) {
    const enLower = getSpeakText(item).toLowerCase();
    const cleanMeaning = cleanMeaningForCompare(item.meaning);
    item._meta = {
      enLower,
      stems: extractEnglishStem(enLower.replace(/^(in|un|dis|non)/, "")),
      cleanMeaning,
      glosses: splitGlosses(item.meaning),
      clusters: extractClusterIds(item.meaning),
      chars: extractContentChars(item.meaning),
      searchText: `${item.word} ${item.meaning} ${item.pos}`.toLowerCase()
    };
  }

  // 判断两个词条的中文释义或英文词根是否相同/相近（使用预计算缓存）
  function isMeaningTooSimilar(itemA, itemB) {
    if (!itemA || !itemB) return false;
    if (!itemA._meta) precomputeWordMeta(itemA);
    if (!itemB._meta) precomputeWordMeta(itemB);

    const mA = itemA._meta;
    const mB = itemB._meta;

    // 1. 英文完全一致
    if (mA.enLower === mB.enLower) return true;

    // 2. 英文同源词前缀高度重合（如 sensitive / sensitivity / insensitive）
    for (const sa of mA.stems) {
      for (const sb of mB.stems) {
        if (sa === sb && sa.length >= 5) return true;
      }
    }

    // 3. 中文整串包含或高度重合
    if (!mA.cleanMeaning || !mB.cleanMeaning) return false;
    if (
      mA.cleanMeaning === mB.cleanMeaning ||
      mA.cleanMeaning.includes(mB.cleanMeaning) ||
      mB.cleanMeaning.includes(mA.cleanMeaning)
    ) {
      return true;
    }

    // 4. 任一子义项相同或包含
    for (const ga of mA.glosses) {
      for (const gb of mB.glosses) {
        if (ga === gb) return true;
        if (ga.length >= 2 && gb.length >= 2 && (ga.includes(gb) || gb.includes(ga))) {
          return true;
        }
      }
    }

    // 5. 同义语义簇冲突
    for (const cid of mA.clusters) {
      if (mB.clusters.has(cid)) return true;
    }

    // 6. 实义汉字重叠 >= 2 个
    let overlap = 0;
    for (const ch of mA.chars) {
      if (mB.chars.has(ch)) {
        overlap += 1;
        if (overlap >= 2) return true;
      }
    }

    return false;
  }

  // 加载词库数据（内置导入数据 + 浏览器本地新增分组）
  function buildWordBank() {
    const baseGroups = Array.isArray(window.WORD_GROUPS) ? window.WORD_GROUPS : [];
    const customGroups = loadJSON(STORAGE_KEYS.CUSTOM_GROUPS, []);
    state.groups = [...baseGroups, ...customGroups];
    state.allWords = [];
    state.wordByKey.clear();

    state.groups.forEach((group) => {
      (group.words || []).forEach((w, idx) => {
        const item = {
          id: w.id ?? `${group.id}-${idx + 1}`,
          word: String(w.word || "").trim(),
          syllable: w.syllable ? String(w.syllable).trim() : "",
          phonetic: w.phonetic ? String(w.phonetic).trim() : "",
          speak: w.speak ? String(w.speak).trim() : "",
          pos: String(w.pos || "").trim(),
          meaning: String(w.meaning || "").trim(),
          groupId: group.id,
          groupName: group.name
        };
        const key = getWordKey(item);
        item.key = key;
        precomputeWordMeta(item);
        state.allWords.push(item);
        state.wordByKey.set(key, item);
      });
    });
  }

  function getProgressRecord(key) {
    if (!state.progress[key]) {
      state.progress[key] = {
        seen: 0,
        correct: 0,
        wrong: 0,
        mastered: false,
        starred: false,
        lastWrong: false,
        updatedAt: 0
      };
    }
    return state.progress[key];
  }

  function saveProgress(triggerCloud = true) {
    saveJSON(STORAGE_KEYS.PROGRESS, state.progress);
    if (triggerCloud) {
      scheduleCloudSync();
    }
  }

  function saveSyncConfig() {
    saveJSON(STORAGE_KEYS.SYNC, {
      key: state.sync.key,
      lastSyncedAt: state.sync.lastSyncedAt
    });
  }

  function formatSyncTime(ts) {
    if (!ts) return "从未同步";
    const d = new Date(ts);
    const pad = (n) => String(n).padStart(2, "0");
    return `${d.getMonth() + 1}/${d.getDate()} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
  }

  function updateSyncUI() {
    const { key, status, lastSyncedAt, lastError } = state.sync;
    const dotClass =
      status === "syncing"
        ? "sync-dot syncing"
        : status === "synced"
        ? "sync-dot synced"
        : status === "error"
        ? "sync-dot error"
        : "sync-dot";

    if (el.syncDot) el.syncDot.className = dotClass;
    if (el.syncModalDot) el.syncModalDot.className = dotClass;

    if (el.syncBtnLabel) {
      if (!key) el.syncBtnLabel.textContent = "云同步";
      else if (status === "syncing") el.syncBtnLabel.textContent = "同步中...";
      else if (status === "synced") el.syncBtnLabel.textContent = "已云同步";
      else if (status === "error") el.syncBtnLabel.textContent = "同步失败";
      else el.syncBtnLabel.textContent = "云同步";
    }

    if (el.openSyncBtn) {
      el.openSyncBtn.classList.toggle("active", Boolean(key && status === "synced"));
    }

    if (el.syncStatusTitle && el.syncStatusDetail) {
      if (!key) {
        el.syncStatusTitle.textContent = "尚未开启云同步";
        el.syncStatusDetail.textContent =
          "输入你的专属同步口令并连接，之后每次背词、点红心收藏都会自动同步到云端，手机和电脑互通且不怕清缓存。";
      } else if (status === "syncing") {
        el.syncStatusTitle.textContent = "正在与云端同步...";
        el.syncStatusDetail.textContent = "正在安全合并手机与电脑的错题本、收藏和进度。";
      } else if (status === "synced") {
        el.syncStatusTitle.textContent = "云同步已开启（自动运行中）";
        el.syncStatusDetail.textContent = `上次同步：${formatSyncTime(lastSyncedAt)} · 每次答题与点红心后自动静默同步。`;
      } else if (status === "error") {
        el.syncStatusTitle.textContent = "云同步暂时失败";
        el.syncStatusDetail.textContent = lastError || "请检查网络或同步口令是否正确（不影响本地正常背诵）。";
      } else {
        el.syncStatusTitle.textContent = "已配置同步口令";
        el.syncStatusDetail.textContent = `上次同步：${formatSyncTime(lastSyncedAt)}`;
      }
    }

    if (el.disconnectSyncBtn) {
      el.disconnectSyncBtn.classList.toggle("hidden", !key);
    }
    if (el.saveAndSyncBtn) {
      el.saveAndSyncBtn.textContent = key ? "立即同步" : "连接并立即同步";
      el.saveAndSyncBtn.disabled = status === "syncing";
    }
  }

  let cloudSyncTimer = null;
  let cloudSyncInFlight = false;
  let cloudSyncPending = false;
  let cloudSyncDirty = false;
  let cloudSyncCooldownUntil = 0;

  // 智能批量节流同步：连续刷词时合并为每 25 秒同步一次，避免触发 GitHub 写入频控
  const SYNC_MIN_INTERVAL_MS = 25000;
  const SYNC_DEBOUNCE_MS = 8000;

  function scheduleCloudSync() {
    if (!state.sync.key) return;
    cloudSyncDirty = true;
    clearTimeout(cloudSyncTimer);

    const now = Date.now();
    const waitCooldown = Math.max(0, cloudSyncCooldownUntil - now);
    const waitInterval = Math.max(0, SYNC_MIN_INTERVAL_MS - (now - state.sync.lastSyncedAt));
    const delay = Math.max(SYNC_DEBOUNCE_MS, waitInterval, waitCooldown);

    cloudSyncTimer = setTimeout(() => {
      syncWithCloud("merge", true);
    }, delay);
  }

  async function syncWithCloud(mode = "merge", silent = false, useKeepalive = false) {
    if (!state.sync.key) return false;
    if (silent && Date.now() < cloudSyncCooldownUntil) {
      scheduleCloudSync();
      return false;
    }
    if (cloudSyncInFlight) {
      cloudSyncPending = true;
      return false;
    }

    cloudSyncInFlight = true;
    state.sync.status = "syncing";
    state.sync.lastError = "";
    updateSyncUI();

    try {
      const customGroups = loadJSON(STORAGE_KEYS.CUSTOM_GROUPS, []);
      const res = await fetch(getSyncApiUrl(), {
        method: "POST",
        keepalive: Boolean(useKeepalive),
        headers: {
          "Content-Type": "application/json",
          "x-sync-key": state.sync.key
        },
        body: JSON.stringify({
          mode,
          progress: state.progress,
          customGroups
        })
      });

      const payload = await res.json().catch(() => ({}));
      if (!res.ok || !payload.ok) {
        if (res.status === 429 || res.status === 403) {
          const waitSec = Number(payload.retryAfterSec || 120);
          cloudSyncCooldownUntil = Date.now() + waitSec * 1000;
          cloudSyncDirty = true;
        }
        throw new Error(payload.error || `请求失败 (${res.status})`);
      }

      const data = payload.data || {};
      if (data.progress && typeof data.progress === "object") {
        state.progress = data.progress;
        saveJSON(STORAGE_KEYS.PROGRESS, state.progress);
      }

      if (Array.isArray(data.customGroups)) {
        const prevRaw = JSON.stringify(customGroups);
        const nextRaw = JSON.stringify(data.customGroups);
        if (prevRaw !== nextRaw) {
          saveJSON(STORAGE_KEYS.CUSTOM_GROUPS, data.customGroups);
          buildWordBank();
        }
      }

      cloudSyncDirty = false;
      cloudSyncCooldownUntil = 0;
      state.sync.status = "synced";
      state.sync.lastSyncedAt = Date.now();
      state.sync.lastError = "";
      saveSyncConfig();
      updateSyncUI();

      // 静默刷新统计、下拉计数和当前题目状态，不打断正在背的这道题
      populateSelects();
      updateStatsBar();
      syncCurrentWordHeaderState();
      if (state.currentQuestion && state.currentQuestion.optionCards) {
        state.currentQuestion.options.forEach((opt, idx) => {
          const card = state.currentQuestion.optionCards[idx];
          const heartBtn = card && card.querySelector(".mini-heart-btn");
          if (heartBtn) {
            const active = isHeartedWord(opt.item.key);
            heartBtn.classList.toggle("active", active);
            heartBtn.setAttribute("aria-pressed", String(active));
          }
        });
      }
      return true;
    } catch (err) {
      state.sync.status = "error";
      state.sync.lastError = err.message || "网络异常，稍后会自动重试";
      updateSyncUI();
      if (cloudSyncDirty && Date.now() < cloudSyncCooldownUntil) {
        scheduleCloudSync();
      }
      if (!silent) {
        console.warn("Cloud sync error:", err);
      }
      return false;
    } finally {
      cloudSyncInFlight = false;
      if (cloudSyncPending) {
        cloudSyncPending = false;
        scheduleCloudSync();
      }
    }
  }

  function exportLocalBackup() {
    const data = {
      version: 1,
      exportedAt: new Date().toISOString(),
      progress: state.progress,
      customGroups: loadJSON(STORAGE_KEYS.CUSTOM_GROUPS, [])
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `vocab-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function importLocalBackupFile(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || "{}"));
        if (!parsed || typeof parsed.progress !== "object") {
          alert("备份文件格式无效。");
          return;
        }
        // 合并导入进度
        for (const [k, rec] of Object.entries(parsed.progress)) {
          const cur = state.progress[k];
          if (!cur || Number(rec.updatedAt || 0) >= Number(cur.updatedAt || 0)) {
            state.progress[k] = rec;
          }
        }
        if (Array.isArray(parsed.customGroups) && parsed.customGroups.length > 0) {
          const existing = loadJSON(STORAGE_KEYS.CUSTOM_GROUPS, []);
          const byId = new Map(existing.map((g) => [g.id, g]));
          parsed.customGroups.forEach((g) => {
            if (g && g.id) byId.set(g.id, g);
          });
          saveJSON(STORAGE_KEYS.CUSTOM_GROUPS, Array.from(byId.values()));
          buildWordBank();
        }
        saveProgress(true);
        populateSelects();
        updateStatsBar();
        syncCurrentWordHeaderState();
        alert("本地备份导入成功，已与当前进度合并！");
      } catch {
        alert("读取备份文件失败，请确认选择了正确的 .json 备份文件。");
      }
    };
    reader.readAsText(file, "utf-8");
  }

  function saveSettings() {
    saveJSON(STORAGE_KEYS.SETTINGS, state.settings);
  }

  function applyTheme() {
    document.documentElement.setAttribute("data-theme", state.settings.theme);
    el.themeIcon.textContent = state.settings.theme === "dark" ? "☀️" : "🌙";
  }

  function populateSelects() {
    const optionsHtml = [
      `<option value="all">全部词库（${state.allWords.length} 词）</option>`,
      `<option value="wrong">错题本（${countWrongWords()} 词）</option>`,
      `<option value="starred">收藏生词（${countStarredWords()} 词）</option>`,
      `<option value="unmastered">未掌握词（${countUnmasteredWords()} 词）</option>`
    ];

    state.groups.forEach((g) => {
      optionsHtml.push(`<option value="${g.id}">${g.name}（${g.words.length} 词）</option>`);
    });

    el.groupSelect.innerHTML = optionsHtml.join("");
    if (
      [...el.groupSelect.options].some((opt) => opt.value === state.settings.groupId)
    ) {
      el.groupSelect.value = state.settings.groupId;
    } else {
      state.settings.groupId = "all";
      el.groupSelect.value = "all";
    }

    el.modeSelect.value = state.settings.mode;
    el.totalWordCount.textContent = String(state.allWords.length);

    // 弹窗筛选框
    const filterHtml = [`<option value="all">全部分组 (${state.allWords.length})</option>`];
    state.groups.forEach((g) => {
      filterHtml.push(`<option value="${g.id}">${g.name} (${g.words.length})</option>`);
    });
    el.modalGroupFilter.innerHTML = filterHtml.join("");
  }

  function countWrongWords() {
    return state.allWords.filter((w) => {
      const p = state.progress[w.key];
      return p && (p.lastWrong || p.wrong > p.correct);
    }).length;
  }

  function countStarredWords() {
    return state.allWords.filter((w) => state.progress[w.key]?.starred).length;
  }

  function countMasteredWords() {
    return state.allWords.filter((w) => state.progress[w.key]?.mastered).length;
  }

  function countUnmasteredWords() {
    return state.allWords.filter((w) => !state.progress[w.key]?.mastered).length;
  }

  function getScopedWords(groupId = state.settings.groupId) {
    if (groupId === "all") return [...state.allWords];
    if (groupId === "wrong") {
      return state.allWords.filter((w) => {
        const p = state.progress[w.key];
        return p && (p.lastWrong || p.wrong > p.correct);
      });
    }
    if (groupId === "starred") {
      return state.allWords.filter((w) => state.progress[w.key]?.starred);
    }
    if (groupId === "unmastered") {
      return state.allWords.filter((w) => !state.progress[w.key]?.mastered);
    }
    return state.allWords.filter((w) => w.groupId === groupId);
  }

  function shuffle(arr) {
    const copy = [...arr];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  // 根据所选模式构建本轮题目队列
  function buildQueue(customPool = null) {
    const pool = customPool ? [...customPool] : getScopedWords();
    if (pool.length === 0) {
      state.queue = [];
      return;
    }

    const mode = state.settings.mode;
    if (mode === "order") {
      state.queue = pool;
    } else if (mode === "random") {
      state.queue = shuffle(pool);
    } else {
      // 智能排序：上次做错 > 新词（未背过） > 正确率低的未掌握词 > 已掌握词
      const shuffled = shuffle(pool);
      shuffled.sort((a, b) => {
        const pa = getProgressRecord(a.key);
        const pb = getProgressRecord(b.key);
        const score = (p) => {
          if (p.lastWrong) return 0;
          if (p.seen === 0) return 1;
          if (!p.mastered) return 2 + (p.correct - p.wrong) * 0.1;
          return 10 + p.correct;
        };
        return score(pa) - score(pb);
      });
      state.queue = shuffled;
    }
  }

  function startRound(customPool = null) {
    buildQueue(customPool);
    state.currentIndex = 0;
    state.roundStats = {
      answered: 0,
      firstTryCorrect: 0,
      wrongKeys: []
    };

    if (state.queue.length === 0) {
      showEmptyState();
      return;
    }

    el.completeCard.classList.add("hidden");
    el.emptyCard.classList.add("hidden");
    el.quizCard.classList.remove("hidden");

    renderCurrentQuestion();
    updateStatsBar();
  }

  function showEmptyState() {
    el.quizCard.classList.add("hidden");
    el.completeCard.classList.add("hidden");
    el.emptyCard.classList.remove("hidden");

    if (state.settings.groupId === "wrong") {
      el.emptyTitle.textContent = "错题本目前是空的";
      el.emptyDesc.textContent = "太棒了！你当前没有待攻克的错题，可以切换到其他分组继续背诵。";
    } else if (state.settings.groupId === "starred") {
      el.emptyTitle.textContent = "还没有收藏生词";
      el.emptyDesc.textContent = "背诵时点击卡片右上角的“☆ 收藏”，重点词就会汇集到这里。";
    } else {
      el.emptyTitle.textContent = "当前分类暂无单词";
      el.emptyDesc.textContent = "你可以切换到“全部词库”或具体分组继续背诵。";
    }
    updateStatsBar();
  }

  // 高效随机抽样挑选 3 个不重复、不近义的中文干扰项（避免每次全库洗牌）
  function pickDistractors(target) {
    const scoped = getScopedWords();
    const chosen = [];
    const triedKeys = new Set([target.key]);

    const trySampleFromPool = (pool, strictSimilarity, maxTries) => {
      const n = pool.length;
      if (n === 0) return;

      // 池子较小时直接洗牌遍历，池子较大时随机下标抽样，零卡顿
      if (n <= 80) {
        const shuffled = shuffle(pool);
        for (const cand of shuffled) {
          if (chosen.length >= 3) break;
          if (triedKeys.has(cand.key)) continue;
          if (!canAcceptDistractor(target, chosen, cand, strictSimilarity)) continue;
          triedKeys.add(cand.key);
          chosen.push(cand);
        }
        return;
      }

      for (let t = 0; t < maxTries && chosen.length < 3; t++) {
        const cand = pool[Math.floor(Math.random() * n)];
        if (!cand || triedKeys.has(cand.key)) continue;
        if (!canAcceptDistractor(target, chosen, cand, strictSimilarity)) continue;
        triedKeys.add(cand.key);
        chosen.push(cand);
      }
    };

    trySampleFromPool(scoped, true, 60);
    if (chosen.length < 3) trySampleFromPool(state.allWords, true, 80);
    if (chosen.length < 3) trySampleFromPool(state.allWords, false, 120);

    return chosen;
  }

  function canAcceptDistractor(target, chosen, cand, strictSimilarity) {
    if (strictSimilarity) {
      if (isMeaningTooSimilar(target, cand)) return false;
      if (chosen.some((c) => isMeaningTooSimilar(c, cand))) return false;
      return true;
    }
    const tClean = target._meta?.cleanMeaning ?? cleanMeaningForCompare(target.meaning);
    const cClean = cand._meta?.cleanMeaning ?? cleanMeaningForCompare(cand.meaning);
    const tEn = target._meta?.enLower ?? getSpeakText(target).toLowerCase();
    const cEn = cand._meta?.enLower ?? getSpeakText(cand).toLowerCase();
    if (cClean === tClean || cEn === tEn) return false;
    if (chosen.some((c) => (c._meta?.cleanMeaning ?? cleanMeaningForCompare(c.meaning)) === cClean)) {
      return false;
    }
    return true;
  }

  // 对未预置 syllable 的自定义导入单词做简易音节拆分兜底
  function autoSyllabify(text) {
    return String(text || "").replace(/[A-Za-z]{4,}/g, (word) => {
      if (word.length <= 4) return word;
      const chunks = word.match(/[^aeiouy]*[aeiouy]+(?:[^aeiouy](?![aeiouy]))?/gi);
      if (!chunks || chunks.length <= 1) return word;
      return chunks.join("·");
    });
  }

  function triggerAnimationClass(node, className) {
    if (!node) return;
    node.classList.remove(className);
    void node.offsetWidth;
    node.classList.add(className);
  }

  function renderWordHeading(animate = false) {
    const q = state.currentQuestion;
    if (!q) return;
    const { target, showSyllable } = q;

    el.currentWord.classList.toggle("is-syllable-mode", Boolean(showSyllable));

    if (!showSyllable) {
      el.currentWord.textContent = target.word;
    } else {
      const splitText = target.syllable || autoSyllabify(target.word);
      if (splitText.includes("·")) {
        const safeHtml = escapeHtml(splitText).replace(
          /·/g,
          '<span class="syllable-dot">·</span>'
        );
        el.currentWord.innerHTML = safeHtml;
      } else {
        el.currentWord.innerHTML = `${escapeHtml(target.word)}<span class="single-syllable-badge">单音节</span>`;
      }
    }

    if (animate) {
      triggerAnimationClass(el.currentWord, "word-morph");
    }
  }

  function renderCurrentQuestion() {
    if (state.currentIndex >= state.queue.length) {
      showCompleteState();
      return;
    }

    const target = state.queue[state.currentIndex];
    const distractors = pickDistractors(target);
    const options = shuffle([
      { item: target, isCorrect: true, revealed: false, status: "idle" },
      ...distractors.map((d) => ({
        item: d,
        isCorrect: false,
        revealed: false,
        status: "idle"
      }))
    ]);

    state.currentQuestion = {
      target,
      options,
      solved: false,
      hadWrongAttempt: false,
      showSyllable: false
    };

    const rec = getProgressRecord(target.key);

    el.wordGroupTag.textContent = target.groupName;
    if (rec.mastered) {
      el.wordStatusTag.textContent = "已掌握";
      el.wordStatusTag.className = "tag tag-status mastered";
    } else if (rec.lastWrong || rec.wrong > 0) {
      el.wordStatusTag.textContent = `错题 · 错 ${rec.wrong} 次`;
      el.wordStatusTag.className = "tag tag-status wrong";
    } else if (rec.seen === 0) {
      el.wordStatusTag.textContent = "新词";
      el.wordStatusTag.className = "tag tag-status";
    } else {
      el.wordStatusTag.textContent = `复习 · 对 ${rec.correct} 次`;
      el.wordStatusTag.className = "tag tag-status";
    }

    el.starBtn.classList.toggle("active", Boolean(rec.starred));
    el.starBtn.textContent = rec.starred ? "★ 已收藏" : "☆ 收藏";

    el.markMasteredBtn.classList.toggle("active", Boolean(rec.mastered));
    el.markMasteredBtn.textContent = rec.mastered ? "✓ 已掌握" : "✓ 标为已掌握";

    renderWordHeading(false);
    triggerAnimationClass(document.querySelector(".word-display"), "is-entering");
    el.wordPhonetic.textContent = target.phonetic || "";
    el.wordPos.textContent = state.settings.showPos ? target.pos : "";
    el.wordSubHint.textContent = "请选择正确的中文释义（默认隐藏英文，点击另外 3 个选项即可显示对应英语）";
    el.nextBtn.disabled = true;
    el.nextBtn.textContent =
      state.currentIndex === state.queue.length - 1 ? "完成本轮 ✓" : "下一题 →";
    el.revealAllBtn.textContent = "查看全部选项英文";

    renderOptions();

    if (state.settings.autoSpeak) {
      speakText(getSpeakText(target), false);
    }
  }

  function getOptionBadgeText(opt, solved) {
    if (opt.status === "correct") return "✓ 正确";
    if (opt.status === "wrong") return "✕ 选错了 · 已显示英文";
    if (opt.status === "peeked") return "👁 已查看英文";
    if (solved) return "点我看英文";
    return "";
  }

  function isHeartedWord(key) {
    const rec = state.progress[key];
    return Boolean(rec && rec.starred && (rec.lastWrong || rec.wrong > rec.correct));
  }

  function syncCurrentWordHeaderState() {
    const q = state.currentQuestion;
    if (!q) return;
    const rec = getProgressRecord(q.target.key);

    if (rec.mastered) {
      el.wordStatusTag.textContent = "已掌握";
      el.wordStatusTag.className = "tag tag-status mastered";
    } else if (rec.lastWrong || rec.wrong > 0) {
      el.wordStatusTag.textContent = `错题 · 错 ${rec.wrong} 次`;
      el.wordStatusTag.className = "tag tag-status wrong";
    } else if (rec.seen === 0) {
      el.wordStatusTag.textContent = "新词";
      el.wordStatusTag.className = "tag tag-status";
    } else {
      el.wordStatusTag.textContent = `复习 · 对 ${rec.correct} 次`;
      el.wordStatusTag.className = "tag tag-status";
    }

    el.starBtn.classList.toggle("active", Boolean(rec.starred));
    el.starBtn.textContent = rec.starred ? "★ 已收藏" : "☆ 收藏";

    el.markMasteredBtn.classList.toggle("active", Boolean(rec.mastered));
    el.markMasteredBtn.textContent = rec.mastered ? "✓ 已掌握" : "✓ 标为已掌握";
  }

  function toggleOptionHeart(item, btnEl) {
    const rec = getProgressRecord(item.key);
    const alreadyActive = isHeartedWord(item.key);

    if (!alreadyActive) {
      rec.starred = true;
      rec.lastWrong = true;
      rec.mastered = false;
      if (rec.wrong <= rec.correct) {
        rec.wrong = Math.max(rec.wrong + 1, 1);
      }
      rec.updatedAt = Date.now();
    } else {
      rec.starred = false;
      rec.lastWrong = false;
      if (rec.wrong > rec.correct) {
        rec.wrong = rec.correct;
      }
      rec.updatedAt = Date.now();
    }

    saveProgress();
    populateSelects();
    updateStatsBar();

    const nowActive = isHeartedWord(item.key);
    if (btnEl) {
      btnEl.classList.toggle("active", nowActive);
      btnEl.setAttribute("aria-pressed", String(nowActive));
      btnEl.title = nowActive
        ? "已加入错题本与收藏（再次点击取消）"
        : "加入错题本与收藏";
      if (nowActive) {
        triggerAnimationClass(btnEl, "heart-pop");
      }
    }

    // 如果点的是当前题干词本身，同步刷新顶部状态栏与收藏/掌握按钮
    if (state.currentQuestion && state.currentQuestion.target.key === item.key) {
      syncCurrentWordHeaderState();
    }

    // 同步卡片内可能对应的其他按钮状态
    if (el.wordSubHint) {
      el.wordSubHint.textContent = nowActive
        ? `已将 ${item.word} 加入错题本与收藏 ❤️`
        : `已将 ${item.word} 移出错题本与收藏`;
    }
  }

  function renderOptions() {
    const q = state.currentQuestion;
    if (!q) return;

    el.optionsGrid.innerHTML = "";
    q.optionCards = [];

    q.options.forEach((opt, idx) => {
      const card = document.createElement("div");
      card.className = "option-card";
      card.setAttribute("role", "button");
      card.setAttribute("tabindex", "0");

      const hearted = isHeartedWord(opt.item.key);

      card.innerHTML = `
        <div class="option-main">
          <div class="option-left">
            <span class="option-index">${idx + 1}</span>
            <span class="option-meaning">${escapeHtml(opt.item.meaning)}</span>
          </div>
          <span class="option-badge"></span>
        </div>
        <div class="option-reveal-wrap">
          <div class="option-reveal-inner">
            <div class="option-reveal">
              <div class="reveal-word-wrap">
                <span class="reveal-word">${escapeHtml(opt.item.word)}</span>
                ${opt.item.phonetic ? `<span class="reveal-phonetic">${escapeHtml(opt.item.phonetic)}</span>` : ""}
                <span class="reveal-pos">${escapeHtml(opt.item.pos)}</span>
              </div>
              <div class="reveal-actions">
                <button
                  type="button"
                  class="mini-heart-btn ${hearted ? "active" : ""}"
                  aria-label="加入错题本与收藏"
                  aria-pressed="${hearted}"
                  title="${hearted ? "已加入错题本与收藏（再次点击取消）" : "加入错题本与收藏"}"
                >
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"></path>
                  </svg>
                </button>
                <button type="button" class="mini-speak-btn" title="朗读该词">🔊 发音</button>
              </div>
            </div>
          </div>
        </div>
      `;

      const heartBtn = card.querySelector(".mini-heart-btn");
      heartBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        toggleOptionHeart(opt.item, heartBtn);
      });

      const miniBtn = card.querySelector(".mini-speak-btn");
      miniBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        speakText(getSpeakText(opt.item), false);
      });

      card.addEventListener("click", () => handleOptionClick(idx));
      card.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          handleOptionClick(idx);
        }
      });

      q.optionCards.push(card);
      el.optionsGrid.appendChild(card);
    });

    updateOptionCards();
  }

  // 增量更新选项状态，保留 DOM 以支持丝滑展开与弹跳/晃动动画，不闪烁
  function updateOptionCards(animatedIdx = -1, animType = "") {
    const q = state.currentQuestion;
    if (!q || !q.optionCards) return;

    q.options.forEach((opt, idx) => {
      const card = q.optionCards[idx];
      if (!card) return;

      card.classList.toggle("is-correct", opt.status === "correct");
      card.classList.toggle("is-wrong", opt.status === "wrong");
      card.classList.toggle("is-peeked", opt.status === "peeked");
      card.classList.toggle("revealed", Boolean(opt.revealed));
      card.classList.toggle("can-peek", Boolean(q.solved && !opt.revealed && !opt.isCorrect));

      const badge = card.querySelector(".option-badge");
      if (badge) {
        badge.textContent = getOptionBadgeText(opt, q.solved);
      }

      if (idx === animatedIdx && animType) {
        triggerAnimationClass(card, animType);
      }
    });
  }

  function handleOptionClick(idx) {
    const q = state.currentQuestion;
    if (!q) return;

    const opt = q.options[idx];
    if (!opt) return;

    // 如果题目还没答对
    if (!q.solved) {
      if (opt.isCorrect) {
        q.solved = true;
        opt.status = "correct";
        opt.revealed = true;

        const rec = getProgressRecord(q.target.key);
        rec.seen += 1;
        rec.updatedAt = Date.now();
        state.roundStats.answered += 1;

        if (!q.hadWrongAttempt) {
          rec.correct += 1;
          rec.lastWrong = false;
          state.roundStats.firstTryCorrect += 1;
        } else {
          rec.wrong += 1;
          rec.lastWrong = true;
          rec.mastered = false;
          if (!state.roundStats.wrongKeys.includes(q.target.key)) {
            state.roundStats.wrongKeys.push(q.target.key);
          }
        }
        saveProgress();
        populateSelects();
        updateStatsBar();

        el.nextBtn.disabled = false;
        el.wordSubHint.textContent = "答对了！你还可以点击其余未展开的选项，查看它们对应的英语单词";
        updateOptionCards(idx, "anim-correct");
      } else {
        // 点到另外 3 个错误选项：标红、轻微晃动并丝滑展开它的英语
        if (!opt.revealed) {
          q.hadWrongAttempt = true;
          opt.status = "wrong";
          opt.revealed = true;
          el.wordSubHint.textContent = `“${opt.item.meaning}” 对应的英语是 ${opt.item.word}，请继续选出 ${q.target.word} 的意思`;
          updateOptionCards(idx, "anim-wrong");
        } else {
          speakText(getSpeakText(opt.item), false);
        }
      }
      return;
    }

    // 题目已答对后，点击另外 3 个选项：丝滑显示它的英语（已显示则朗读）
    if (!opt.revealed) {
      opt.revealed = true;
      opt.status = opt.isCorrect ? "correct" : "peeked";
      updateOptionCards();
    } else {
      speakText(getSpeakText(opt.item), false);
    }
  }

  function revealAllOptions() {
    const q = state.currentQuestion;
    if (!q) return;
    const anyHidden = q.options.some((o) => !o.revealed);
    q.options.forEach((o) => {
      if (anyHidden) {
        o.revealed = true;
        if (o.status === "idle") {
          o.status = o.isCorrect ? "correct" : "peeked";
        }
      }
    });
    updateOptionCards();
  }

  function goNextQuestion() {
    if (!state.currentQuestion || !state.currentQuestion.solved) return;
    state.currentIndex += 1;
    renderCurrentQuestion();
    updateStatsBar();
  }

  function showCompleteState() {
    el.quizCard.classList.add("hidden");
    el.emptyCard.classList.add("hidden");
    el.completeCard.classList.remove("hidden");

    const total = state.roundStats.answered;
    const correct = state.roundStats.firstTryCorrect;
    const rate = total > 0 ? Math.round((correct / total) * 100) : 100;
    const wrongCount = state.roundStats.wrongKeys.length;

    el.completeSummary.textContent =
      `本轮共完成 ${total} 个词，一次选对 ${correct} 个（正确率 ${rate}%），错题 ${wrongCount} 个。`;

    if (wrongCount > 0) {
      el.retryWrongBtn.classList.remove("hidden");
      el.retryWrongBtn.textContent = `专攻本轮错题 (${wrongCount})`;
    } else {
      el.retryWrongBtn.classList.add("hidden");
    }
    updateStatsBar();
  }

  function updateStatsBar() {
    const total = state.queue.length;
    const done = Math.min(state.currentIndex, total);
    const pct = total > 0 ? Math.round((done / total) * 100) : 0;

    el.progressFill.style.width = `${pct}%`;
    el.progressText.textContent = total > 0 ? `${Math.min(done + 1, total)} / ${total}` : "0 / 0";
    if (done >= total && total > 0) {
      el.progressText.textContent = `${total} / ${total}`;
    }

    if (state.roundStats.answered > 0) {
      const rate = Math.round(
        (state.roundStats.firstTryCorrect / state.roundStats.answered) * 100
      );
      el.accuracyText.textContent = `${rate}%`;
    } else {
      el.accuracyText.textContent = "--";
    }

    el.masteredCount.textContent = String(countMasteredWords());
    el.wrongCount.textContent = String(countWrongWords());
  }

  // 浏览器原生英语语音朗读
  function speakText(text, pulseMainBtn = true) {
    if (!("speechSynthesis" in window) || !text) return;
    if (pulseMainBtn && el.speakBtn) {
      triggerAnimationClass(el.speakBtn, "speaking");
    }
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = "en-US";
      utter.rate = 0.95;
      window.speechSynthesis.speak(utter);
    } catch {
      // 忽略语音合成异常
    }
  }

  // 词库弹窗分页渲染（2000+ 词零卡顿）
  const WORDLIST_PAGE_SIZE = 80;
  let wordlistFiltered = [];
  let wordlistRenderedCount = 0;
  let searchDebounceTimer = null;

  function createWordlistRow(item) {
    const rec = state.progress[item.key];
    const row = document.createElement("div");
    row.className = "wordlist-item";

    let statLabel = "未背";
    if (rec?.mastered) statLabel = "✓ 已掌握";
    else if (rec?.lastWrong) statLabel = `错 ${rec.wrong} 次`;
    else if (rec?.seen > 0) statLabel = `对 ${rec.correct} / 错 ${rec.wrong}`;

    row.innerHTML = `
      <div class="wl-left">
        <div class="wl-word-line">
          <span class="wl-word">${escapeHtml(item.word)}</span>
          ${item.phonetic ? `<span class="wl-phonetic">${escapeHtml(item.phonetic)}</span>` : ""}
          <span class="wl-pos">${escapeHtml(item.pos)}</span>
          <span class="wl-group">${escapeHtml(item.groupName)}</span>
        </div>
        <div class="wl-meaning">${escapeHtml(item.meaning)}</div>
      </div>
      <div class="wl-right">
        <span class="wl-stat">${statLabel}</span>
        <button type="button" class="mini-speak-btn">🔊</button>
      </div>
    `;

    row.querySelector(".mini-speak-btn").addEventListener("click", () => {
      speakText(getSpeakText(item), false);
    });
    return row;
  }

  function appendWordlistBatch() {
    const existingWrap = el.wordlistBody.querySelector(".wl-load-more-wrap");
    if (existingWrap) existingWrap.remove();

    const nextSlice = wordlistFiltered.slice(
      wordlistRenderedCount,
      wordlistRenderedCount + WORDLIST_PAGE_SIZE
    );
    const fragment = document.createDocumentFragment();
    nextSlice.forEach((item) => fragment.appendChild(createWordlistRow(item)));
    wordlistRenderedCount += nextSlice.length;

    if (wordlistRenderedCount < wordlistFiltered.length) {
      const remaining = wordlistFiltered.length - wordlistRenderedCount;
      const wrap = document.createElement("div");
      wrap.className = "wl-load-more-wrap";
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "secondary-btn";
      btn.textContent = `加载更多（还有 ${remaining} 词）`;
      btn.addEventListener("click", appendWordlistBatch);
      wrap.appendChild(btn);
      fragment.appendChild(wrap);
    }

    el.wordlistBody.appendChild(fragment);
  }

  function renderWordlistModal() {
    const query = el.searchInput.value.trim().toLowerCase();
    const groupFilter = el.modalGroupFilter.value;

    wordlistFiltered = state.allWords.filter((item) => {
      if (groupFilter !== "all" && item.groupId !== groupFilter) return false;
      if (!query) return true;
      return (item._meta?.searchText || "").includes(query);
    });
    wordlistRenderedCount = 0;

    if (wordlistFiltered.length === 0) {
      el.wordlistBody.innerHTML = `<p style="text-align:center;color:var(--text-muted);padding:32px 0;">没有找到匹配的词条</p>`;
      return;
    }

    el.wordlistBody.innerHTML = `<div class="wl-count-bar">共匹配 ${wordlistFiltered.length} 个词条</div>`;
    el.wordlistBody.scrollTop = 0;
    appendWordlistBatch();
  }

  // 解析临时手动导入文本
  function handleManualImport() {
    const raw = el.importTextarea.value.trim();
    if (!raw) {
      alert("请先粘贴要导入的单词内容。");
      return;
    }

    const groupName = el.importGroupName.value.trim() || `自定义分组 ${state.groups.length + 1}`;
    const lines = raw.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const parsedWords = [];

    lines.forEach((line, idx) => {
      const parts = line.split(/\s*[|｜\t]\s*/).filter(Boolean);
      if (parts.length >= 3) {
        parsedWords.push({
          id: `custom-${Date.now()}-${idx + 1}`,
          word: parts[0],
          pos: parts[1],
          meaning: parts.slice(2).join("；")
        });
      } else if (parts.length === 2) {
        parsedWords.push({
          id: `custom-${Date.now()}-${idx + 1}`,
          word: parts[0],
          pos: "",
          meaning: parts[1]
        });
      }
    });

    if (parsedWords.length === 0) {
      alert("未能识别有效词条，请使用“英文 | 词性 | 中文释义”格式，每行一条。");
      return;
    }

    const customGroups = loadJSON(STORAGE_KEYS.CUSTOM_GROUPS, []);
    const newGroup = {
      id: `custom-${Date.now()}`,
      name: groupName,
      source: "浏览器本地导入",
      words: parsedWords
    };
    customGroups.push(newGroup);
    saveJSON(STORAGE_KEYS.CUSTOM_GROUPS, customGroups);
    scheduleCloudSync();

    buildWordBank();
    state.settings.groupId = newGroup.id;
    saveSettings();
    populateSelects();
    renderWordlistModal();

    el.importTextarea.value = "";
    el.importGroupName.value = "";
    el.importPanel.classList.add("hidden");
    el.wordlistModal.classList.add("hidden");

    startRound();
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function bindEvents() {
    el.groupSelect.addEventListener("change", (e) => {
      state.settings.groupId = e.target.value;
      saveSettings();
      startRound();
    });

    el.modeSelect.addEventListener("change", (e) => {
      state.settings.mode = e.target.value;
      saveSettings();
      startRound();
    });

    el.toggleAutoSpeak.addEventListener("click", () => {
      state.settings.autoSpeak = !state.settings.autoSpeak;
      el.toggleAutoSpeak.classList.toggle("active", state.settings.autoSpeak);
      saveSettings();
    });

    el.togglePosHint.addEventListener("click", () => {
      state.settings.showPos = !state.settings.showPos;
      el.togglePosHint.classList.toggle("active", state.settings.showPos);
      saveSettings();
      if (state.currentQuestion) {
        el.wordPos.textContent = state.settings.showPos ? state.currentQuestion.target.pos : "";
      }
    });

    el.toggleThemeBtn.addEventListener("click", () => {
      state.settings.theme = state.settings.theme === "dark" ? "light" : "dark";
      applyTheme();
      saveSettings();
    });

    el.currentWord.addEventListener("click", () => {
      if (!state.currentQuestion) return;
      state.currentQuestion.showSyllable = !state.currentQuestion.showSyllable;
      renderWordHeading(true);
    });

    el.speakBtn.addEventListener("click", () => {
      if (state.currentQuestion) speakText(getSpeakText(state.currentQuestion.target));
    });

    el.starBtn.addEventListener("click", () => {
      if (!state.currentQuestion) return;
      const rec = getProgressRecord(state.currentQuestion.target.key);
      rec.starred = !rec.starred;
      rec.updatedAt = Date.now();
      saveProgress();
      el.starBtn.classList.toggle("active", rec.starred);
      el.starBtn.textContent = rec.starred ? "★ 已收藏" : "☆ 收藏";
      populateSelects();
    });

    el.markMasteredBtn.addEventListener("click", () => {
      if (!state.currentQuestion) return;
      const rec = getProgressRecord(state.currentQuestion.target.key);
      rec.mastered = !rec.mastered;
      if (rec.mastered) rec.lastWrong = false;
      rec.updatedAt = Date.now();
      saveProgress();
      el.markMasteredBtn.classList.toggle("active", rec.mastered);
      el.markMasteredBtn.textContent = rec.mastered ? "✓ 已掌握" : "✓ 标为已掌握";
      populateSelects();
      updateStatsBar();
    });

    el.revealAllBtn.addEventListener("click", revealAllOptions);
    el.nextBtn.addEventListener("click", goNextQuestion);

    el.restartRoundBtn.addEventListener("click", () => startRound());
    el.retryWrongBtn.addEventListener("click", () => {
      const wrongPool = state.roundStats.wrongKeys
        .map((k) => state.wordByKey.get(k))
        .filter(Boolean);
      startRound(wrongPool);
    });
    el.backToAllBtn.addEventListener("click", () => {
      state.settings.groupId = "all";
      el.groupSelect.value = "all";
      saveSettings();
      startRound();
    });

    // 词库弹窗控制
    el.openWordlistBtn.addEventListener("click", () => {
      renderWordlistModal();
      el.wordlistModal.classList.remove("hidden");
    });

    el.closeWordlistBtn.addEventListener("click", () => {
      el.wordlistModal.classList.add("hidden");
    });

    el.wordlistModal.addEventListener("click", (e) => {
      if (e.target === el.wordlistModal) {
        el.wordlistModal.classList.add("hidden");
      }
    });

    el.searchInput.addEventListener("input", () => {
      clearTimeout(searchDebounceTimer);
      searchDebounceTimer = setTimeout(renderWordlistModal, 150);
    });
    el.modalGroupFilter.addEventListener("change", renderWordlistModal);

    el.openImportBtn.addEventListener("click", () => {
      el.importPanel.classList.toggle("hidden");
    });

    el.cancelImportBtn.addEventListener("click", () => {
      el.importPanel.classList.add("hidden");
    });

    el.confirmImportBtn.addEventListener("click", handleManualImport);

    el.resetProgressBtn.addEventListener("click", () => {
      if (!confirm("确定要清空本机所有的背诵统计、错题和收藏记录吗？（已导入的单词不会丢失）")) {
        return;
      }
      state.progress = {};
      saveProgress(false);
      if (state.sync.key) {
        syncWithCloud("overwrite", false);
      }
      populateSelects();
      renderWordlistModal();
      startRound();
    });

    // 云同步弹窗控制
    el.openSyncBtn.addEventListener("click", () => {
      el.syncKeyInput.value = state.sync.key || "";
      updateSyncUI();
      el.syncModal.classList.remove("hidden");
    });

    el.closeSyncBtn.addEventListener("click", () => {
      el.syncModal.classList.add("hidden");
    });

    el.syncModal.addEventListener("click", (e) => {
      if (e.target === el.syncModal) {
        el.syncModal.classList.add("hidden");
      }
    });

    el.toggleSyncKeyVis.addEventListener("click", () => {
      el.syncKeyInput.type = el.syncKeyInput.type === "password" ? "text" : "password";
    });

    el.saveAndSyncBtn.addEventListener("click", async () => {
      const inputKey = el.syncKeyInput.value.trim();
      if (!inputKey) {
        state.sync.status = "error";
        state.sync.lastError = "请先输入同步口令";
        updateSyncUI();
        return;
      }
      state.sync.key = inputKey;
      saveSyncConfig();
      await syncWithCloud("merge", false);
    });

    el.disconnectSyncBtn.addEventListener("click", () => {
      state.sync.key = "";
      state.sync.status = "idle";
      state.sync.lastError = "";
      el.syncKeyInput.value = "";
      saveSyncConfig();
      updateSyncUI();
    });

    el.exportBackupBtn.addEventListener("click", exportLocalBackup);
    el.importBackupBtn.addEventListener("click", () => el.importBackupFile.click());
    el.importBackupFile.addEventListener("change", (e) => {
      const file = e.target.files && e.target.files[0];
      if (file) importLocalBackupFile(file);
      e.target.value = "";
    });

    // 切走页面时若有未上传改动，立即兜底上传；切回页面时若距上次同步超过 60 秒，静默拉取最新进度
    document.addEventListener("visibilitychange", () => {
      if (!state.sync.key) return;
      if (document.visibilityState === "hidden" && cloudSyncDirty && Date.now() >= cloudSyncCooldownUntil) {
        clearTimeout(cloudSyncTimer);
        syncWithCloud("merge", true, true);
      } else if (
        document.visibilityState === "visible" &&
        Date.now() - state.sync.lastSyncedAt > 60000
      ) {
        syncWithCloud("merge", true);
      }
    });

    // 键盘快捷键
    document.addEventListener("keydown", (e) => {
      if (!el.syncModal.classList.contains("hidden")) {
        if (e.key === "Escape") el.syncModal.classList.add("hidden");
        return;
      }
      if (!el.wordlistModal.classList.contains("hidden")) {
        if (e.key === "Escape") el.wordlistModal.classList.add("hidden");
        return;
      }
      if (e.target && ["INPUT", "TEXTAREA", "SELECT"].includes(e.target.tagName)) return;

      if (["1", "2", "3", "4"].includes(e.key)) {
        handleOptionClick(Number(e.key) - 1);
      } else if (e.key === "Enter") {
        if (state.currentQuestion?.solved) {
          goNextQuestion();
        }
      } else if (e.key.toLowerCase() === "r") {
        if (state.currentQuestion) speakText(getSpeakText(state.currentQuestion.target));
      }
    });
  }

  function init() {
    cacheDom();
    state.progress = loadJSON(STORAGE_KEYS.PROGRESS, {});
    const savedSettings = loadJSON(STORAGE_KEYS.SETTINGS, {});
    state.settings = { ...state.settings, ...savedSettings };

    const savedSync = loadJSON(STORAGE_KEYS.SYNC, {});
    if (savedSync && savedSync.key) {
      state.sync.key = String(savedSync.key);
      state.sync.lastSyncedAt = Number(savedSync.lastSyncedAt || 0);
    }

    applyTheme();
    el.toggleAutoSpeak.classList.toggle("active", state.settings.autoSpeak);
    el.togglePosHint.classList.toggle("active", state.settings.showPos);
    updateSyncUI();

    buildWordBank();
    populateSelects();
    bindEvents();
    startRound();

    if (state.sync.key) {
      syncWithCloud("merge", true);
    }
  }

  document.addEventListener("DOMContentLoaded", init);
})();
