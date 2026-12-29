// Campaign progress between matches: which of the 4 rival skips are unlocked,
// victory points in the purse, and which of the 6 brush upgrades are owned.
// Kept in localStorage; storage being unavailable just means this visit only.

import { SAVE_KEY, UPGRADES } from './config.js';

export function freshCampaign() {
  return { unlocked: 1, points: 0, upgrades: {}, wins: [0, 0, 0, 0], muted: false };
}

export function loadCampaign() {
  if (typeof window === 'undefined') return freshCampaign();
  try {
    const raw = window.localStorage.getItem(SAVE_KEY);
    if (!raw) return freshCampaign();
    const data = JSON.parse(raw);
    const base = freshCampaign();
    return {
      unlocked: Math.min(4, Math.max(1, data.unlocked | 0 || 1)),
      points: Math.max(0, data.points | 0),
      upgrades: data.upgrades && typeof data.upgrades === 'object' ? data.upgrades : {},
      wins: Array.isArray(data.wins) ? base.wins.map((_, i) => data.wins[i] | 0) : base.wins,
      muted: !!data.muted,
    };
  } catch {
    return freshCampaign();
  }
}

export function saveCampaign(campaign) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SAVE_KEY, JSON.stringify(campaign));
  } catch {
    // Private window or storage off: progress lasts this visit only.
  }
}

export function hasUpgrade(campaign, id) {
  return !!campaign.upgrades[id];
}

/** Buy an upgrade if affordable and unowned. Returns true on purchase. */
export function buyUpgrade(campaign, id) {
  const upgrade = UPGRADES.find((u) => u.id === id);
  if (!upgrade || campaign.upgrades[id] || campaign.points < upgrade.price) return false;
  campaign.points -= upgrade.price;
  campaign.upgrades[id] = true;
  saveCampaign(campaign);
  return true;
}
