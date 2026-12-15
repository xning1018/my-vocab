// Netlify Serverless Function：免 VPN 云同步中转（读写私有 GitHub Gist）
// 环境变量要求（在 Netlify Project configuration -> Environment variables 中配置）：
// - GIST_ID: 私有 Gist 的 ID
// - GITHUB_TOKEN: 拥有 gist 权限的 GitHub Personal Access Token
// - SYNC_KEY: 自定义同步口令（用于保护你的云端进度不被他人访问）

const GIST_FILENAME = "vocab-progress.json";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "Content-Type, x-sync-key",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Content-Type": "application/json; charset=utf-8"
};

function jsonResponse(statusCode, body) {
  return {
    statusCode,
    headers: CORS_HEADERS,
    body: JSON.stringify(body)
  };
}

// 双向智能合并两份学习记录，按 updatedAt 保留最新状态且不丢失累计计数
function mergeProgress(remoteProg = {}, localProg = {}) {
  const merged = {};
  const keys = new Set([...Object.keys(remoteProg || {}), ...Object.keys(localProg || {})]);

  for (const key of keys) {
    const r = remoteProg[key];
    const l = localProg[key];
    if (r && !l) {
      merged[key] = r;
    } else if (!r && l) {
      merged[key] = l;
    } else {
      const rTime = Number(r.updatedAt || 0);
      const lTime = Number(l.updatedAt || 0);
      const newer = lTime >= rTime ? l : r;
      merged[key] = {
        seen: Math.max(Number(r.seen || 0), Number(l.seen || 0)),
        correct: Math.max(Number(r.correct || 0), Number(l.correct || 0)),
        wrong: newer.wrong ?? Math.max(Number(r.wrong || 0), Number(l.wrong || 0)),
        mastered: Boolean(newer.mastered),
        starred: Boolean(newer.starred),
        lastWrong: Boolean(newer.lastWrong),
        updatedAt: Math.max(rTime, lTime)
      };
    }
  }
  return merged;
}

function mergeCustomGroups(remoteGroups = [], localGroups = []) {
  const byId = new Map();
  for (const g of remoteGroups || []) {
    if (g && g.id) byId.set(g.id, g);
  }
  for (const g of localGroups || []) {
    if (g && g.id) byId.set(g.id, g);
  }
  return Array.from(byId.values());
}

async function readGist(gistId, token) {
  const res = await fetch(`https://api.github.com/gists/${gistId}`, {
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/vnd.github+json",
      "User-Agent": "my-vocab-sync"
    }
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`读取云存档失败 (${res.status}): ${errText.slice(0, 120)}`);
  }
  const data = await res.json();
  const file = data.files && data.files[GIST_FILENAME];
  if (!file || !file.content) {
    return { progress: {}, customGroups: [], updatedAt: 0 };
  }
  try {
    const parsed = JSON.parse(file.content);
    return {
      progress: parsed.progress && typeof parsed.progress === "object" ? parsed.progress : {},
      customGroups: Array.isArray(parsed.customGroups) ? parsed.customGroups : [],
      updatedAt: Number(parsed.updatedAt || 0)
    };
  } catch {
    return { progress: {}, customGroups: [], updatedAt: 0 };
  }
}

async function writeGist(gistId, token, payload) {
  const res = await fetch(`https://api.github.com/gists/${gistId}`, {
    method: "PATCH",
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/vnd.github+json",
      "Content-Type": "application/json",
      "User-Agent": "my-vocab-sync"
    },
    body: JSON.stringify({
      files: {
        [GIST_FILENAME]: {
          content: JSON.stringify(payload)
        }
      }
    })
  });
  if (!res.ok) {
    const errText = await res.text();
    if (res.status === 403 || res.status === 429) {
      const retryAfter = Number(res.headers.get("retry-after") || 0);
      const resetEpoch = Number(res.headers.get("x-ratelimit-reset") || 0);
      let waitSec = retryAfter;
      if (!waitSec && resetEpoch) {
        waitSec = Math.max(60, resetEpoch - Math.floor(Date.now() / 1000));
      }
      const err = new Error(
        `GitHub 同步频率暂时达到上限，本地记录已安全保存，系统将在稍后自动补同步`
      );
      err.statusCode = 429;
      err.retryAfterSec = Math.min(Math.max(waitSec || 120, 60), 600);
      throw err;
    }
    throw new Error(`写入云存档失败 (${res.status}): ${errText.slice(0, 120)}`);
  }
}

exports.handler = async (event) => {
  if (event.httpMethod === "OPTIONS") {
    return { statusCode: 204, headers: CORS_HEADERS, body: "" };
  }

  const gistId = process.env.GIST_ID;
  const githubToken = process.env.GITHUB_TOKEN;
  const syncKey = process.env.SYNC_KEY;

  if (!gistId || !githubToken || !syncKey) {
    return jsonResponse(503, {
      ok: false,
      error: "云同步尚未完成服务端环境变量配置（需在 Netlify 配置 GIST_ID / GITHUB_TOKEN / SYNC_KEY）"
    });
  }

  const clientKey =
    event.headers["x-sync-key"] ||
    event.headers["X-Sync-Key"] ||
    "";

  if (!clientKey || clientKey !== syncKey) {
    return jsonResponse(401, {
      ok: false,
      error: "同步口令不正确，请检查后再试"
    });
  }

  try {
    if (event.httpMethod === "GET") {
      const remote = await readGist(gistId, githubToken);
      return jsonResponse(200, { ok: true, data: remote });
    }

    if (event.httpMethod === "POST") {
      const body = JSON.parse(event.body || "{}");
      const mode = body.mode || "merge";

      if (mode === "overwrite") {
        // 用于用户主动清空进度时的覆盖写入
        const nextData = {
          progress: body.progress && typeof body.progress === "object" ? body.progress : {},
          customGroups: Array.isArray(body.customGroups) ? body.customGroups : [],
          updatedAt: Date.now()
        };
        await writeGist(gistId, githubToken, nextData);
        return jsonResponse(200, { ok: true, data: nextData });
      }

      const remote = await readGist(gistId, githubToken);
      const merged = {
        progress: mergeProgress(remote.progress, body.progress || {}),
        customGroups: mergeCustomGroups(remote.customGroups, body.customGroups || []),
        updatedAt: Date.now()
      };
      await writeGist(gistId, githubToken, merged);
      return jsonResponse(200, { ok: true, data: merged });
    }

    return jsonResponse(405, { ok: false, error: "Method Not Allowed" });
  } catch (err) {
    const code = err.statusCode || 500;
    return jsonResponse(code, {
      ok: false,
      error: err.message || "云同步服务异常",
      retryAfterSec: err.retryAfterSec || 0
    });
  }
};
