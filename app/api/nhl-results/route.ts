import { NextResponse } from "next/server";

type AnyObj = Record<string, any>;

function teamName(team: any) {
  const place = team?.placeName?.default || team?.placeName;
  const common = team?.commonName?.default || team?.commonName;
  const full = team?.name?.default || team?.name;
  if (full) return String(full);
  if (place && common) return `${place} ${common}`;
  return String(team?.abbrev || team?.triCode || "");
}

function isFinalGame(game: any) {
  const state = String(game?.gameState || game?.gameScheduleState || "").toUpperCase();
  return ["FINAL", "OFF"].includes(state);
}

function gameId(game: any) {
  return String(game?.id || game?.gamePk || "");
}

function actualOutcome(game: any) {
  const awayScore = Number(game?.awayTeam?.score ?? game?.awayScore);
  const homeScore = Number(game?.homeTeam?.score ?? game?.homeScore);
  const lastPeriodType = String(game?.gameOutcome?.lastPeriodType || game?.periodDescriptor?.periodType || "").toUpperCase();
  if (lastPeriodType === "OT" || lastPeriodType === "SO") return "OT";
  if (!Number.isFinite(awayScore) || !Number.isFinite(homeScore)) return "";
  if (awayScore > homeScore) return "Away";
  if (homeScore > awayScore) return "Home";
  return "";
}

function textValue(value: any) {
  return typeof value === "object" ? value?.default || value?.cs || "" : value || "";
}

function formatPlayerName(player: any) {
  const full = textValue(player?.playerName);
  const first = textValue(player?.firstName) || String(full).split(" ")[0] || "";
  const last = textValue(player?.lastName) || String(full).split(" ").slice(-1)[0] || "";
  if (!first || !last) return "";
  return `${String(first).charAt(0)}.${String(last)}`;
}

function collectSkaters(value: any, out: any[] = []) {
  if (!value) return out;
  if (Array.isArray(value)) {
    value.forEach((item) => collectSkaters(item, out));
    return out;
  }
  if (typeof value === "object") {
    const goals = Number(value.goals ?? value.G ?? 0);
    const assists = Number(value.assists ?? value.A ?? 0);
    const name = formatPlayerName(value);
    if (name && Number.isFinite(goals) && Number.isFinite(assists) && ("goals" in value || "assists" in value || "G" in value || "A" in value)) {
      out.push({ name, goals, assists, points: goals + assists });
    }
    Object.values(value).forEach((child) => collectSkaters(child, out));
  }
  return out;
}

async function bestPlayerForGame(id: string) {
  if (!id) return "";
  try {
    const response = await fetch(`https://api-web.nhle.com/v1/gamecenter/${id}/boxscore`, {
      headers: { Accept: "application/json" },
      cache: "no-store"
    });
    if (!response.ok) return "";
    const boxscore = await response.json();
    const skaters = collectSkaters(boxscore)
      .filter((player, index, arr) => arr.findIndex((other) => other.name === player.name && other.points === player.points && other.goals === player.goals) === index)
      .filter((player) => player.points > 0)
      .sort((a, b) => (b.points - a.points) || (b.goals - a.goals) || a.name.localeCompare(b.name));
    return skaters[0]?.name || "";
  } catch {
    return "";
  }
}

function extractScheduleGames(data: AnyObj, selectedDate: string) {
  const fromWeek = Array.isArray(data?.gameWeek)
    ? data.gameWeek.flatMap((day: any) => Array.isArray(day?.games) ? day.games.map((game: any) => ({ ...game, gameDate: game?.gameDate || day?.date })) : [])
    : [];
  const fromGames = Array.isArray(data?.games) ? data.games : [];
  return [...fromWeek, ...fromGames].filter((game) => String(game?.gameDate || game?.date || selectedDate).slice(0, 10) === selectedDate);
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const date = searchParams.get("date");

  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return NextResponse.json({ error: "Invalid date. Use YYYY-MM-DD." }, { status: 400 });
  }

  try {
    const response = await fetch(`https://api-web.nhle.com/v1/schedule/${date}`, {
      headers: { Accept: "application/json" },
      cache: "no-store"
    });

    if (!response.ok) {
      return NextResponse.json({ error: `NHL schedule request failed with status ${response.status}` }, { status: response.status });
    }

    const data = await response.json();
    const games = extractScheduleGames(data, date);
    const results = await Promise.all(games.map(async (game: any) => {
      const id = gameId(game);
      const final = isFinalGame(game);
      return {
        nhlGameId: id,
        date: String(game?.gameDate || game?.date || date).slice(0, 10),
        awayTeam: teamName(game?.awayTeam),
        homeTeam: teamName(game?.homeTeam),
        gameState: String(game?.gameState || game?.gameScheduleState || ""),
        awayScore: game?.awayTeam?.score ?? null,
        homeScore: game?.homeTeam?.score ?? null,
        actualOutcome: final ? actualOutcome(game) : "",
        actualBestPlayer: final ? await bestPlayerForGame(id) : ""
      };
    }));

    return NextResponse.json({ date, games: results }, { status: 200 });
  } catch {
    return NextResponse.json({ error: "Could not reach NHL result source." }, { status: 502 });
  }
}
