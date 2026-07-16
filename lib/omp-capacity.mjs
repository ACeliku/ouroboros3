export function parseOmpCapacity(text) {
  const normalized = String(text || '').replace(/\r/g, '');
  const block = normalized.match(/Openai Codex[\s\S]*?(?=\n\S[^\n]*—|$)/i)?.[0] || normalized;
  const detailWindows = new Map();
  const detailPattern = /^\s*(?:[●•]\s*)?(5 hours|7 days)\s+[^\n]*?([0-9]+(?:\.[0-9]+)?)% used\s*·\s*resets in ([^\n]+)/gim;
  for (const match of block.matchAll(detailPattern)) {
    const window = match[1].toLowerCase() === '5 hours' ? '5h' : '7d';
    detailWindows.set(window, {
      window,
      used_percent: Number(match[2]),
      resets_in: match[3].trim(),
    });
  }

  const capacityLine = block.match(/^\s*capacity:\s*([^\n]+)$/im)?.[1] || '';
  const capacityWindows = new Map();
  const capacityPattern = /(5h|7d)\s*→\s*[^()]*\(([0-9]+(?:\.[0-9]+)?)× quota left\)/gi;
  for (const match of capacityLine.matchAll(capacityPattern)) {
    capacityWindows.set(match[1].toLowerCase(), Number(match[2]));
  }

  const detailKeys = [...detailWindows.keys()].sort();
  const capacityKeys = [...capacityWindows.keys()].sort();
  if (detailKeys.length === 0 || detailKeys.join(',') !== capacityKeys.join(',')) {
    return {
      status: 'unknown',
      available: false,
      reason: 'OMP usage output did not expose a complete OpenAI Codex capacity window',
    };
  }

  const activeWindows = detailKeys.map(window => ({
    ...detailWindows.get(window),
    quota_left_fraction: capacityWindows.get(window),
  }));
  const limitingWindow = activeWindows.reduce((lowest, current) => (
    current.quota_left_fraction < lowest.quota_left_fraction ? current : lowest
  ));
  return {
    status: 'observed',
    available: activeWindows.every(window => window.used_percent < 100 && window.quota_left_fraction > 0),
    active_windows: activeWindows,
    limiting_window: limitingWindow.window,
    used_percent: limitingWindow.used_percent,
    quota_left_fraction: limitingWindow.quota_left_fraction,
    resets_in: limitingWindow.resets_in,
  };
}

export function parseOmpAccountCapacityJson(value, {
  provider = 'openai-codex',
  accountOrdinal,
  requiredLimitId = 'openai-codex:primary',
  nowMs = Date.now(),
  maxAgeSeconds = 300,
} = {}) {
  let document;
  try {
    document = typeof value === 'string' || Buffer.isBuffer(value)
      ? JSON.parse(String(value))
      : structuredClone(value);
  } catch (error) {
    return { status: 'unknown', available: false, reason: `OMP usage JSON is invalid: ${error.message}` };
  }
  if (!Number.isInteger(accountOrdinal) || accountOrdinal < 1
    || !Number.isFinite(nowMs) || !Number.isFinite(maxAgeSeconds) || maxAgeSeconds < 0) {
    return { status: 'unknown', available: false, reason: 'exact-account capacity arguments are invalid' };
  }
  const reports = Array.isArray(document?.reports)
    ? document.reports.filter(report => report?.provider === provider)
    : [];
  const report = reports[accountOrdinal - 1];
  const limit = Array.isArray(report?.limits)
    ? report.limits.find(item => item?.id === requiredLimitId)
    : null;
  const fetchedAt = Number(report?.fetchedAt);
  const ageSeconds = Number.isFinite(fetchedAt) ? Math.max(0, (nowMs - fetchedAt) / 1000) : null;
  const remainingFraction = Number(limit?.amount?.remainingFraction);
  const usedFraction = Number(limit?.amount?.usedFraction);
  const resetCredits = Number(report?.resetCredits?.availableCount);
  const errors = [];
  if (!report) errors.push('requested provider account ordinal is unavailable');
  if (!limit) errors.push('required provider limit is unavailable');
  if (!Number.isFinite(fetchedAt) || fetchedAt > nowMs || ageSeconds > maxAgeSeconds) {
    errors.push('provider usage report is stale or future-dated');
  }
  if (report?.metadata?.allowed !== true || report?.metadata?.limitReached !== false) {
    errors.push('provider account is not currently allowed');
  }
  if (limit?.status !== 'ok' || !Number.isFinite(remainingFraction) || remainingFraction <= 0
    || !Number.isFinite(usedFraction)) {
    errors.push('required provider limit has no positive observed capacity');
  }
  return {
    status: errors.length ? 'unavailable' : 'observed',
    available: errors.length === 0,
    reason: errors.length ? [...new Set(errors)].join('; ') : null,
    provider,
    account_ordinal: accountOrdinal,
    report_fetched_at_ms: Number.isFinite(fetchedAt) ? fetchedAt : null,
    report_age_seconds: ageSeconds,
    required_limit_id: requiredLimitId,
    limit_status: limit?.status || null,
    used_fraction: Number.isFinite(usedFraction) ? usedFraction : null,
    remaining_fraction: Number.isFinite(remainingFraction) ? remainingFraction : null,
    reset_credits_available: Number.isFinite(resetCredits) ? resetCredits : null,
    account_allowed: report?.metadata?.allowed === true,
    limit_reached: report?.metadata?.limitReached === true,
    account_identity_retained: false,
  };
}
