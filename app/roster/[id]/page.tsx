"use client";
import { useEffect, useMemo, useState } from "react";
import { createClient } from "@supabase/supabase-js";
import { useRouter, useParams, useSearchParams } from "next/navigation";
import Nav from "../../components/Nav";
import { getSettings, calcPlayerPoints } from "../../lib/scoring";
import { isPlayoffsLive } from "../../lib/leagueStatus";

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
);

const AVATAR_COLORS = [
  { name: "green", hex: "#15803d" },
  { name: "blue", hex: "#1d4ed8" },
  { name: "purple", hex: "#7e22ce" },
  { name: "red", hex: "#b91c1c" },
  { name: "orange", hex: "#ea580c" },
  { name: "yellow", hex: "#ca8a04" },
  { name: "pink", hex: "#db2777" },
  { name: "teal", hex: "#0d9488" },
  { name: "indigo", hex: "#4338ca" },
  { name: "rose", hex: "#be123c" },
  { name: "cyan", hex: "#0891b2" },
  { name: "lime", hex: "#65a30d" },
];

function TeamAvatar({ member, size = "md" }: { member: any; size?: "sm" | "md" | "lg" }) {
  const sizeClass = size === "sm" ? "w-8 h-8 text-xs" : size === "lg" ? "w-14 h-14 text-xl" : "w-10 h-10 text-sm";
  const initials = member.team_name.split(" ").map((w: string) => w[0]).join("").substring(0, 2).toUpperCase();
  if (member.avatar_url) {
    return <img src={member.avatar_url} alt={member.team_name} className={`${sizeClass} rounded-full object-cover flex-shrink-0`} />;
  }
  const color = AVATAR_COLORS.find(c => c.name === member.avatar_color) || AVATAR_COLORS[0];
  return (
    <div className={`${sizeClass} rounded-full flex items-center justify-center font-black flex-shrink-0`} style={{ backgroundColor: color.hex }}>
      {initials}
    </div>
  );
}

function PlayerAvatar({ name, position, sleeperId, teamAbbr }: {
  name: string; position: string; sleeperId?: string | null; teamAbbr?: string | null;
}) {
  const [imgError, setImgError] = useState(false);
  const colors: { [key: string]: string } = {
    QB: "bg-red-800 text-red-200", RB: "bg-blue-800 text-blue-200",
    WR: "bg-yellow-800 text-yellow-200", TE: "bg-purple-800 text-purple-200",
    K: "bg-gray-700 text-gray-300", DST: "bg-orange-800 text-orange-200",
  };

  let imgUrl: string | null = null;
  if (position === "DST" && teamAbbr) {
    imgUrl = `https://a.espncdn.com/i/teamlogos/nfl/500/${teamAbbr.toLowerCase()}.png`;
  } else if (sleeperId && !imgError) {
    imgUrl = `https://sleepercdn.com/content/nfl/players/thumb/${sleeperId}.jpg`;
  }

  if (imgUrl && !imgError) {
    return (
      <img
        src={imgUrl}
        alt={name}
        onError={() => setImgError(true)}
        className="w-9 h-9 rounded-full object-cover flex-shrink-0 bg-gray-800"
      />
    );
  }

  const initials = name.split(" ").map(n => n[0]).join("").substring(0, 2).toUpperCase();
  return (
    <div className={`w-9 h-9 rounded-full flex items-center justify-center text-xs font-black flex-shrink-0 ${colors[position] || "bg-gray-700 text-gray-300"}`}>
      {initials}
    </div>
  );
}

function getPositionBadge(position: string) {
  switch (position) {
    case "QB": return "bg-red-900 text-red-300";
    case "RB": return "bg-blue-900 text-blue-300";
    case "WR": return "bg-yellow-900 text-yellow-300";
    case "TE": return "bg-purple-900 text-purple-300";
    case "K": return "bg-gray-700 text-gray-300";
    case "DST": return "bg-orange-900 text-orange-300";
    default: return "bg-gray-700 text-gray-300";
  }
}

function fmt(val: any, decimals = 0): string {
  if (val == null || val === "") return "—";
  const n = parseFloat(val);
  if (isNaN(n)) return "—";
  return decimals > 0 ? n.toFixed(decimals) : String(Math.round(n));
}

// Raw, position-appropriate scorable stats for the tap-to-expand breakdown.
// Deliberately a smaller set than the desktop table's columns (e.g. no
// CMP/ATT for QB, no CAR for RB) - just the stats that actually matter,
// no point values, no total (that's already on the collapsed line).
function getStatBreakdown(position: string, stats: any): { label: string; value: string }[] {
  if (!stats) return [];
  switch (position) {
    case "QB":
      return [
        { label: "Pass Yds", value: fmt(stats.pass_yards) },
        { label: "Pass TD", value: fmt(stats.pass_tds) },
        { label: "INT", value: fmt(stats.interceptions) },
        { label: "Rush Yds", value: fmt(stats.rush_yards) },
      ];
    case "RB":
      return [
        { label: "Rush Yds", value: fmt(stats.rush_yards) },
        { label: "Rush TD", value: fmt(stats.rush_tds) },
        { label: "Rec", value: fmt(stats.receptions) },
        { label: "Rec Yds", value: fmt(stats.rec_yards) },
        { label: "Rec TD", value: fmt(stats.rec_tds) },
      ];
    case "WR":
    case "TE":
      return [
        { label: "Rec", value: fmt(stats.receptions) },
        { label: "Rec Yds", value: fmt(stats.rec_yards) },
        { label: "Rec TD", value: fmt(stats.rec_tds) },
      ];
    case "K":
      return [
        { label: "FG", value: fmt(stats.fg_made) },
        { label: "XP", value: fmt(stats.xp_made) },
      ];
    case "DST":
      return [
        { label: "Sacks", value: fmt(stats.dst_sacks) },
        { label: "INT", value: fmt(stats.dst_ints) },
        { label: "FR", value: fmt(stats.dst_fumbles_rec) },
        { label: "TD", value: fmt(stats.dst_tds) },
        { label: "PA", value: fmt(stats.dst_points_allowed) },
      ];
    default:
      return [];
  }
}

function Chevron({ expanded }: { expanded: boolean }) {
  return (
    <svg
      viewBox="0 0 20 20"
      fill="none"
      className={`w-4 h-4 flex-shrink-0 text-gray-500 transition-transform duration-150 ${expanded ? "rotate-180" : ""}`}
    >
      <path d="M5 7.5L10 12.5L15 7.5" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function StatBreakdown({ position, stats }: { position: string; stats: any }) {
  const items = getStatBreakdown(position, stats);
  if (items.length === 0) return null;
  return (
    <div className="flex flex-wrap gap-x-6 gap-y-2 px-4 py-3 bg-gray-950/60 border-t border-gray-800">
      {items.map(item => (
        <div key={item.label} className="flex flex-col items-start">
          <span className="text-[10px] font-black text-gray-500 uppercase tracking-widest">{item.label}</span>
          <span className="text-sm font-mono tabular-nums text-gray-200">{item.value}</span>
        </div>
      ))}
    </div>
  );
}

const MAX_STAT_COLS = 8;
const STAT_COL_WIDTH = "4rem";
const GRID_COLS = `3rem 2.5rem 13rem 6rem ${Array(MAX_STAT_COLS).fill(STAT_COL_WIDTH).join(" ")}`;

const POSITION_GROUPS = [
  {
    label: "QUARTERBACKS", positions: ["QB"],
    cols: [
      { header: "CMP", fn: (s: any) => fmt(s?.pass_completions) },
      { header: "ATT", fn: (s: any) => fmt(s?.pass_attempts) },
      { header: "PYDS", fn: (s: any) => fmt(s?.pass_yards) },
      { header: "PTD", fn: (s: any) => fmt(s?.pass_tds) },
      { header: "INT", fn: (s: any) => fmt(s?.interceptions) },
      { header: "RYDS", fn: (s: any) => fmt(s?.rush_yards) },
      { header: "RTD", fn: (s: any) => fmt(s?.rush_tds) },
      { header: "FPTS", fn: (s: any, position: string, settings: any, isSeasonTab: boolean, isByeThisRound: boolean) =>
        fmt(isSeasonTab ? s?.fantasy_points : (s ? calcPlayerPoints(s, position, settings, isByeThisRound) : null), 1), highlight: true },
    ],
  },
  {
    label: "RUNNING BACKS", positions: ["RB"],
    cols: [
      { header: "CAR", fn: (s: any) => fmt(s?.rush_attempts) },
      { header: "RYDS", fn: (s: any) => fmt(s?.rush_yards) },
      { header: "RTD", fn: (s: any) => fmt(s?.rush_tds) },
      { header: "REC", fn: (s: any) => fmt(s?.receptions) },
      { header: "RECYDS", fn: (s: any) => fmt(s?.rec_yards) },
      { header: "RECTD", fn: (s: any) => fmt(s?.rec_tds) },
      { header: "", fn: () => "" },
      { header: "FPTS", fn: (s: any, position: string, settings: any, isSeasonTab: boolean, isByeThisRound: boolean) =>
        fmt(isSeasonTab ? s?.fantasy_points : (s ? calcPlayerPoints(s, position, settings, isByeThisRound) : null), 1), highlight: true },
    ],
  },
  {
    label: "WIDE RECEIVERS", positions: ["WR"],
    cols: [
      { header: "REC", fn: (s: any) => fmt(s?.receptions) },
      { header: "RECYDS", fn: (s: any) => fmt(s?.rec_yards) },
      { header: "RECTD", fn: (s: any) => fmt(s?.rec_tds) },
      { header: "RYDS", fn: (s: any) => fmt(s?.rush_yards) },
      { header: "RTD", fn: (s: any) => fmt(s?.rush_tds) },
      { header: "", fn: () => "" },
      { header: "", fn: () => "" },
      { header: "FPTS", fn: (s: any, position: string, settings: any, isSeasonTab: boolean, isByeThisRound: boolean) =>
        fmt(isSeasonTab ? s?.fantasy_points : (s ? calcPlayerPoints(s, position, settings, isByeThisRound) : null), 1), highlight: true },
    ],
  },
  {
    label: "TIGHT ENDS", positions: ["TE"],
    cols: [
      { header: "REC", fn: (s: any) => fmt(s?.receptions) },
      { header: "RECYDS", fn: (s: any) => fmt(s?.rec_yards) },
      { header: "RECTD", fn: (s: any) => fmt(s?.rec_tds) },
      { header: "", fn: () => "" },
      { header: "", fn: () => "" },
      { header: "", fn: () => "" },
      { header: "", fn: () => "" },
      { header: "FPTS", fn: (s: any, position: string, settings: any, isSeasonTab: boolean, isByeThisRound: boolean) =>
        fmt(isSeasonTab ? s?.fantasy_points : (s ? calcPlayerPoints(s, position, settings, isByeThisRound) : null), 1), highlight: true },
    ],
  },
  {
    label: "KICKERS", positions: ["K"],
    cols: [
      { header: "FGM", fn: (s: any) => fmt(s?.fg_made) },
      { header: "FGA", fn: (s: any) => fmt(s?.fg_attempts) },
      { header: "0-39", fn: (s: any) => fmt(s?.fg_0_39) },
      { header: "40-49", fn: (s: any) => fmt(s?.fg_40_49) },
      { header: "50+", fn: (s: any) => fmt(s?.fg_50_plus) },
      { header: "XPM", fn: (s: any) => fmt(s?.xp_made) },
      { header: "XPA", fn: (s: any) => fmt(s?.pat_attempts) },
      { header: "FPTS", fn: (s: any, position: string, settings: any, isSeasonTab: boolean, isByeThisRound: boolean) =>
        fmt(isSeasonTab ? s?.fantasy_points : (s ? calcPlayerPoints(s, position, settings, isByeThisRound) : null), 1), highlight: true },
    ],
  },
  {
    label: "DEFENSE / SPECIAL TEAMS", positions: ["DST"],
    cols: [
      { header: "SK", fn: (s: any) => fmt(s?.dst_sacks) },
      { header: "INT", fn: (s: any) => fmt(s?.dst_ints) },
      { header: "FR", fn: (s: any) => fmt(s?.dst_fumbles_rec) },
      { header: "SAF", fn: (s: any) => fmt(s?.dst_safety) },
      { header: "TK", fn: (s: any) => fmt(s?.dst_tackles) },
      { header: "PA", fn: (s: any) => fmt(s?.dst_points_allowed) },
      { header: "", fn: () => "" },
      { header: "FPTS", fn: (s: any, position: string, settings: any, isSeasonTab: boolean, isByeThisRound: boolean) =>
        fmt(isSeasonTab ? s?.fantasy_points : (s ? calcPlayerPoints(s, position, settings, isByeThisRound) : null), 1), highlight: true },
    ],
  },
];

const WEEK_LABELS: { [k: number]: string } = {
  1: "Wild Card", 2: "Divisional", 3: "Conf. Championship", 4: "Super Bowl",
};

export default function RosterPage() {
  const [league, setLeague] = useState<any>(null);
  const [members, setMembers] = useState<any[]>([]);
  const [players, setPlayers] = useState<any[]>([]);
  const [picks, setPicks] = useState<any[]>([]);
  const [allStats, setAllStats] = useState<any[]>([]);
  const [playoffGames, setPlayoffGames] = useState<any[]>([]);
  const [standings, setStandings] = useState<any[]>([]);
  const [user, setUser] = useState<any>(null);
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<"playoff" | "season">("season");
  const [selectedWeek, setSelectedWeek] = useState<number>(1);
  const [expandedIds, setExpandedIds] = useState<Set<number>>(new Set());
  const router = useRouter();
  const params = useParams();
  const searchParams = useSearchParams();
  const leagueId = params.id as string;

  useEffect(() => {
    async function load() {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) { router.push("/login"); return; }
      setUser(user);

      const teamParam = searchParams.get("team");

      const [
        { data: leagueData },
        { data: membersData },
        { data: playersData },
        { data: picksData },
        { data: statsData },
        { data: gamesData },
        { data: standingsData },
      ] = await Promise.all([
        supabase.from("leagues").select("*").eq("id", leagueId).single(),
        supabase.from("league_members").select("*").eq("league_id", leagueId).order("draft_position"),
        supabase.from("players").select("*, nfl_teams(name, abbreviation, seed, is_eliminated)").eq("season", 2026),
        supabase.from("draft_picks").select("*").eq("league_id", leagueId),
        supabase.from("player_stats").select("*").eq("season", 2026),
        supabase.from("playoff_games").select("*").eq("season", 2026),
        supabase.from("standings").select("*").eq("league_id", leagueId),
      ]);

      setLeague(leagueData);
      setMembers(membersData || []);
      setStandings(standingsData || []);
      setPlayers(playersData || []);
      setPicks(picksData || []);
      setAllStats(statsData || []);
      setPlayoffGames(gamesData || []);
      setSelectedUserId(teamParam || user.id);
      setLoading(false);
    }
    load();
  }, []);

  function toggleExpanded(playerId: number) {
    setExpandedIds(prev => {
      const next = new Set(prev);
      if (next.has(playerId)) next.delete(playerId); else next.add(playerId);
      return next;
    });
  }

  function getRosterForUser(userId: string) {
    return picks
      .filter(p => p.user_id === userId)
      .map(p => {
        const player = players.find(pl => pl.id === p.player_id);
        const pick = picks.find(pk => pk.user_id === userId && pk.player_id === p.player_id);
        return player ? { ...player, round: pick?.round, pick_number: pick?.pick_number } : null;
      })
      .filter(Boolean);
  }

  const scoringSettings = useMemo(() => getSettings(league || {}), [league]);

  function getStats(playerId: number, week: number | null) {
    if (week === null) {
      return allStats.find(s => s.player_id === playerId && s.week === 0) || null;
    }
    return allStats.find(s => s.player_id === playerId && s.week === week) || null;
  }

  // Reads the server-banked total from `standings` (same source the
  // standings page uses) instead of re-summing raw player_stats client-side.
  // Each week's points are frozen into `scores`/`standings` at the moment
  // that round was live, using is_active AS OF THEN - a player eliminated
  // after WC still has their WC points banked, but nothing scored for them
  // after. Reconstructing that here from current is_active would get it
  // wrong either way: summing every stat row (the bug this fixed) double
  // counts post-elimination stats, and filtering by *current* is_active
  // would zero out even their legitimately-earned pre-elimination points,
  // since is_active is a single now-or-never flag, not per-round history.
  function getTeamTotal(userId: string) {
    const row = standings.find(s => s.user_id === userId);
    return row ? parseFloat(row.total_points) || 0 : 0;
  }

  function getCurrentRound(): string {
    const rounds = ["WC", "DIV", "CC", "SB"];
    for (const round of rounds) {
      const roundGames = playoffGames.filter(g => g.round === round);
      if (roundGames.length > 0 && roundGames.some(g => !g.winner_team_id)) return round;
      if (roundGames.length > 0 && roundGames.every(g => g.winner_team_id)) continue;
    }
    return "WC";
  }

  function getOpp(player: any): string {
    if (player.is_active === false) return "OUT";
    const teamId = player.nfl_team_id;
    const round = getCurrentRound();
    const game = playoffGames.find(g =>
      g.round === round && (g.home_team_id === teamId || g.away_team_id === teamId)
    );
    if (!game) return "BYE";
    const oppId = game.home_team_id === teamId ? game.away_team_id : game.home_team_id;
    const oppTeam = players.find(p => p.nfl_team_id === oppId)?.nfl_teams;
    return oppTeam?.abbreviation ? `vs ${oppTeam.abbreviation}` : "TBD";
  }

  const hasPlayoffStats = allStats.some(s =>
    s.week >= 1 && s.week <= 4 && (
      s.pass_yards || s.pass_tds || s.interceptions ||
      s.rush_yards || s.rush_tds ||
      s.receptions || s.rec_yards || s.rec_tds ||
      s.fg_made || s.xp_made ||
      s.dst_sacks || s.dst_ints || s.dst_fumbles_rec || s.dst_tds || s.dst_safety
    )
  );

  if (loading) return (
    <main className="min-h-screen bg-gray-950 text-white flex items-center justify-center">
      <p>Loading roster...</p>
    </main>
  );

  const isCommissioner = user?.id === league?.commissioner_user_id;
  const roster = selectedUserId ? getRosterForUser(selectedUserId) : [];
  const activeCount = roster.filter((p: any) => p?.is_active !== false).length;
  const eliminatedCount = roster.filter((p: any) => p?.is_active === false).length;
  const teamTotal = selectedUserId ? getTeamTotal(selectedUserId) : 0;
  const hasTeamTotal = teamTotal > 0;
  const selectedMember = members.find(m => m.user_id === selectedUserId);
  // Once playoffs are active, the Season tab button is hidden below - force
  // the effective tab to "playoff" regardless of activeTab's stored value
  // (left as-is; it just becomes unreachable/irrelevant once active) so the
  // page can't get stuck rendering season content with no way back.
  const isPlayoffsActive = isPlayoffsLive(league?.league_status);
  const effectiveTab = isPlayoffsActive ? "playoff" : activeTab;
  const isSeasonTab = effectiveTab === "season";
  const weekOrNull = isSeasonTab ? null : selectedWeek;

  return (
    <main className="min-h-screen bg-gray-950 text-white">
      <Nav
        leagueId={leagueId}
        leagueName={league?.name}
        isCommissioner={isCommissioner}
        activePage="roster"
      />

      <div className="max-w-7xl mx-auto px-4 py-6">

        <div className="flex flex-wrap gap-4 items-center justify-between mb-6">
          <div className="flex items-center gap-3">
            <label className="text-gray-400 text-sm whitespace-nowrap">Team:</label>
            <div className="flex items-center gap-2 bg-gray-800 border border-gray-700 rounded-lg px-3 py-2">
              {selectedMember && <TeamAvatar member={selectedMember} size="sm" />}
              <select
                value={selectedUserId || ""}
                onChange={(e) => setSelectedUserId(e.target.value)}
                className="bg-gray-800 text-white text-sm font-bold focus:outline-none cursor-pointer"
              >
                {members.map(member => (
                  <option key={member.id} value={member.user_id} className="bg-gray-800 text-white">
                    {member.team_name}{member.user_id === user?.id ? " (You)" : ""}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex gap-6 text-sm">
            <div className="text-center">
              <p className={`text-2xl font-black ${hasTeamTotal ? "text-green-400" : "text-gray-500"}`}>
                {teamTotal.toFixed(1)}
              </p>
              <p className="text-xs text-gray-500">Total Pts</p>
            </div>
            <div className="text-center">
              <p className="text-2xl font-black text-green-400">{activeCount}</p>
              <p className="text-xs text-gray-500">Active</p>
            </div>
            <div className="text-center">
              <p className={`text-2xl font-black ${eliminatedCount > 0 ? "text-red-400" : "text-gray-500"}`}>
                {eliminatedCount}
              </p>
              <p className="text-xs text-gray-500">Eliminated</p>
            </div>
          </div>
        </div>

        <div className="flex border-b border-gray-800 mb-6 gap-1">
          {!isPlayoffsActive && (
            <button
              onClick={() => setActiveTab("season")}
              className={`px-4 py-2 text-sm font-bold border-b-2 transition-colors ${
                effectiveTab === "season" ? "border-green-500 text-green-400" : "border-transparent text-gray-400 hover:text-white"
              }`}
            >
              2026 Season Stats
            </button>
          )}
          <button
            onClick={() => setActiveTab("playoff")}
            className={`px-4 py-2 text-sm font-bold border-b-2 transition-colors ${
              effectiveTab === "playoff" ? "border-green-500 text-green-400" : "border-transparent text-gray-400 hover:text-white"
            }`}
          >
            Playoff Stats
          </button>

          {effectiveTab === "playoff" && (
            <div className="ml-auto flex items-center gap-2">
              <label className="text-gray-400 text-xs">Week:</label>
              <select
                value={selectedWeek}
                onChange={(e) => setSelectedWeek(Number(e.target.value))}
                className="bg-gray-800 text-white px-3 py-1 rounded text-sm border border-gray-700 focus:outline-none focus:border-green-500"
              >
                {[1, 2, 3, 4].map(w => (
                  <option key={w} value={w} className="bg-gray-800 text-white">
                    Wk {w} — {WEEK_LABELS[w]}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        {effectiveTab === "season" && (
          <p className="text-gray-600 text-xs mb-4">Regular season stats shown for context. Points are based on playoff performance only.</p>
        )}

        {effectiveTab === "playoff" && !hasPlayoffStats && (
          <div className="bg-gray-900 border border-gray-800 rounded-xl p-6 text-center mb-6">
            <p className="text-gray-400 text-sm font-bold">No playoff stats yet</p>
            <p className="text-gray-600 text-xs mt-1">Playoff stats will update after Wild Card weekend (Jan 11).</p>
          </div>
        )}

        {roster.length === 0 ? (
          <div className="bg-gray-900 rounded-xl p-12 text-center border border-gray-800">
            <p className="text-4xl mb-4">📋</p>
            <p className="text-gray-300 text-lg font-bold mb-2">No players drafted yet</p>
            <p className="text-gray-500 text-sm">This roster will populate after the draft completes.</p>
          </div>
        ) : (
          <>
            {/* MOBILE: Card view */}
            <div className="md:hidden flex flex-col gap-3 mb-6">
              {POSITION_GROUPS.map(group => {
                const groupPlayers = roster.filter((p: any) => group.positions.includes(p.position));
                if (groupPlayers.length === 0) return null;
                return (
                  <div key={group.label}>
                    <p className="text-xs font-black text-gray-500 uppercase tracking-widest mb-2 px-1">{group.label}</p>
                    {groupPlayers
                      .sort((a: any, b: any) => (a.pick_number || 0) - (b.pick_number || 0))
                      .map((player: any) => {
                        const stats = getStats(player.id, weekOrNull);
                        const isEliminated = player.is_active === false;
                        const opp = getOpp(player);
                        const isByeThisRound = player.nfl_teams?.seed === 1 && weekOrNull === 1;
                        const fpts = group.cols.find(c => (c as any).highlight)?.fn(stats, player.position, scoringSettings, isSeasonTab, isByeThisRound) || "—";
                        const isExpanded = expandedIds.has(player.id);
                        return (
                          <div
                            key={player.id}
                            onClick={() => toggleExpanded(player.id)}
                            className={`bg-gray-900 border border-gray-800 rounded-xl mb-2 cursor-pointer ${isEliminated ? "opacity-50" : ""}`}
                          >
                            <div className="px-4 py-3 flex items-center gap-3">
                              <PlayerAvatar
                                name={player.name}
                                position={player.position}
                                sleeperId={player.sleeper_id}
                                teamAbbr={player.nfl_teams?.abbreviation}
                              />
                              <div className="flex-1 min-w-0">
                                <p className={`font-bold text-sm ${isEliminated ? "line-through text-gray-500" : "text-white"}`}>
                                  {player.name}
                                  {isEliminated && <span className="ml-2 text-xs bg-red-900 text-red-400 px-1.5 py-0.5 rounded">ELIM</span>}
                                </p>
                                <p className="text-xs text-gray-500">{player.nfl_teams?.abbreviation} · Seed {player.nfl_teams?.seed}</p>
                              </div>
                              <div className="text-right flex-shrink-0">
                                <p className={`text-sm font-bold ${fpts === "—" ? "text-gray-600" : "text-green-400"}`}>{fpts} pts</p>
                                <p className={`text-xs ${opp === "OUT" ? "text-red-400" : opp === "BYE" ? "text-blue-400" : "text-gray-400"}`}>{opp}</p>
                              </div>
                              <Chevron expanded={isExpanded} />
                            </div>
                            {isExpanded && <StatBreakdown position={player.position} stats={stats} />}
                          </div>
                        );
                      })}
                  </div>
                );
              })}
            </div>

            {/* DESKTOP: Full table view */}
            <div className="hidden md:block">
              <div className="overflow-x-auto">
                <div className="bg-gray-800 rounded-t-lg min-w-max">
                  <div className="grid px-4 py-2 text-xs text-gray-500 font-bold uppercase" style={{ gridTemplateColumns: GRID_COLS }}>
                    <span>POS</span>
                    <span></span>
                    <span>PLAYER</span>
                    <span>OPP</span>
                    {Array(MAX_STAT_COLS).fill(null).map((_, i) => <span key={i} className="text-right">—</span>)}
                  </div>
                </div>
                <div className="min-w-max">
                  {POSITION_GROUPS.map(group => {
                    const groupPlayers = roster.filter((p: any) => group.positions.includes(p.position));
                    if (groupPlayers.length === 0) return null;
                    return (
                      <div key={group.label}>
                        <div className="px-4 py-1.5 border-t border-gray-700">
                          <span className="text-xs font-black text-gray-500 uppercase tracking-widest">{group.label}</span>
                        </div>
                        <div className="grid px-4 py-1.5 text-xs text-gray-600 font-bold uppercase bg-gray-900 border-b border-gray-800" style={{ gridTemplateColumns: GRID_COLS }}>
                          <span></span><span></span><span></span><span></span>
                          {group.cols.map((col, i) => (
                            <span key={i} className={`text-right ${(col as any).highlight ? "text-green-500" : ""}`}>{col.header}</span>
                          ))}
                        </div>
                        {groupPlayers
                          .sort((a: any, b: any) => (a.pick_number || 0) - (b.pick_number || 0))
                          .map((player: any) => {
                            const stats = getStats(player.id, weekOrNull);
                            const isEliminated = player.is_active === false;
                            const opp = getOpp(player);
                            const isByeThisRound = player.nfl_teams?.seed === 1 && weekOrNull === 1;
                            const isExpanded = expandedIds.has(player.id);
                            return (
                              <div key={player.id} className="relative">
                                <div
                                  onClick={() => toggleExpanded(player.id)}
                                  className={`grid px-4 py-3 border-b border-gray-800 hover:bg-gray-900 transition-colors items-center cursor-pointer ${isEliminated ? "opacity-40" : ""}`}
                                  style={{ gridTemplateColumns: GRID_COLS }}
                                >
                                  <span className={`text-xs font-black px-1.5 py-0.5 rounded text-center w-fit ${getPositionBadge(player.position)}`}>
                                    {player.position}
                                  </span>
                                  <PlayerAvatar
                                    name={player.name}
                                    position={player.position}
                                    sleeperId={player.sleeper_id}
                                    teamAbbr={player.nfl_teams?.abbreviation}
                                  />
                                  <div className="min-w-0 pr-2">
                                    <div className="flex items-center gap-2">
                                      <p className={`font-bold text-sm truncate ${isEliminated ? "line-through text-gray-500" : "text-white"}`}>{player.name}</p>
                                      {isEliminated && <span className="text-xs bg-red-900 text-red-400 px-1.5 py-0.5 rounded flex-shrink-0">ELIM</span>}
                                    </div>
                                    <p className="text-xs text-gray-500">{player.nfl_teams?.abbreviation} · Seed {player.nfl_teams?.seed}</p>
                                  </div>
                                  <span className={`text-xs font-bold whitespace-nowrap ${opp === "OUT" ? "text-red-500" : opp === "BYE" ? "text-blue-400" : "text-gray-300"}`}>
                                    {opp}
                                  </span>
                                  {group.cols.map((col, i) => {
                                    const val = col.fn(stats, player.position, scoringSettings, isSeasonTab, isByeThisRound);
                                    return (
                                      <span key={i} className={`text-right text-sm font-mono tabular-nums ${
                                        (col as any).highlight
                                          ? val === "—" || val === "" ? "text-gray-600" : "text-green-400 font-bold"
                                          : val === "—" || val === "" ? "text-gray-600" : "text-gray-200"
                                      }`}>{val === "" ? "" : val}</span>
                                    );
                                  })}
                                </div>
                                <div className="absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none">
                                  <Chevron expanded={isExpanded} />
                                </div>
                                {isExpanded && <StatBreakdown position={player.position} stats={stats} />}
                              </div>
                            );
                          })}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="bg-gray-800 rounded-lg p-4 flex justify-between items-center mt-4 sticky bottom-4 border border-gray-700">
              <div className="flex items-center gap-3">
                {selectedMember && <TeamAvatar member={selectedMember} size="md" />}
                <div>
                  <p className="font-black text-lg">{selectedMember?.team_name}</p>
                  <p className="text-gray-400 text-sm">{activeCount} active · {eliminatedCount} eliminated</p>
                </div>
              </div>
              <div className="text-right">
                <p className={`text-3xl font-black ${hasTeamTotal ? "text-green-400" : "text-gray-500"}`}>{teamTotal.toFixed(1)}</p>
                <p className="text-xs text-gray-500">{isSeasonTab ? "2026 Season" : WEEK_LABELS[selectedWeek]}</p>
              </div>
            </div>
          </>
        )}
      </div>
    </main>
  );
}