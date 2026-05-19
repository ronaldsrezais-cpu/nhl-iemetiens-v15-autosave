"use client";

import React, { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { LEAGUE_ID, supabase } from "../lib/supabase";

type Predictor = "Kristaps" | "Ronalds";
type Outcome = "" | "Away" | "Home" | "OT";
type Conference = "West" | "East" | "Final";
type Round = "First Round" | "Second Round" | "Conference Final" | "Stanley Cup Final";

type DailyGame = {
  id: string;
  nhlGameId?: string;
  date: string;
  awayTeam: string;
  homeTeam: string;
  actualOutcome: Outcome;
  actualBestPlayer: string;
  awayScore?: number | null;
  homeScore?: number | null;
  gameState?: string;
  predictions: Record<Predictor, { outcome: Outcome; bestPlayer: string }>;
};

type Series = {
  id: string;
  conference: Conference;
  round: Round;
  slot: number;
  teamA: string;
  teamB: string;
  actualWinner: string;
  actualGames: string;
  predictions: Record<Predictor, { winner: string; games: string }>;
};

type AppState = {
  dailyGames: DailyGame[];
  series: Series[];
  cupPredictions: Record<Predictor, string>;
  actualCupWinner: string;
  newGame: { date: string; awayTeam: string; homeTeam: string };
  selectedDate: string;
};

const PREDICTORS: Predictor[] = ["Kristaps", "Ronalds"];
const STORAGE_KEY = "nhl-iemetiens-v15-autosave";
const emptyDaily = { outcome: "" as Outcome, bestPlayer: "" };
const emptySeriesPick = { winner: "", games: "" };

function id() {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID().slice(0, 8);
  return Math.random().toString(36).slice(2, 10);
}

function makeSeries(idValue: string, conference: Conference, round: Round, slot: number, teamA: string, teamB: string): Series {
  return {
    id: idValue,
    conference,
    round,
    slot,
    teamA,
    teamB,
    actualWinner: "",
    actualGames: "",
    predictions: {
      Kristaps: { ...emptySeriesPick },
      Ronalds: { ...emptySeriesPick }
    }
  };
}

const initialDailyGames: DailyGame[] = [
  {
    id: "demo-daily-1",
    date: "2026-04-18",
    awayTeam: "Colorado Avalanche",
    homeTeam: "Dallas Stars",
    actualOutcome: "Away",
    actualBestPlayer: "N.MacKinnon",
    awayScore: 4,
    homeScore: 2,
    gameState: "FINAL",
    predictions: {
      Kristaps: { outcome: "Away", bestPlayer: "N.MacKinnon" },
      Ronalds: { outcome: "OT", bestPlayer: "M.Rantanen" }
    }
  },
  {
    id: "demo-daily-2",
    date: "2026-04-19",
    awayTeam: "Toronto Maple Leafs",
    homeTeam: "Florida Panthers",
    actualOutcome: "Home",
    actualBestPlayer: "M.Tkachuk",
    awayScore: 2,
    homeScore: 5,
    gameState: "FINAL",
    predictions: {
      Kristaps: { outcome: "Home", bestPlayer: "A.Matthews" },
      Ronalds: { outcome: "Home", bestPlayer: "M.Tkachuk" }
    }
  }
];

const initialSeries: Series[] = [
  makeSeries("west-r1-1", "West", "First Round", 1, "West Seed 1", "West Wild Card 2"),
  makeSeries("west-r1-2", "West", "First Round", 2, "West Seed 2", "West Wild Card 1"),
  makeSeries("west-r1-3", "West", "First Round", 3, "West Seed 3", "West Seed 6"),
  makeSeries("west-r1-4", "West", "First Round", 4, "West Seed 4", "West Seed 5"),
  makeSeries("west-r2-1", "West", "Second Round", 1, "West First Round Winner 1", "West First Round Winner 2"),
  makeSeries("west-r2-2", "West", "Second Round", 2, "West First Round Winner 3", "West First Round Winner 4"),
  makeSeries("west-final", "West", "Conference Final", 1, "West Second Round Winner 1", "West Second Round Winner 2"),
  makeSeries("east-r1-1", "East", "First Round", 1, "East Seed 1", "East Wild Card 2"),
  makeSeries("east-r1-2", "East", "First Round", 2, "East Seed 2", "East Wild Card 1"),
  makeSeries("east-r1-3", "East", "First Round", 3, "East Seed 3", "East Seed 6"),
  makeSeries("east-r1-4", "East", "First Round", 4, "East Seed 4", "East Seed 5"),
  makeSeries("east-r2-1", "East", "Second Round", 1, "East First Round Winner 1", "East First Round Winner 2"),
  makeSeries("east-r2-2", "East", "Second Round", 2, "East First Round Winner 3", "East First Round Winner 4"),
  makeSeries("east-final", "East", "Conference Final", 1, "East Second Round Winner 1", "East Second Round Winner 2"),
  makeSeries("cup-final", "Final", "Stanley Cup Final", 1, "Western Conference Champion", "Eastern Conference Champion")
];

function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

function prettyDate(value: string) {
  if (!value) return "No date";
  const date = new Date(`${value}T12:00:00`);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
}

function isToday(value: string) {
  return value === todayIso();
}

function defaultState(): AppState {
  return {
    dailyGames: initialDailyGames,
    series: initialSeries,
    cupPredictions: { Kristaps: "", Ronalds: "" },
    actualCupWinner: "",
    newGame: { date: "", awayTeam: "", homeTeam: "" },
    selectedDate: todayIso()
  };
}

function normalizeOutcome(value: any): Outcome {
  return value === "Away" || value === "Home" || value === "OT" ? value : "";
}

function normalizeDailyGame(game: any): DailyGame {
  return {
    id: String(game?.id || id()),
    date: String(game?.date || ""),
    awayTeam: String(game?.awayTeam || "Away Team"),
    homeTeam: String(game?.homeTeam || "Home Team"),
    actualOutcome: normalizeOutcome(game?.actualOutcome ?? game?.actualWinner),
    actualBestPlayer: String(game?.actualBestPlayer || ""),
    awayScore: game?.awayScore ?? null,
    homeScore: game?.homeScore ?? null,
    gameState: String(game?.gameState || ""),
    nhlGameId: game?.nhlGameId ? String(game.nhlGameId) : undefined,
    predictions: {
      Kristaps: {
        outcome: normalizeOutcome(game?.predictions?.Kristaps?.outcome ?? game?.predictions?.Kristaps?.winner),
        bestPlayer: String(game?.predictions?.Kristaps?.bestPlayer || "")
      },
      Ronalds: {
        outcome: normalizeOutcome(game?.predictions?.Ronalds?.outcome ?? game?.predictions?.Ronalds?.winner),
        bestPlayer: String(game?.predictions?.Ronalds?.bestPlayer || "")
      }
    }
  };
}

function normalizeSeries(series: any): Series {
  return {
    id: String(series?.id || id()),
    conference: series?.conference === "East" || series?.conference === "Final" ? series.conference : "West",
    round: ["First Round", "Second Round", "Conference Final", "Stanley Cup Final"].includes(series?.round) ? series.round : "First Round",
    slot: Number(series?.slot || 1),
    teamA: String(series?.teamA || "Team A"),
    teamB: String(series?.teamB || "Team B"),
    actualWinner: String(series?.actualWinner || ""),
    actualGames: String(series?.actualGames || ""),
    predictions: {
      Kristaps: {
        winner: String(series?.predictions?.Kristaps?.winner || ""),
        games: String(series?.predictions?.Kristaps?.games || "")
      },
      Ronalds: {
        winner: String(series?.predictions?.Ronalds?.winner || ""),
        games: String(series?.predictions?.Ronalds?.games || "")
      }
    }
  };
}

function normalizeState(raw: any): AppState {
  const fresh = defaultState();
  if (!raw || typeof raw !== "object") return fresh;
  return {
    dailyGames: Array.isArray(raw.dailyGames) ? raw.dailyGames.map(normalizeDailyGame) : fresh.dailyGames,
    series: Array.isArray(raw.series) ? raw.series.map(normalizeSeries) : fresh.series,
    cupPredictions: {
      Kristaps: String(raw.cupPredictions?.Kristaps || ""),
      Ronalds: String(raw.cupPredictions?.Ronalds || "")
    },
    actualCupWinner: String(raw.actualCupWinner || ""),
    newGame: {
      date: String(raw.newGame?.date || ""),
      awayTeam: String(raw.newGame?.awayTeam || ""),
      homeTeam: String(raw.newGame?.homeTeam || "")
    },
    selectedDate: String(raw.selectedDate || todayIso())
  };
}

function loadState(): AppState {
  if (typeof window === "undefined") return defaultState();
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    return saved ? normalizeState(JSON.parse(saved)) : defaultState();
  } catch {
    return defaultState();
  }
}

function outcomeLabel(game: DailyGame, outcome: Outcome) {
  if (outcome === "Away") return `${game.awayTeam} win`;
  if (outcome === "Home") return `${game.homeTeam} win`;
  if (outcome === "OT") return "Game goes to overtime";
  return "Not set";
}

function seriesTeams(series: Series) {
  return [series.teamA, series.teamB].map((team) => team.trim()).filter(Boolean);
}


function normalizeText(value: string) {
  return String(value || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]/g, "");
}

function playerKey(value: string) {
  const cleaned = String(value || "").trim();
  if (!cleaned) return "";
  const dotMatch = cleaned.match(/^\s*([A-Za-zÀ-ž])\.?\s*([A-Za-zÀ-ž'\-]+)\s*$/);
  if (dotMatch) return normalizeText(`${dotMatch[1]}${dotMatch[2]}`);
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return normalizeText(`${parts[0][0]}${parts[parts.length - 1]}`);
  return normalizeText(cleaned);
}

function samePlayer(predicted: string, actual: string) {
  const left = playerKey(predicted);
  const right = playerKey(actual);
  return Boolean(left && right && left === right);
}

function dailyPoints(game: DailyGame, predictor: Predictor) {
  const pick = game.predictions[predictor];
  let points = 0;
  if (game.actualOutcome && pick.outcome === game.actualOutcome) points += 1;
  if (game.actualBestPlayer.trim() && pick.bestPlayer.trim() && samePlayer(pick.bestPlayer, game.actualBestPlayer)) points += 1;
  return points;
}

function dailyBreakdown(game: DailyGame, predictor: Predictor) {
  const pick = game.predictions[predictor];
  const outcome = game.actualOutcome && pick.outcome === game.actualOutcome ? 1 : 0;
  const player = game.actualBestPlayer.trim() && pick.bestPlayer.trim() && samePlayer(pick.bestPlayer, game.actualBestPlayer) ? 1 : 0;
  return { outcome, player, total: outcome + player };
}

function seriesPoints(series: Series, predictor: Predictor) {
  const pick = series.predictions[predictor];
  let points = 0;
  if (series.actualWinner && pick.winner && series.actualWinner === pick.winner) points += 2;
  if (series.actualGames && pick.games && series.actualGames === pick.games) points += 1;
  return points;
}

function seriesBreakdown(series: Series, predictor: Predictor) {
  const pick = series.predictions[predictor];
  const winner = series.actualWinner && pick.winner && series.actualWinner === pick.winner ? 2 : 0;
  const games = series.actualGames && pick.games && series.actualGames === pick.games ? 1 : 0;
  return { winner, games, total: winner + games };
}

function byRound(series: Series[], conference: Conference, round: Round) {
  return series.filter((s) => s.conference === conference && s.round === round).sort((a, b) => a.slot - b.slot);
}

function uniqueTeams(values: string[]) {
  return Array.from(new Set(values.map((value) => value.trim()).filter(Boolean)));
}

function previousRoundSeries(allSeries: Series[], item: Series) {
  if (item.conference === "Final") return allSeries.filter((series) => series.round === "Conference Final");
  if (item.round === "Conference Final") return allSeries.filter((series) => series.conference === item.conference && series.round === "Second Round");
  if (item.round === "Second Round") return allSeries.filter((series) => series.conference === item.conference && series.round === "First Round");
  return [];
}

function qualifierOptions(allSeries: Series[], item: Series) {
  if (item.round === "First Round") return seriesTeams(item);
  const previous = previousRoundSeries(allSeries, item);
  const actualWinners = previous.map((series) => series.actualWinner).filter(Boolean);
  if (actualWinners.length) return uniqueTeams(actualWinners);
  return uniqueTeams(previous.flatMap((series) => [series.teamA, series.teamB]));
}

function normalizeImportedGame(rawGame: any, fallbackDate: string): DailyGame | null {
  const date = String(rawGame?.gameDate || rawGame?.date || fallbackDate || "").slice(0, 10);
  const away = teamName(rawGame?.awayTeam);
  const home = teamName(rawGame?.homeTeam);
  if (!date || !away || !home) return null;
  return {
    id: String(rawGame?.id || rawGame?.gamePk || id()),
    date,
    awayTeam: away,
    homeTeam: home,
    actualOutcome: "",
    actualBestPlayer: "",
    predictions: {
      Kristaps: { ...emptyDaily },
      Ronalds: { ...emptyDaily }
    }
  };
}

function teamName(team: any) {
  const place = team?.placeName?.default || team?.placeName;
  const common = team?.commonName?.default || team?.commonName;
  const full = team?.name?.default || team?.name;
  if (full) return String(full);
  if (place && common) return `${place} ${common}`;
  return String(team?.abbrev || team?.triCode || "");
}

function extractScheduleGames(data: any, selectedDate: string) {
  const fromWeek = Array.isArray(data?.gameWeek)
    ? data.gameWeek.flatMap((day: any) => Array.isArray(day?.games) ? day.games.map((game: any) => ({ ...game, gameDate: game?.gameDate || day?.date })) : [])
    : [];
  const fromGames = Array.isArray(data?.games) ? data.games : [];
  return [...fromWeek, ...fromGames]
    .map((game) => normalizeImportedGame(game, selectedDate))
    .filter((game): game is DailyGame => Boolean(game))
    .filter((game) => game.date === selectedDate);
}


export default function HockeyPredictionLeague() {
  const [state, setState] = useState<AppState>(loadState);
  const [message, setMessage] = useState("Autosave is enabled. Changes are saved online automatically.");
  const [cloudStatus, setCloudStatus] = useState("Connecting to Supabase...");
  const hasLoadedCloud = useRef(false);
  const lastSavedJson = useRef("");
  const lastRemoteUpdatedAt = useRef("");

  async function loadFromCloud(showMessage = true) {
    setCloudStatus("Loading shared league...");
    const { data, error } = await supabase.from("leagues").select("state, updated_at").eq("id", LEAGUE_ID).maybeSingle();
    if (error) {
      setCloudStatus("Cloud load failed. Check Supabase table/policies.");
      if (showMessage) setMessage("Could not load shared data from Supabase. Local browser backup is still visible.");
      hasLoadedCloud.current = true;
      return;
    }

    if (data?.state) {
      const next = normalizeState(data.state);
      lastSavedJson.current = JSON.stringify(next);
      lastRemoteUpdatedAt.current = data.updated_at || lastRemoteUpdatedAt.current;
      setState(next);
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      setCloudStatus(`Shared league loaded${data.updated_at ? ` · ${new Date(data.updated_at).toLocaleTimeString()}` : ""}`);
      if (showMessage) setMessage("Loaded the latest shared league from Supabase.");
    } else {
      const fresh = normalizeState(state);
      const createdAt = new Date().toISOString();
      await supabase.from("leagues").upsert({ id: LEAGUE_ID, state: fresh, updated_at: createdAt });
      lastSavedJson.current = JSON.stringify(fresh);
      lastRemoteUpdatedAt.current = createdAt;
      setCloudStatus("Shared league created in Supabase.");
      if (showMessage) setMessage("Created the shared online league. Now both players can use the same website.");
    }
    hasLoadedCloud.current = true;
  }

  async function saveToCloud(nowState = state, showMessage = false) {
    const safeState = normalizeState(nowState);
    const json = JSON.stringify(safeState);
    localStorage.setItem(STORAGE_KEY, json);
    if (!hasLoadedCloud.current) return;
    if (json === lastSavedJson.current && !showMessage) return;

    setCloudStatus("Saving online...");
    const savedAt = new Date().toISOString();
    const { error } = await supabase.from("leagues").upsert({ id: LEAGUE_ID, state: safeState, updated_at: savedAt });
    if (error) {
      setCloudStatus("Cloud save failed. Changes are saved only in this browser for now.");
      if (showMessage) setMessage("Could not save to Supabase. Check the database setup SQL.");
      return;
    }
    lastSavedJson.current = json;
    lastRemoteUpdatedAt.current = savedAt;
    setCloudStatus(`Autosaved online · ${new Date().toLocaleTimeString()}`);
    if (showMessage) setMessage("Saved online now. Autosave will continue saving future changes automatically.");
  }

  useEffect(() => {
    loadFromCloud(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    setCloudStatus("Saving online...");
    const timer = window.setTimeout(() => saveToCloud(state, false), 900);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);

  useEffect(() => {
    const interval = window.setInterval(async () => {
      if (!hasLoadedCloud.current) return;
      const { data, error } = await supabase.from("leagues").select("state, updated_at").eq("id", LEAGUE_ID).maybeSingle();
      if (error || !data?.state || !data.updated_at) return;

      const remoteTime = new Date(data.updated_at).getTime();
      const localTime = lastRemoteUpdatedAt.current ? new Date(lastRemoteUpdatedAt.current).getTime() : 0;
      if (remoteTime > localTime + 1000) {
        const next = normalizeState(data.state);
        const nextJson = JSON.stringify(next);
        lastSavedJson.current = nextJson;
        lastRemoteUpdatedAt.current = data.updated_at;
        localStorage.setItem(STORAGE_KEY, nextJson);
        setState(next);
        setCloudStatus(`Loaded newer online changes · ${new Date(data.updated_at).toLocaleTimeString()}`);
      }
    }, 15000);

    return () => window.clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const totals = useMemo(() => {
    return PREDICTORS.map((predictor) => {
      const daily = state.dailyGames.reduce((sum, game) => sum + dailyPoints(game, predictor), 0);
      const bracket = state.series.reduce((sum, series) => sum + seriesPoints(series, predictor), 0);
      const cup = state.actualCupWinner && state.cupPredictions[predictor] === state.actualCupWinner ? 10 : 0;
      return { predictor, daily, bracket, cup, total: daily + bracket + cup };
    });
  }, [state.dailyGames, state.series, state.cupPredictions, state.actualCupWinner]);

  const leader = totals[0].total === totals[1].total ? "Tied" : totals[0].total > totals[1].total ? totals[0].predictor : totals[1].predictor;

  const cupTeamOptions = useMemo(() => uniqueTeams(state.series.flatMap((item) => [item.teamA, item.teamB, item.actualWinner]).filter(Boolean)), [state.series]);

  const dates = useMemo(() => {
    const unique = Array.from(new Set([todayIso(), ...state.dailyGames.map((game) => game.date).filter(Boolean)]));
    return unique.sort((a, b) => a.localeCompare(b));
  }, [state.dailyGames]);

  const selectedDateGames = useMemo(() => {
    return state.dailyGames
      .filter((game) => game.date === state.selectedDate)
      .sort((a, b) => a.awayTeam.localeCompare(b.awayTeam));
  }, [state.dailyGames, state.selectedDate]);

  const upcomingGames = useMemo(() => {
    const today = todayIso();
    return [...state.dailyGames]
      .filter((game) => game.date >= today)
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(0, 4);
  }, [state.dailyGames]);

  function setNewGame(field: keyof AppState["newGame"], value: string) {
    setState((current) => ({ ...current, newGame: { ...current.newGame, [field]: value } }));
  }

  function addDailyGame(event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault();
    const date = state.newGame.date.trim();
    const awayTeam = state.newGame.awayTeam.trim();
    const homeTeam = state.newGame.homeTeam.trim();

    if (!date || !awayTeam || !homeTeam) {
      setMessage("Please add date, away team and home team first.");
      return;
    }

    const newGame: DailyGame = {
      id: id(),
      date,
      awayTeam,
      homeTeam,
      actualOutcome: "",
      actualBestPlayer: "",
      awayScore: null,
      homeScore: null,
      gameState: "",
      predictions: {
        Kristaps: { ...emptyDaily },
        Ronalds: { ...emptyDaily }
      }
    };

    setState((current) => ({
      ...current,
      dailyGames: [newGame, ...current.dailyGames],
      newGame: { date: "", awayTeam: "", homeTeam: "" },
      selectedDate: date
    }));
    setMessage(`Added ${awayTeam} at ${homeTeam}.`);
  }


  async function importNhlSchedule() {
    const date = state.selectedDate || todayIso();
    setMessage(`Importing NHL games for ${prettyDate(date)}...`);
    try {
      const response = await fetch(`/api/nhl-schedule?date=${encodeURIComponent(date)}`, { cache: "no-store" });
      if (!response.ok) throw new Error(`NHL schedule request failed: ${response.status}`);
      const data = await response.json();
      const imported = extractScheduleGames(data, date);
      if (!imported.length) {
        setMessage(`No NHL games found for ${prettyDate(date)}.`);
        return;
      }
      setState((current) => {
        const existingKeys = new Set(current.dailyGames.map((game) => `${game.date}|${game.awayTeam}|${game.homeTeam}`.toLowerCase()));
        const freshGames = imported.filter((game) => !existingKeys.has(`${game.date}|${game.awayTeam}|${game.homeTeam}`.toLowerCase()));
        return { ...current, dailyGames: [...freshGames, ...current.dailyGames], selectedDate: date };
      });
      setMessage(`Imported ${imported.length} NHL game${imported.length === 1 ? "" : "s"} for ${prettyDate(date)}. Duplicate games are ignored.`);
    } catch (error) {
      setMessage("Could not import NHL schedule automatically. Check the date or add games manually.");
    }
  }



  async function updateNhlResults() {
    const date = state.selectedDate || todayIso();
    setMessage(`Updating NHL results and best players for ${prettyDate(date)}...`);
    try {
      const response = await fetch(`/api/nhl-results?date=${encodeURIComponent(date)}`, { cache: "no-store" });
      if (!response.ok) throw new Error(`NHL result request failed: ${response.status}`);
      const data = await response.json();
      const importedResults = Array.isArray(data?.games) ? data.games : [];
      if (!importedResults.length) {
        setMessage(`No NHL results found for ${prettyDate(date)}.`);
        return;
      }

      let updatedCount = 0;
      setState((current) => {
        const existing = [...current.dailyGames];
        for (const result of importedResults) {
          const matchIndex = existing.findIndex((game) => {
            const sameId = result.nhlGameId && game.nhlGameId && String(game.nhlGameId) === String(result.nhlGameId);
            const sameTeams = game.date === result.date && normalizeText(game.awayTeam) === normalizeText(result.awayTeam) && normalizeText(game.homeTeam) === normalizeText(result.homeTeam);
            return sameId || sameTeams;
          });
          if (matchIndex >= 0) {
            const game = existing[matchIndex];
            existing[matchIndex] = {
              ...game,
              nhlGameId: result.nhlGameId || game.nhlGameId,
              actualOutcome: result.actualOutcome || game.actualOutcome,
              actualBestPlayer: result.actualBestPlayer || game.actualBestPlayer,
              awayScore: result.awayScore ?? game.awayScore ?? null,
              homeScore: result.homeScore ?? game.homeScore ?? null,
              gameState: result.gameState || game.gameState || ""
            };
            if (result.actualOutcome || result.actualBestPlayer) updatedCount += 1;
          } else {
            existing.unshift({
              id: String(result.nhlGameId || id()),
              nhlGameId: result.nhlGameId ? String(result.nhlGameId) : undefined,
              date: result.date || date,
              awayTeam: result.awayTeam || "Away Team",
              homeTeam: result.homeTeam || "Home Team",
              actualOutcome: result.actualOutcome || "",
              actualBestPlayer: result.actualBestPlayer || "",
              awayScore: result.awayScore ?? null,
              homeScore: result.homeScore ?? null,
              gameState: result.gameState || "",
              predictions: { Kristaps: { ...emptyDaily }, Ronalds: { ...emptyDaily } }
            });
            if (result.actualOutcome || result.actualBestPlayer) updatedCount += 1;
          }
        }
        return { ...current, dailyGames: existing, selectedDate: date };
      });
      setMessage(`Updated ${updatedCount} finished game${updatedCount === 1 ? "" : "s"}. Predictions now score automatically.`);
    } catch {
      setMessage("Could not update NHL results automatically. The NHL data endpoint may be unavailable, so manual entry remains as backup.");
    }
  }

  function updateDailyGame(gameId: string, updater: (game: DailyGame) => DailyGame) {
    setState((current) => ({
      ...current,
      dailyGames: current.dailyGames.map((game) => (game.id === gameId ? updater(game) : game))
    }));
  }

  function removeDailyGame(gameId: string) {
    setState((current) => ({ ...current, dailyGames: current.dailyGames.filter((game) => game.id !== gameId) }));
    setMessage("Daily game removed.");
  }

  function updateSeries(seriesId: string, updater: (series: Series) => Series) {
    setState((current) => ({
      ...current,
      series: current.series.map((series) => (series.id === seriesId ? updater(series) : series))
    }));
  }

  function resetDemo() {
    const fresh = defaultState();
    setState(fresh);
    setMessage("Demo data restored.");
  }

  function clearAll() {
    setState({ dailyGames: [], series: initialSeries, cupPredictions: { Kristaps: "", Ronalds: "" }, actualCupWinner: "", newGame: { date: "", awayTeam: "", homeTeam: "" }, selectedDate: todayIso() });
    setMessage("Daily games cleared. Bracket placeholders restored.");
  }

  return (
    <main className="shell" id="dashboard">
      <aside className="sidebar">
        <div className="brand"><span className="nhlBadge">NHL</span><div><strong>NHL Iemetiens</strong><small>Prediction league</small></div></div>
        <nav>
          <a href="#dashboard">Dashboard</a>
          <a href="#daily">Daily Predictions</a>
          <a href="#cup-prediction">Cup Prediction</a>
          <a href="#bracket">Playoff Bracket</a>
          <a href="#standings">Standings</a>
          <a href="#rules">Rules</a>
        </nav>
        <div className="upcomingCard"><small>Upcoming games</small>{upcomingGames.length === 0 ? <p>No upcoming games added.</p> : upcomingGames.map((game) => <a key={game.id} href="#daily" onClick={() => setState((current) => ({ ...current, selectedDate: game.date }))}><b>{prettyDate(game.date)}</b><span>{game.awayTeam} at {game.homeTeam}</span></a>)}</div>
        <div className="statusCard"><small>Current leader</small><strong>{leader}</strong><p>{message}</p><p className="cloudStatus">{cloudStatus}</p></div>
      </aside>

      <section className="content">
        <header className="hero">
          <div><p className="eyebrow">Kristaps vs Ronalds</p><h1>NHL Iemetiens</h1><p className="heroText">Shared daily predictions, best player picks, overtime picks and a full editable playoff bracket with automatic online saving for both players.</p></div>
          <div className="heroActions"><button type="button" className="primaryButton" onClick={() => saveToCloud(state, true)}>Save now</button><button type="button" className="secondaryButton" onClick={() => loadFromCloud(true)}>Load latest</button><button type="button" className="secondaryButton" onClick={resetDemo}>Restore demo</button><button type="button" className="ghostButton" onClick={clearAll}>Clear daily games</button></div>
        </header>

        <section className="scoreGrid" aria-label="Scoreboard">
          {totals.map((item) => <article className="scoreCard" key={item.predictor}><span>{item.predictor}</span><strong>{item.total}</strong><p>Daily: {item.daily} · Bracket: {item.bracket} · Cup: {item.cup}</p></article>)}
          <article className="scoreCard leader"><span>Leader</span><strong>{leader}</strong><p>Scores update automatically</p></article>
        </section>

        <section className="panel" id="daily">
          <div className="sectionHeader"><div><p className="eyebrow">Daily predictions</p><h2>Add and score daily games</h2><p className="muted">Switch between dates like an NHL scores page. Today’s games are highlighted automatically.</p></div></div>
          <div className="scheduleImportBar">
            <label>Schedule date<input type="date" value={state.selectedDate} onChange={(e) => setState((current) => ({ ...current, selectedDate: e.target.value }))} /></label>
            <button className="secondaryButton importButton" type="button" onClick={importNhlSchedule}>Import NHL games</button>
            <button className="primaryButton importButton" type="button" onClick={updateNhlResults}>Update results</button>
            <p>Import games before they start, then use Update results after games finish. Best player is auto-calculated by goals + assists.</p>
          </div>
          <form className="addGameForm" onSubmit={addDailyGame}>
            <label>Date<input type="date" value={state.newGame.date} onChange={(e) => setNewGame("date", e.target.value)} /></label>
            <label>Away team full name<input value={state.newGame.awayTeam} placeholder="e.g. Edmonton Oilers" onChange={(e) => setNewGame("awayTeam", e.target.value)} /></label>
            <label>Home team full name<input value={state.newGame.homeTeam} placeholder="e.g. Florida Panthers" onChange={(e) => setNewGame("homeTeam", e.target.value)} /></label>
            <button className="primaryButton" type="submit">+ Add daily game</button>
          </form>

          <div className="dateSwitcher" aria-label="Daily game dates">
            {dates.map((date) => {
              const count = state.dailyGames.filter((game) => game.date === date).length;
              return (
                <button key={date} type="button" className={date === state.selectedDate ? "active" : ""} onClick={() => setState((current) => ({ ...current, selectedDate: date }))}>
                  <span>{isToday(date) ? "Today" : prettyDate(date)}</span>
                  <small>{count} game{count === 1 ? "" : "s"}</small>
                </button>
              );
            })}
          </div>

          <div className="dailyGrid">
            {selectedDateGames.length === 0 ? <p className="emptyState">No games entered for {isToday(state.selectedDate) ? "today" : prettyDate(state.selectedDate)}. Add a game above and it will appear on this date.</p> : selectedDateGames.map((game) => <DailyGameCard key={game.id} game={game} updateDailyGame={updateDailyGame} removeDailyGame={removeDailyGame} />)}
          </div>
        </section>

        <section className="panel cupPanel" id="cup-prediction">
          <div className="sectionHeader"><div><p className="eyebrow">Stanley Cup prediction</p><h2>Who wins the Cup?</h2><p className="muted">Correct Stanley Cup champion prediction gives 10 points.</p></div></div>
          <CupPredictionBar options={cupTeamOptions} cupPredictions={state.cupPredictions} actualCupWinner={state.actualCupWinner} setCupPredictions={(cupPredictions) => setState((current) => ({ ...current, cupPredictions }))} setActualCupWinner={(actualCupWinner) => setState((current) => ({ ...current, actualCupWinner }))} />
        </section>

        <section className="panel bracketPanel" id="bracket">
          <div className="sectionHeader bracketHeader">
            <div><p className="eyebrow">Playoff bracket</p><h2>Connected bracket predictions</h2><p className="muted">Type first-round teams directly in the bracket. Later rounds use dropdowns so you select the teams that qualify. This version is more compact and avoids a separate setup table.</p></div>
          </div>
          <CleanBracket series={state.series} updateSeries={updateSeries} />
        </section>

        <section className="panel" id="standings">
          <div className="sectionHeader"><div><p className="eyebrow">Standings</p><h2>Points breakdown</h2></div></div>
          <Standings totals={totals} dailyGames={state.dailyGames} series={state.series} />
        </section>

        <section className="panel" id="rules">
          <div className="sectionHeader"><div><p className="eyebrow">Rules</p><h2>Scoring system</h2></div></div>
          <div className="rulesGrid">
            <div><strong>Daily game outcome</strong><span>1 point</span><small>Away win, home win or overtime</small></div>
            <div><strong>Best player in daily game</strong><span>1 point</span><small>Exact player name match</small></div>
            <div><strong>Playoff series winner</strong><span>2 points</span><small>Correct advancing team</small></div>
            <div><strong>Correct number of games</strong><span>1 point</span><small>4, 5, 6 or 7 games</small></div>
            <div><strong>Stanley Cup champion</strong><span>10 points</span><small>Correct Cup winner prediction</small></div>
          </div>
        </section>
      </section>
    </main>
  );
}

function DailyGameCard({ game, updateDailyGame, removeDailyGame }: { game: DailyGame; updateDailyGame: (id: string, updater: (game: DailyGame) => DailyGame) => void; removeDailyGame: (id: string) => void }) {
  return (
    <article className={`dailyCard ${isToday(game.date) ? "todayGame" : ""}`}>
      <div className="dailyTop">
        <div><span className="dateBadge">{isToday(game.date) ? "Today" : prettyDate(game.date)}</span><h3>{game.awayTeam} <em>at</em> {game.homeTeam}</h3></div>
        <button type="button" className="dangerButton" onClick={() => removeDailyGame(game.id)}>Remove</button>
      </div>
      {(game.awayScore !== null && game.awayScore !== undefined && game.homeScore !== null && game.homeScore !== undefined) || game.gameState ? <div className="autoResultPill"><strong>{game.awayScore ?? "-"} : {game.homeScore ?? "-"}</strong><span>{game.gameState || "NHL result"}</span>{game.nhlGameId ? <small>NHL game ID: {game.nhlGameId}</small> : null}</div> : null}

      <div className="gameEditBox">
        <label>Date<input type="date" value={game.date} onChange={(e) => updateDailyGame(game.id, (current) => ({ ...current, date: e.target.value }))} /></label>
        <label>Away team<input value={game.awayTeam} onChange={(e) => updateDailyGame(game.id, (current) => ({ ...current, awayTeam: e.target.value }))} /></label>
        <label>Home team<input value={game.homeTeam} onChange={(e) => updateDailyGame(game.id, (current) => ({ ...current, homeTeam: e.target.value }))} /></label>
      </div>

      <div className="actualBox">
        <label>Actual game outcome<select value={game.actualOutcome} onChange={(e) => updateDailyGame(game.id, (current) => ({ ...current, actualOutcome: e.target.value as Outcome }))}><option value="">Not set</option><option value="Away">{game.awayTeam} win</option><option value="Home">{game.homeTeam} win</option><option value="OT">Game goes to overtime</option></select></label>
        <label>Actual best player<input value={game.actualBestPlayer} placeholder="e.g. T.Thompson" onChange={(e) => updateDailyGame(game.id, (current) => ({ ...current, actualBestPlayer: e.target.value }))} /></label>
      </div>

      <div className="predictionRows">
        {PREDICTORS.map((predictor) => {
          const pick = game.predictions[predictor];
          const points = dailyBreakdown(game, predictor);
          return (
            <div className="predictionRow" key={predictor}>
              <strong>{predictor}</strong>
              <label>Outcome prediction<select value={pick.outcome} onChange={(e) => updateDailyGame(game.id, (current) => ({ ...current, predictions: { ...current.predictions, [predictor]: { ...current.predictions[predictor], outcome: e.target.value as Outcome } } }))}><option value="">Choose</option><option value="Away">{game.awayTeam} win</option><option value="Home">{game.homeTeam} win</option><option value="OT">Game goes to overtime</option></select></label>
              <label>Best player prediction<input value={pick.bestPlayer} placeholder="e.g. T.Thompson" onChange={(e) => updateDailyGame(game.id, (current) => ({ ...current, predictions: { ...current.predictions, [predictor]: { ...current.predictions[predictor], bestPlayer: e.target.value } } }))} /></label>
              <div className="points"><b>{points.total}</b><span>{points.outcome} outcome · {points.player} player</span></div>
            </div>
          );
        })}
      </div>

      <p className="summary">Actual: <strong>{outcomeLabel(game, game.actualOutcome)}</strong>{game.actualBestPlayer ? <> · Best player: <strong>{game.actualBestPlayer}</strong></> : null}</p>
    </article>
  );
}

function BracketSetupTable({ series, updateSeries }: { series: Series[]; updateSeries: (id: string, updater: (series: Series) => Series) => void }) {
  const setupSeries = [...series].sort((a, b) => `${a.conference}-${a.round}-${a.slot}`.localeCompare(`${b.conference}-${b.round}-${b.slot}`));
  return (
    <div className="setupTableWrap">
      <table className="setupTable">
        <thead><tr><th>Section</th><th>Series</th><th>Team 1 / qualifier</th><th>Team 2 / qualifier</th></tr></thead>
        <tbody>
          {setupSeries.map((item) => {
            const options = qualifierOptions(series, item);
            const editableFirstRound = item.round === "First Round";
            return (
              <tr key={item.id}>
                <td>{item.conference}</td>
                <td>{item.round} {item.slot}</td>
                <td>{editableFirstRound ? <input value={item.teamA} onChange={(e) => updateSeries(item.id, (current) => ({ ...current, teamA: e.target.value }))} /> : <select value={item.teamA} onChange={(e) => updateSeries(item.id, (current) => ({ ...current, teamA: e.target.value }))}><option value="">Select qualifier</option>{options.map((team) => <option key={team} value={team}>{team}</option>)}</select>}</td>
                <td>{editableFirstRound ? <input value={item.teamB} onChange={(e) => updateSeries(item.id, (current) => ({ ...current, teamB: e.target.value }))} /> : <select value={item.teamB} onChange={(e) => updateSeries(item.id, (current) => ({ ...current, teamB: e.target.value }))}><option value="">Select qualifier</option>{options.map((team) => <option key={team} value={team}>{team}</option>)}</select>}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function CleanBracket({ series, updateSeries }: { series: Series[]; updateSeries: (id: string, updater: (series: Series) => Series) => void }) {
  const west1 = byRound(series, "West", "First Round");
  const west2 = byRound(series, "West", "Second Round");
  const westFinal = byRound(series, "West", "Conference Final");
  const cup = byRound(series, "Final", "Stanley Cup Final");
  const eastFinal = byRound(series, "East", "Conference Final");
  const east2 = byRound(series, "East", "Second Round");
  const east1 = byRound(series, "East", "First Round");

  return (
    <div className="bracketScroll">
      <div className="bracketCanvas connected">
        <BracketColumn title="West First Round" allSeries={series} items={west1} updateSeries={updateSeries} />
        <BracketColumn title="West Second Round" allSeries={series} items={west2} updateSeries={updateSeries} level="round2" />
        <BracketColumn title="West Final" allSeries={series} items={westFinal} updateSeries={updateSeries} level="final" />
        <BracketColumn title="Stanley Cup Final" allSeries={series} items={cup} updateSeries={updateSeries} level="cup" />
        <BracketColumn title="East Final" allSeries={series} items={eastFinal} updateSeries={updateSeries} level="final" />
        <BracketColumn title="East Second Round" allSeries={series} items={east2} updateSeries={updateSeries} level="round2" />
        <BracketColumn title="East First Round" allSeries={series} items={east1} updateSeries={updateSeries} />
      </div>
    </div>
  );
}

function BracketColumn({ title, allSeries, items, updateSeries, level }: { title: string; allSeries: Series[]; items: Series[]; updateSeries: (id: string, updater: (series: Series) => Series) => void; level?: "round2" | "final" | "cup" }) {
  return <div className={`bracketColumn ${level || "round1"}`}><h3>{title}</h3>{items.map((item) => <SeriesCard key={item.id} allSeries={allSeries} item={item} updateSeries={updateSeries} />)}</div>;
}

function SeriesCard({ allSeries, item, updateSeries }: { allSeries: Series[]; item: Series; updateSeries: (id: string, updater: (series: Series) => Series) => void }) {
  const teams = seriesTeams(item);
  const options = qualifierOptions(allSeries, item);
  const firstRound = item.round === "First Round";
  return (
    <article className="seriesCard">
      <div className="seriesTeams">
        {firstRound ? <input value={item.teamA} aria-label="Team one" onChange={(e) => updateSeries(item.id, (current) => ({ ...current, teamA: e.target.value }))} /> : <select value={item.teamA} aria-label="Team one qualifier" onChange={(e) => updateSeries(item.id, (current) => ({ ...current, teamA: e.target.value }))}><option value="">Select qualifier</option>{options.map((team) => <option key={team} value={team}>{team}</option>)}</select>}
        {firstRound ? <input value={item.teamB} aria-label="Team two" onChange={(e) => updateSeries(item.id, (current) => ({ ...current, teamB: e.target.value }))} /> : <select value={item.teamB} aria-label="Team two qualifier" onChange={(e) => updateSeries(item.id, (current) => ({ ...current, teamB: e.target.value }))}><option value="">Select qualifier</option>{options.map((team) => <option key={team} value={team}>{team}</option>)}</select>}
      </div>

      <div className="seriesActual">
        <label>Actual winner<select value={item.actualWinner} onChange={(e) => updateSeries(item.id, (current) => ({ ...current, actualWinner: e.target.value }))}><option value="">Not set</option>{teams.map((team) => <option key={team} value={team}>{team}</option>)}</select></label>
        <label>Games<select value={item.actualGames} onChange={(e) => updateSeries(item.id, (current) => ({ ...current, actualGames: e.target.value }))}><option value="">-</option>{[4, 5, 6, 7].map((n) => <option key={n} value={String(n)}>{n}</option>)}</select></label>
      </div>

      <div className="predictorPicks">
        {PREDICTORS.map((predictor) => {
          const pick = item.predictions[predictor];
          const points = seriesBreakdown(item, predictor);
          return (
            <div className="bracketPick" key={predictor}>
              <strong>{predictor}</strong>
              <label>Winner<select value={pick.winner} onChange={(e) => updateSeries(item.id, (current) => ({ ...current, predictions: { ...current.predictions, [predictor]: { ...current.predictions[predictor], winner: e.target.value } } }))}><option value="">Choose</option>{teams.map((team) => <option key={team} value={team}>{team}</option>)}</select></label>
              <label>Games<select value={pick.games} onChange={(e) => updateSeries(item.id, (current) => ({ ...current, predictions: { ...current.predictions, [predictor]: { ...current.predictions[predictor], games: e.target.value } } }))}><option value="">-</option>{[4, 5, 6, 7].map((n) => <option key={n} value={String(n)}>{n}</option>)}</select></label>
              <span className="miniPoints">{points.total}/3</span>
            </div>
          );
        })}
      </div>
    </article>
  );
}


function CupPredictionBar({
  options,
  cupPredictions,
  actualCupWinner,
  setCupPredictions,
  setActualCupWinner
}: {
  options: string[];
  cupPredictions: Record<Predictor, string>;
  actualCupWinner: string;
  setCupPredictions: (value: Record<Predictor, string>) => void;
  setActualCupWinner: (value: string) => void;
}) {
  const allOptions = uniqueTeams([...options, actualCupWinner, ...Object.values(cupPredictions)]);
  return (
    <div className="cupPredictionBar">
      {PREDICTORS.map((predictor) => {
        const correct = actualCupWinner && cupPredictions[predictor] === actualCupWinner;
        return (
          <div className={`cupPick ${correct ? "correct" : ""}`} key={predictor}>
            <strong>{predictor}</strong>
            <label>Predicted champion<select value={cupPredictions[predictor]} onChange={(e) => setCupPredictions({ ...cupPredictions, [predictor]: e.target.value })}><option value="">Choose Cup winner</option>{allOptions.map((team) => <option key={team} value={team}>{team}</option>)}</select></label>
            <span>{correct ? "+10 pts" : actualCupWinner ? "0 pts" : "Pending"}</span>
          </div>
        );
      })}
      <div className="cupPick actual">
        <strong>Actual</strong>
        <label>Stanley Cup winner<select value={actualCupWinner} onChange={(e) => setActualCupWinner(e.target.value)}><option value="">Not decided</option>{allOptions.map((team) => <option key={team} value={team}>{team}</option>)}</select></label>
        <span>10 point bonus</span>
      </div>
    </div>
  );
}

function Standings({ totals, dailyGames, series }: { totals: { predictor: Predictor; daily: number; bracket: number; cup: number; total: number }[]; dailyGames: DailyGame[]; series: Series[] }) {
  return (
    <div className="standingsGrid">
      {totals.map((item) => (
        <article className="standingCard" key={item.predictor}>
          <h3>{item.predictor}</h3>
          <strong>{item.total} pts</strong>
          <p>Daily predictions: {item.daily} pts</p>
          <p>Playoff bracket: {item.bracket} pts</p><p>Stanley Cup bonus: {item.cup} pts</p>
        </article>
      ))}
      <article className="standingCard details"><h3>Game count</h3><strong>{dailyGames.length}</strong><p>Daily games entered</p><p>{series.length} playoff series in bracket</p></article>
    </div>
  );
}
