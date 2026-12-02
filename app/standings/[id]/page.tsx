"use client";
import { useEffect, useState } from "react";
import { createClient } from "@supabase/supabase-js";
import { useRouter, useParams } from "next/navigation";
import Nav from "../../components/Nav";
import { getSettings, calcPlayerPoints } from "../../lib/scoring";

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

// Shared between the mobile header row and every team row so the column
// labels stay pixel-aligned with their numbers. REM's track collapses to
// 0 below 380px to match its cell being hidden there (see getPlayersRemaining
// usage below) - both the grid template and the cell visibility must change
// together or the remaining columns would drift out of alignment.
const MOBILE_GRID_COLS = "grid-cols-[22px_1fr_48px_44px] min-[380px]:grid-cols-[22px_1fr_48px_44px_26px]";

function Avatar({ member, size = "md" }: { member: any; size?: "xs" | "sm" | "md" | "lg" }) {
  const sizeClass = size === "xs" ? "w-5 h-5 text-[9px]" : size === "sm" ? "w-7 h-7 text-xs" : size === "lg" ? "w-14 h-14 text-xl" : "w-10 h-10 text-sm";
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

function RankBadge({ rank, size = "md" }: { rank: number; size?: "sm" | "md" }) {
  const styles: { [k: number]: string } = {
    1: "bg-yellow-500/20 text-yellow-300 ring-1 ring-yellow-500/50 shadow-sm shadow-yellow-900/30",
    2: "bg-gray-400/15 text-gray-300 ring-1 ring-gray-400/30",
    3: "bg-orange-600/20 text-orange-400 ring-1 ring-orange-500/30",
  };
  const style = styles[rank] ?? "bg-gray-800 text-gray-500 ring-1 ring-gray-700";
  const sizeClass = size === "sm" ? "w-6 h-6 text-[10px]" : "w-8 h-8 text-xs";
  return (
    <div className={`${sizeClass} rounded-full flex items-center justify-center font-black flex-shrink-0 ${style}`}>
      {rank}
    </div>
  );
}

function Tooltip({ text }: { text: string }) {
  const [show, setShow] = useState(false);
  return (
    <span className="relative inline-block ml-1">
      <button
        onMouseEnter={() => setShow(true)}
        onMouseLeave={() => setShow(false)}
        onTouchStart={() => setShow(v => !v)}
        className="text-gray-600 hover:text-gray-400 text-xs leading-none"
      >ⓘ</button>
      {show && (
        <span className="absolute z-50 bottom-full right-0 mb-1 w-48 bg-gray-700 text-white text-xs rounded-lg px-3 py-2 shadow-xl border border-gray-600">
          {text}
        </span>
      )}
    </span>
  );
}

function StandingsTable({
  rows, user, members, scores, picks, players, leagueId, router, anyScoresExist, isSeasonComplete,
}: {
  rows: any[]; user: any; members: any[]; scores: any[];
  picks: any[]; players: any[]; leagueId: string; router: any; anyScoresExist: boolean;
  isSeasonComplete: boolean;
}) {
  function getMember(userId: string) {
    return members.find(m => m.user_id === userId);
  }

  function getWeekScore(userId: string, week: number) {
    const score = scores.find(s => s.user_id === userId && s.week === week);
    return score ? parseFloat(score.total_points) : null;
  }

  function getRosterForUser(userId: string) {
    return picks
      .filter(p => p.user_id === userId)
      .map(p => players.find(pl => pl.id === p.player_id))
      .filter(Boolean);
  }

  function getPlayersRemaining(userId: string) {
    return getRosterForUser(userId).filter((p: any) => p?.is_active !== false).length;
  }

  function getPlayersEliminated(userId: string) {
    return getRosterForUser(userId).filter((p: any) => p?.is_active === false).length;
  }

  function getProjected(userId: string, total: number): number | null {
    if (!anyScoresExist) return null;
    const weeksWithScores = [1, 2, 3, 4].filter(w => getWeekScore(userId, w) !== null);
    if (weeksWithScores.length === 0) return null;
    const avg = total / weeksWithScores.length;
    return avg * 4;
  }

  const leaderTotal = rows.length > 0 ? (parseFloat(rows[0].total_points) || 0) : 0;
  const anyTeamHasScore = anyScoresExist && leaderTotal > 0;

  if (rows.length === 0) return (
    <div className="bg-gray-900 rounded-2xl p-8 text-center border border-gray-700">
      <p className="text-gray-500 text-sm">No teams yet.</p>
    </div>
  );

  return (
    <div className="bg-gray-900 rounded-2xl overflow-hidden border border-gray-700 shadow-xl">
      {!anyScoresExist && (
        <div className="px-4 py-3 bg-gray-800/60 border-b border-gray-700 text-center">
          <p className="text-gray-400 text-xs">Scores update after each playoff week. Check back after Wild Card weekend (Jan 11).</p>
        </div>
      )}

      {/* MOBILE: compact grid - Rank, Team, Total, PBL, REM. One shared
          column template drives both the header row and every team row,
          so labels stay pixel-aligned with their numbers at any width.
          Per-round columns, PROJ and ELIM stay desktop-only (see the
          table below). */}
      <div className="md:hidden">
        <div className={`grid ${MOBILE_GRID_COLS} items-center gap-2 px-3 py-2 bg-gray-800/80 text-gray-500 text-[9px] font-bold uppercase tracking-wide border-b border-gray-800`}>
          <span>#</span>
          <span>Team</span>
          <span className="text-right text-gray-300">Total</span>
          <span className="text-right">{isSeasonComplete ? "Margin" : "PBL"}</span>
          <span className="hidden min-[380px]:block text-right">Rem</span>
        </div>
        {rows.map((row, i) => {
          const isMe = row.user_id === user?.id;
          const member = getMember(row.user_id);
          const total = parseFloat(row.total_points) || 0;
          const pbl = !anyTeamHasScore ? null : i === 0 ? null : total - leaderTotal;
          const rem = getPlayersRemaining(row.user_id);

          return (
            <div
              key={row.user_id}
              onClick={() => router.push(`/roster/${leagueId}?team=${row.user_id}`)}
              className={`grid ${MOBILE_GRID_COLS} items-center gap-2 px-3 py-2 border-t border-gray-800 cursor-pointer ${
                isMe ? "bg-green-950/60 active:bg-green-900/40" : "active:bg-gray-800/60"
              }`}
            >
              <RankBadge rank={i + 1} size="sm" />
              <div className="min-w-0 flex items-center gap-1.5">
                {member && <Avatar member={member} size="xs" />}
                <p className={`font-bold text-xs truncate tracking-tight ${isMe ? "text-green-400" : "text-white"}`}>
                  {member?.team_name || "Unknown"}
                </p>
              </div>
              <p className={`text-right font-black text-sm tabular-nums ${anyTeamHasScore && total > 0 ? "text-green-400" : "text-gray-500"}`}>
                {total.toFixed(1)}
              </p>
              <p className={`text-right text-xs tabular-nums ${pbl === null ? "text-gray-600" : "text-red-400"}`}>
                {pbl === null ? "—" : pbl.toFixed(1)}
              </p>
              <p className="hidden min-[380px]:block text-right text-green-400 font-bold text-xs tabular-nums">{rem}</p>
            </div>
          );
        })}
      </div>

      {/* DESKTOP: full table, unchanged */}
      <div className="hidden md:block overflow-x-auto">
        <table className="w-full">
          <thead>
            <tr className="bg-gray-800/80 text-gray-400 text-xs uppercase tracking-widest">
              <th className="text-left px-4 py-3 sticky left-0 bg-gray-800 z-10 w-14">Rank</th>
              <th className="text-left px-4 py-3 sticky left-14 bg-gray-800 z-10 min-w-[150px]">Team</th>
              <th className="text-right px-4 py-3 w-20 text-white font-black">Total</th>
              <th className="text-right px-4 py-3 w-14">WC</th>
              <th className="text-right px-4 py-3 w-14">DIV</th>
              <th className="text-right px-4 py-3 w-14">CC</th>
              <th className="text-right px-4 py-3 w-14">SB</th>
              <th className="text-right px-4 py-3 w-16">
                {isSeasonComplete ? "Margin" : "PBL"}
                <Tooltip text={isSeasonComplete
                  ? "How far behind the final leader this team finished."
                  : "Points Behind Leader. How far behind 1st place you are."} />
              </th>
              {!isSeasonComplete && (
                <th className="text-right px-4 py-3 w-16">
                  PROJ<Tooltip text="Projected final score based on your average points per week so far." />
                </th>
              )}
              <th className="text-right px-4 py-3 w-12">
                REM<Tooltip text="Players remaining — how many of your drafted players are still active." />
              </th>
              <th className="text-right px-4 py-3 w-12">
                ELIM<Tooltip text="Players eliminated — how many of your players' teams have been knocked out." />
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row, i) => {
              const isMe = row.user_id === user?.id;
              const member = getMember(row.user_id);
              const total = parseFloat(row.total_points) || 0;
              const pbl = !anyTeamHasScore ? null : i === 0 ? null : total - leaderTotal;
              const proj = getProjected(row.user_id, total);
              const rem = getPlayersRemaining(row.user_id);
              const elim = getPlayersEliminated(row.user_id);

              const wc = getWeekScore(row.user_id, 1);
              const div = getWeekScore(row.user_id, 2);
              const cc = getWeekScore(row.user_id, 3);
              const sb = getWeekScore(row.user_id, 4);

              return (
                <tr
                  key={row.user_id}
                  onClick={() => router.push(`/roster/${leagueId}?team=${row.user_id}`)}
                  className={`border-t border-gray-800 cursor-pointer transition-all duration-150 ${
                    isMe ? "bg-green-950/60 hover:bg-green-900/40" : "hover:bg-gray-800/60"
                  }`}
                >
                  <td className={`px-4 py-4 w-14 sticky left-0 z-10 ${isMe ? "bg-green-950/80" : "bg-gray-900"}`}>
                    <RankBadge rank={i + 1} />
                  </td>
                  <td className={`px-4 py-4 sticky left-14 z-10 min-w-[150px] ${isMe ? "bg-green-950/80" : "bg-gray-900"}`}>
                    <div className="flex items-center gap-2">
                      {member && <Avatar member={member} size="sm" />}
                      <div>
                        <span className={`font-bold tracking-tight ${isMe ? "text-green-400" : "text-white"}`}>
                          {member?.team_name || "Unknown"}
                        </span>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-4 text-right w-20 tabular-nums">
                    <span className={`font-black text-xl tracking-tight ${anyTeamHasScore && total > 0 ? "text-green-400" : "text-gray-500"}`}>
                      {total.toFixed(1)}
                    </span>
                  </td>
                  <td className="px-4 py-4 text-right text-gray-300 text-sm w-14 tabular-nums">{wc != null ? wc.toFixed(1) : "—"}</td>
                  <td className="px-4 py-4 text-right text-gray-300 text-sm w-14 tabular-nums">{div != null ? div.toFixed(1) : "—"}</td>
                  <td className="px-4 py-4 text-right text-gray-300 text-sm w-14 tabular-nums">{cc != null ? cc.toFixed(1) : "—"}</td>
                  <td className="px-4 py-4 text-right text-gray-300 text-sm w-14 tabular-nums">{sb != null ? sb.toFixed(1) : "—"}</td>
                  <td className="px-4 py-4 text-right text-sm w-16 tabular-nums">
                    {pbl === null
                      ? <span className="text-gray-600">—</span>
                      : <span className="text-red-400">{pbl.toFixed(1)}</span>
                    }
                  </td>
                  {!isSeasonComplete && (
                    <td className="px-4 py-4 text-right text-sm w-16 tabular-nums">
                      {proj != null
                        ? <span className="text-blue-400">{proj.toFixed(1)}</span>
                        : <span className="text-gray-600">—</span>
                      }
                    </td>
                  )}
                  <td className="px-4 py-4 text-right text-sm w-12 tabular-nums">
                    <span className="text-green-400 font-bold">{rem}</span>
                  </td>
                  <td className="px-4 py-4 text-right text-sm w-12 tabular-nums">
                    <span className={elim > 0 ? "text-red-400" : "text-gray-600"}>{elim}</span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default function StandingsPage() {
  const [league, setLeague] = useState<any>(null);
  const [members, setMembers] = useState<any[]>([]);
  const [standings, setStandings] = useState<any[]>([]);
  const [scores, setScores] = useState<any[]>([]);
  const [picks, setPicks] = useState<any[]>([]);
  const [players, setPlayers] = useState<any[]>([]);
  const [playoffGames, setPlayoffGames] = useState<any[]>([]);
  const [nflTeams, setNflTeams] = useState<any[]>([]);
  const [allStats, setAllStats] = useState<any[]>([]);
  const [user, setUser] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const router = useRouter();
  const params = useParams();
  const leagueId = params.id as string;

  useEffect(() => {
    async function load() {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) { router.push("/login"); return; }
      setUser(user);

      const [
        { data: leagueData },
        { data: membersData },
        { data: standingsData },
        { data: scoresData },
        { data: picksData },
        { data: playersData },
        { data: playoffGamesData },
        { data: nflTeamsData },
        { data: statsData },
      ] = await Promise.all([
        supabase.from("leagues").select("*").eq("id", leagueId).single(),
        supabase.from("league_members").select("*").eq("league_id", leagueId),
        supabase.from("standings").select("*").eq("league_id", leagueId).order("total_points", { ascending: false }),
        supabase.from("scores").select("*").eq("league_id", leagueId),
        supabase.from("draft_picks").select("*").eq("league_id", leagueId),
        supabase.from("players").select("*, nfl_teams(name, abbreviation, seed, is_eliminated)").eq("season", 2026),
        supabase.from("playoff_games").select("*").eq("season", 2026),
        supabase.from("nfl_teams").select("*").eq("season", 2026),
        supabase.from("player_stats").select("*").eq("season", 2026).gte("week", 1).lte("week", 4),
      ]);

      setLeague(leagueData);
      setMembers(membersData || []);
      setPlayers(playersData || []);
      setPicks(picksData || []);
      setScores(scoresData || []);
      setPlayoffGames(playoffGamesData || []);
      setNflTeams(nflTeamsData || []);
      setAllStats(statsData || []);

      const allMembers = membersData || [];
      const standingsMap: { [userId: string]: any } = {};
      (standingsData || []).forEach((s: any) => { standingsMap[s.user_id] = s; });

      // Rank by total_points, then (only when totals tie) most players
      // remaining, then best single week, then a deterministic coin flip -
      // applied across the whole table, not just the top spot. Totals are
      // compared at 2-decimal precision (cents, effectively) so float noise
      // can't manufacture or hide a tie that isn't really there.
      function playersRemainingFor(userId: string) {
        return (picksData || [])
          .filter((p: any) => p.user_id === userId)
          .map((p: any) => (playersData || []).find((pl: any) => pl.id === p.player_id))
          .filter((p: any) => p && p.is_active !== false).length;
      }
      function bestWeekFor(userId: string) {
        const weeks = (scoresData || []).filter((s: any) => s.user_id === userId && s.week >= 1 && s.week <= 4);
        return weeks.length ? Math.max(...weeks.map((s: any) => parseFloat(s.total_points) || 0)) : 0;
      }
      function coinFlipValue(userId: string) {
        const str = `${leagueId}:${userId}`;
        let hash = 0;
        for (let i = 0; i < str.length; i++) hash = (hash * 31 + str.charCodeAt(i)) | 0;
        return hash;
      }
      const cents = (n: number) => Math.round(n * 100);

      const allRows = allMembers
        .map(m => ({
          user_id: m.user_id,
          total_points: standingsMap[m.user_id]?.total_points || 0,
        }))
        .sort((a, b) => {
          const totalDiff = cents(parseFloat(b.total_points) || 0) - cents(parseFloat(a.total_points) || 0);
          if (totalDiff !== 0) return totalDiff;

          const remDiff = playersRemainingFor(b.user_id) - playersRemainingFor(a.user_id);
          if (remDiff !== 0) return remDiff;

          const bestWeekDiff = cents(bestWeekFor(b.user_id)) - cents(bestWeekFor(a.user_id));
          if (bestWeekDiff !== 0) return bestWeekDiff;

          return coinFlipValue(b.user_id) - coinFlipValue(a.user_id);
        });

      setStandings(allRows);
      setLoading(false);
    }
    load();
  }, []);

  const isCommissioner = user?.id === league?.commissioner_user_id;
  const conferenceEnabled = league?.conference_enabled;
  const confAName = league?.conference_a_name || "AFC";
  const confBName = league?.conference_b_name || "NFC";
  const anyScoresExist = scores.some(s => s.week >= 1 && s.week <= 4 && parseFloat(s.total_points) > 0);

  // Same signal the live poller uses to flip league_status to COMPLETED:
  // the SB round's game(s) exist and every one has a winner. Derived from
  // playoff_games, not league_status, so this still works correctly even
  // for a league the poller hasn't caught up to flipping yet.
  const sbGames = playoffGames.filter(g => g.round === "SB");
  const isSeasonComplete = sbGames.length > 0 && sbGames.every(g => g.winner_team_id);

  function getMemberConference(userId: string) {
    return members.find(m => m.user_id === userId)?.conference || null;
  }

  const tableProps = { user, members, scores, picks, players, leagueId, router, anyScoresExist, isSeasonComplete };

  if (loading) return (
    <main className="min-h-screen bg-gray-950 text-white flex items-center justify-center">
      <p className="text-gray-400">Loading...</p>
    </main>
  );

  const myRow = standings.find(s => s.user_id === user?.id);
  const myRank = myRow ? standings.indexOf(myRow) + 1 : null;
  const ordinal = (n: number) => n === 1 ? "1st" : n === 2 ? "2nd" : n === 3 ? "3rd" : `${n}th`;

  const confAStandings = standings.filter(s => getMemberConference(s.user_id) === "A");
  const confBStandings = standings.filter(s => getMemberConference(s.user_id) === "B");
  const unassigned = standings.filter(s => !getMemberConference(s.user_id));

  function memberName(userId: string) {
    return members.find(m => m.user_id === userId)?.team_name || "Unknown";
  }

  const champion = isSeasonComplete && standings.length > 0 ? standings[0] : null;
  const championMember = champion ? members.find(m => m.user_id === champion.user_id) : null;

  // Podium margin is gap-to-the-place-above (2nd vs champion, 3rd vs 2nd) -
  // different from the table's champion-referenced Margin column.
  const podium = isSeasonComplete
    ? standings.slice(1, 3).map((row, i) => {
        const above = standings[i];
        const total = parseFloat(row.total_points) || 0;
        const aboveTotal = parseFloat(above.total_points) || 0;
        return { user_id: row.user_id, teamName: memberName(row.user_id), total, margin: aboveTotal - total };
      })
    : [];

  const bestWeekHighlight = (() => {
    if (!isSeasonComplete) return null;
    let best: { userId: string; week: number; points: number } | null = null;
    for (const s of scores) {
      if (s.week < 1 || s.week > 4) continue;
      const pts = parseFloat(s.total_points) || 0;
      if (!best || pts > best.points) best = { userId: s.user_id, week: s.week, points: pts };
    }
    if (!best) return null;
    const roundLabel = ["WC", "DIV", "CC", "SB"][best.week - 1];
    return { teamName: memberName(best.userId), round: roundLabel, points: Math.round(best.points * 10) / 10 };
  })();

  // Top scorer: this league's rostered players only, scored with this
  // league's own scoring_settings, each counted only through the real-life
  // round their team was eliminated in (same cutoff the team totals use) -
  // not the full 126-player pool, and not a league-agnostic default.
  const topScorerHighlight = (() => {
    if (!isSeasonComplete || !league) return null;
    const settings = getSettings(league);
    const roundToWeek: { [k: string]: number } = { WC: 1, DIV: 2, CC: 3, SB: 4 };
    const teamById = new Map(nflTeams.map((t: any) => [t.id, t]));
    const playerById = new Map(players.map((p: any) => [p.id, p]));
    const statsByPlayerWeek = new Map(allStats.map((s: any) => [`${s.player_id}_${s.week}`, s]));

    let best: { player: any; total: number; ownerUserId: string } | null = null;
    for (const pick of picks) {
      const player = playerById.get(pick.player_id);
      if (!player) continue;
      const team = teamById.get(player.nfl_team_id);
      const cutoff = team?.eliminated_round ? roundToWeek[team.eliminated_round] : 4;
      const isByeSeed1 = team?.seed === 1;

      let total = 0;
      for (let week = 1; week <= cutoff; week++) {
        const stats = statsByPlayerWeek.get(`${player.id}_${week}`);
        const isBye = isByeSeed1 && week === 1;
        total += calcPlayerPoints(stats, player.position, settings, isBye);
      }
      total = Math.round(total * 10) / 10;
      if (!best || total > best.total) best = { player, total, ownerUserId: pick.user_id };
    }
    if (!best) return null;
    return { playerName: best.player.name, points: best.total, ownerName: memberName(best.ownerUserId) };
  })();

  const realChampionTeam = isSeasonComplete ? (nflTeams.find((t: any) => t.is_eliminated === false) || null) : null;

  return (
    <main className="min-h-screen bg-gray-950 text-white">
      <Nav leagueId={leagueId} leagueName={league?.name} isCommissioner={isCommissioner} activePage="standings" />

      <div className="max-w-5xl mx-auto px-4 py-8">
        <h1 className="text-3xl font-black mb-1 tracking-tight">{league?.name}</h1>
        <p className="text-gray-400 text-sm mb-2">
          {isSeasonComplete ? "Final Standings · Season complete" : "Standings · Updates after each playoff week"}
        </p>
        {myRank && (
          <div className="inline-flex items-center gap-2 bg-green-950/60 border border-green-800/50 rounded-full px-4 py-1.5 mb-4">
            <RankBadge rank={myRank} />
            <p className="text-green-400 text-sm font-bold">
              {isSeasonComplete
                ? (myRank === 1 ? "You're the last team standing" : `You finished in ${ordinal(myRank)} place`)
                : `You are in ${ordinal(myRank)} place`}
            </p>
          </div>
        )}
        <p className="text-gray-600 text-xs mb-8">Tap any team to view their roster →</p>

        {isSeasonComplete && champion && (
          <div className="mb-10">
            <div className="bg-gradient-to-b from-yellow-500/10 to-gray-900 rounded-2xl border border-yellow-600/30 p-6 text-center mb-4">
              <p className="text-yellow-400 text-xs font-black uppercase tracking-widest mb-3">Last Team Standing</p>
              {championMember && (
                <div className="flex justify-center mb-3">
                  <Avatar member={championMember} size="lg" />
                </div>
              )}
              <p className="text-2xl font-black tracking-tight text-white mb-1">{memberName(champion.user_id)}</p>
              <p className="text-4xl font-black text-green-400 tabular-nums">
                {(parseFloat(champion.total_points) || 0).toFixed(1)}
              </p>
            </div>

            {podium.length > 0 && (
              <div className="flex flex-col gap-2 mb-6">
                {podium.map((row, i) => {
                  const podiumMember = members.find(m => m.user_id === row.user_id);
                  return (
                    <div key={row.user_id} className="flex items-center gap-3 bg-gray-900 border border-gray-800 rounded-xl px-4 py-3">
                      <RankBadge rank={i + 2} />
                      {podiumMember && <Avatar member={podiumMember} size="sm" />}
                      <div className="flex-1 min-w-0">
                        <p className="font-bold text-white truncate">{row.teamName}</p>
                      </div>
                      <div className="text-right">
                        <p className="font-black text-green-400 tabular-nums">{row.total.toFixed(1)}</p>
                        <p className="text-[10px] text-gray-500 uppercase tracking-wide">-{row.margin.toFixed(1)}</p>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="flex flex-col gap-2">
              {bestWeekHighlight && (
                <div className="flex items-center justify-between bg-gray-900 border border-gray-800 rounded-xl px-4 py-3">
                  <div>
                    <p className="text-[10px] text-gray-500 uppercase tracking-wide font-bold">Best Week</p>
                    <p className="text-white font-bold">{bestWeekHighlight.teamName} · {bestWeekHighlight.round}</p>
                  </div>
                  <p className="font-black text-green-400 tabular-nums">{bestWeekHighlight.points.toFixed(1)}</p>
                </div>
              )}
              {topScorerHighlight && (
                <div className="flex items-center justify-between bg-gray-900 border border-gray-800 rounded-xl px-4 py-3">
                  <div>
                    <p className="text-[10px] text-gray-500 uppercase tracking-wide font-bold">Top Scorer</p>
                    <p className="text-white font-bold">{topScorerHighlight.playerName}</p>
                    <p className="text-xs text-gray-500">{topScorerHighlight.ownerName}</p>
                  </div>
                  <p className="font-black text-green-400 tabular-nums">{topScorerHighlight.points.toFixed(1)}</p>
                </div>
              )}
              {realChampionTeam && (
                <div className="flex items-center justify-between bg-gray-900 border border-gray-800 rounded-xl px-4 py-3">
                  <div>
                    <p className="text-[10px] text-gray-500 uppercase tracking-wide font-bold flex items-center">
                      Real Team
                      <Tooltip text="The real NFL team whose result decided this bracket's Super Bowl round - not an actual championship." />
                    </p>
                    <p className="text-white font-bold">{realChampionTeam.name}</p>
                  </div>
                  <p className="text-gray-400 text-sm font-bold">{realChampionTeam.abbreviation}</p>
                </div>
              )}
            </div>
          </div>
        )}

        {conferenceEnabled ? (
          <div className="flex flex-col gap-10">
            <div>
              <div className="flex items-center gap-3 mb-4">
                <h2 className="text-xl font-black tracking-tight">{confAName}</h2>
                <span className="text-xs bg-blue-900/60 text-blue-300 px-2.5 py-1 rounded-full font-bold ring-1 ring-blue-700/40">Conference</span>
              </div>
              <StandingsTable rows={confAStandings} {...tableProps} />
            </div>
            <div>
              <div className="flex items-center gap-3 mb-4">
                <h2 className="text-xl font-black tracking-tight">{confBName}</h2>
                <span className="text-xs bg-purple-900/60 text-purple-300 px-2.5 py-1 rounded-full font-bold ring-1 ring-purple-700/40">Conference</span>
              </div>
              <StandingsTable rows={confBStandings} {...tableProps} />
            </div>
            {unassigned.length > 0 && (
              <div>
                <h2 className="text-lg font-black text-gray-500 mb-4">Unassigned</h2>
                <StandingsTable rows={unassigned} {...tableProps} />
              </div>
            )}
            <div>
              <div className="flex items-center gap-3 mb-4">
                <h2 className="text-xl font-black tracking-tight">Overall</h2>
                <span className="text-xs bg-green-900/60 text-green-400 px-2.5 py-1 rounded-full font-bold ring-1 ring-green-700/40">All Teams</span>
              </div>
              <StandingsTable rows={standings} {...tableProps} />
            </div>
          </div>
        ) : (
          <StandingsTable rows={standings} {...tableProps} />
        )}
      </div>
    </main>
  );
}