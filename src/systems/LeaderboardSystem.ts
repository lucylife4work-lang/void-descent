const LB_KEY = 'void-descent-leaderboard';

export interface ScoreEntry {
  floor: number;
  gold: number;
  kills: number;
  time: number; // seconds
  date: string; // ISO date
  victory: boolean;
}

export function getScores(): ScoreEntry[] {
  const raw = localStorage.getItem(LB_KEY);
  if (!raw) return [];
  try {
    return JSON.parse(raw) as ScoreEntry[];
  } catch {
    return [];
  }
}

export function addScore(entry: ScoreEntry): void {
  const scores = getScores();
  scores.push(entry);
  // Sort: victory first, then by floor desc, then gold desc
  scores.sort((a, b) => {
    if (a.victory !== b.victory) return a.victory ? -1 : 1;
    if (a.floor !== b.floor) return b.floor - a.floor;
    return b.gold - a.gold;
  });
  // Keep top 10
  localStorage.setItem(LB_KEY, JSON.stringify(scores.slice(0, 10)));
}
