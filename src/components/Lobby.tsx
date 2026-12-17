import React, { useState, useEffect } from 'react';
import { PublicRoomSummary, UserAccountProfile, TableTheme } from '../types/uno.ts';
import { socketClient } from '../services/socket.ts';
import { soundService } from '../services/sound.ts';
import { authService } from '../services/auth.ts';
import { HowToPlayModal } from './HowToPlayModal.tsx';
import { AuthModal } from './AuthModal.tsx';
import { LeaderboardModal } from './LeaderboardModal.tsx';
import {
  Users,
  Play,
  Plus,
  LogIn,
  BookOpen,
  Volume2,
  VolumeX,
  Trophy,
  RefreshCw,
  Flame,
  ArrowRight,
  User,
  Shield,
  Palette,
  Layers,
  Clock,
} from 'lucide-react';

interface LobbyProps {
  onEnterRoom: (roomCode: string) => void;
}

const AVATARS = [
  { id: 'fox', label: 'FOX', emoji: '🦊' },
  { id: 'bear', label: 'BEAR', emoji: '🐻' },
  { id: 'panda', label: 'PANDA', emoji: '🐼' },
  { id: 'lion', label: 'LION', emoji: '🦁' },
  { id: 'tiger', label: 'TIGER', emoji: '🐯' },
  { id: 'rabbit', label: 'RABBIT', emoji: '🐰' },
  { id: 'dragon', label: 'DRAGON', emoji: '🐲' },
  { id: 'spark', label: 'SPARK', emoji: '⚡' },
];

const TABLE_THEMES: { id: TableTheme; label: string; swatch: string }[] = [
  { id: 'emerald', label: 'EMERALD', swatch: 'bg-emerald-700' },
  { id: 'carbon', label: 'CARBON', swatch: 'bg-neutral-800' },
  { id: 'crimson', label: 'CRIMSON', swatch: 'bg-rose-900' },
  { id: 'navy', label: 'NAVY', swatch: 'bg-blue-900' },
];

export const Lobby: React.FC<LobbyProps> = ({ onEnterRoom }) => {
  const [currentUser, setCurrentUser] = useState<UserAccountProfile | null>(authService.getUser());

  const [playerName, setPlayerName] = useState(() => {
    return (
      authService.getUser()?.displayName ||
      authService.getUser()?.username ||
      localStorage.getItem('uno_player_name') ||
      `Player_${Math.floor(100 + Math.random() * 900)}`
    );
  });
  const [playerAvatar, setPlayerAvatar] = useState(() => {
    return authService.getUser()?.avatar || localStorage.getItem('uno_player_avatar') || 'fox';
  });
  const [tableTheme, setTableTheme] = useState<TableTheme>(() => {
    const saved = localStorage.getItem('uno_table_theme') as TableTheme | null;
    return saved && TABLE_THEMES.some((t) => t.id === saved) ? saved : 'emerald';
  });

  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [isCreatingRoom, setIsCreatingRoom] = useState(false);
  const [showHowToPlay, setShowHowToPlay] = useState(false);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [showLeaderboard, setShowLeaderboard] = useState(false);
  const [isMuted, setIsMuted] = useState(soundService.getMuted());
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Create room modal options
  const [maxPlayers, setMaxPlayers] = useState<number>(4);
  const [isSingleRound, setIsSingleRound] = useState<boolean>(false);
  const [targetScore, setTargetScore] = useState<number>(500);
  const [stackDraw2, setStackDraw2] = useState<boolean>(false);
  const [turnTimeoutSec, setTurnTimeoutSec] = useState<number>(60);
  const [isPrivate, setIsPrivate] = useState<boolean>(false);

  // Public waiting rooms
  const [publicRooms, setPublicRooms] = useState<PublicRoomSummary[]>([]);
  const [loadingRooms, setLoadingRooms] = useState(false);

  useEffect(() => {
    return authService.subscribe((user) => {
      setCurrentUser(user);
      if (user) {
        setPlayerName(user.displayName || user.username);
        setPlayerAvatar(user.avatar || 'fox');
      }
    });
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const roomParam = params.get('room');
    if (roomParam) {
      setJoinCodeInput(roomParam.toUpperCase());
    }
  }, []);

  const handleNameChange = (name: string) => {
    setPlayerName(name);
    localStorage.setItem('uno_player_name', name);
  };

  const handleAvatarChange = (avatarId: string) => {
    soundService.play('click');
    setPlayerAvatar(avatarId);
    localStorage.setItem('uno_player_avatar', avatarId);
    if (currentUser) {
      authService.updateProfile({ avatar: avatarId });
    }
  };

  const handleThemeChange = (themeId: TableTheme) => {
    soundService.play('click');
    setTableTheme(themeId);
    localStorage.setItem('uno_table_theme', themeId);
  };

  const handleToggleMute = () => {
    const muted = soundService.toggleMute();
    setIsMuted(muted);
  };

  const fetchPublicRooms = async () => {
    try {
      setLoadingRooms(true);
      const res = await fetch(`${(import.meta as any).env?.VITE_BACKEND_URL || ''}/api/public-rooms`);
      if (res.ok) {
        const data = await res.json();
        setPublicRooms(data.rooms || []);
      }
    } catch {
      // ignore
    } finally {
      setLoadingRooms(false);
    }
  };

  useEffect(() => {
    fetchPublicRooms();
    const interval = setInterval(fetchPublicRooms, 5000);
    return () => clearInterval(interval);
  }, []);

  const handleQuickMatch = async () => {
    if (!playerName.trim()) {
      setErrorMessage('Please enter a display name first.');
      return;
    }
    setErrorMessage(null);
    setIsLoading(true);
    soundService.play('click');

    const res = await socketClient.quickMatch(
      playerName.trim(),
      playerAvatar,
      currentUser?.username
    );
    setIsLoading(false);
    if (res.success && res.roomCode) {
      onEnterRoom(res.roomCode);
    } else {
      setErrorMessage(res.message || 'Could not find or join match.');
    }
  };

  const handleCreateRoomSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!playerName.trim()) {
      setErrorMessage('Please enter a display name.');
      return;
    }
    setErrorMessage(null);
    setIsLoading(true);
    soundService.play('click');

    const res = await socketClient.createRoom(
      playerName.trim(),
      playerAvatar,
      {
        maxPlayers,
        isSingleRound,
        targetScore: isSingleRound ? 1 : targetScore,
        isPrivate,
        stackDraw2,
        turnTimeoutSec,
      },
      currentUser?.username
    );

    setIsLoading(false);
    if (res.success && res.roomCode) {
      setIsCreatingRoom(false);
      onEnterRoom(res.roomCode);
    } else {
      setErrorMessage(res.message || 'Failed to create room.');
    }
  };

  const handleJoinByCode = async (codeToJoin?: string) => {
    const code = (codeToJoin || joinCodeInput).trim().toUpperCase();
    if (!code) {
      setErrorMessage('Please enter a room code.');
      return;
    }
    if (!playerName.trim()) {
      setErrorMessage('Please enter your name.');
      return;
    }
    setErrorMessage(null);
    setIsLoading(true);
    soundService.play('click');

    const res = await socketClient.joinRoom(
      code,
      playerName.trim(),
      playerAvatar,
      currentUser?.username
    );
    setIsLoading(false);
    if (res.success && res.roomCode) {
      onEnterRoom(res.roomCode);
    } else {
      setErrorMessage(res.message || 'Unable to join room. Verify the code.');
    }
  };

  return (
    <div className={`min-h-screen felt-${tableTheme} text-white flex flex-col justify-between select-none`}>
      {/* Top 3-Zone Architectural Navigation */}
      <nav className="flex items-center justify-between px-4 md:px-8 py-3 bg-neutral-950/95 border-b-2 border-neutral-800 shadow-[0_2px_0px_#000]">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 bg-red-600 border-2 border-black flex items-center justify-center shadow-[3px_3px_0px_#000]">
            <span className="font-display font-black italic text-amber-300 text-lg leading-none">
              UNO
            </span>
          </div>
          <div className="flex items-baseline gap-2.5">
            <span className="font-display font-black text-xl md:text-2xl tracking-wider text-white uppercase">
              UNO CLUB
            </span>
            <span className="hidden sm:inline font-mono text-[11px] text-neutral-400 uppercase">
              · Live Multiplayer
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={handleToggleMute}
            className="p-2 bg-neutral-900 hover:bg-neutral-800 border-2 border-neutral-700 text-neutral-300 hover:text-white shadow-[2px_2px_0px_#000] active:translate-x-[1px] active:translate-y-[1px] transition"
            title={isMuted ? 'Unmute' : 'Mute'}
          >
            {isMuted ? <VolumeX className="w-4 h-4 text-rose-400" /> : <Volume2 className="w-4 h-4" />}
          </button>

          <button
            onClick={() => {
              soundService.play('click');
              setShowLeaderboard(true);
            }}
            className="px-3 py-1.5 bg-neutral-900 hover:bg-neutral-800 border-2 border-neutral-700 text-neutral-200 hover:text-white font-mono text-xs font-bold uppercase flex items-center gap-1.5 shadow-[2px_2px_0px_#000] active:translate-x-[1px] active:translate-y-[1px] transition"
          >
            <Trophy className="w-3.5 h-3.5 text-amber-400" />
            <span className="hidden sm:inline">RANKINGS</span>
          </button>

          <button
            onClick={() => {
              soundService.play('click');
              setShowHowToPlay(true);
            }}
            className="px-3 py-1.5 bg-neutral-900 hover:bg-neutral-800 border-2 border-neutral-700 text-neutral-200 hover:text-white font-mono text-xs font-bold uppercase flex items-center gap-1.5 shadow-[2px_2px_0px_#000] active:translate-x-[1px] active:translate-y-[1px] transition"
          >
            <BookOpen className="w-3.5 h-3.5 text-blue-400" />
            <span className="hidden sm:inline">RULES</span>
          </button>

          {currentUser ? (
            <button
              onClick={() => {
                soundService.play('click');
                setShowAuthModal(true);
              }}
              className="px-3 py-1.5 bg-amber-400 hover:bg-amber-300 border-2 border-black text-black font-mono text-xs font-black uppercase flex items-center gap-2 shadow-[2px_2px_0px_#000] active:translate-x-[1px] active:translate-y-[1px] transition"
            >
              <span>{AVATARS.find((a) => a.id === currentUser.avatar)?.emoji || '🦊'}</span>
              <span className="max-w-[90px] truncate">{currentUser.displayName || currentUser.username}</span>
              <span className="bg-black text-amber-400 px-1.5 py-0.5 text-[10px] tabular-nums">
                {currentUser.totalScore} PTS
              </span>
            </button>
          ) : (
            <button
              onClick={() => {
                soundService.play('click');
                setShowAuthModal(true);
              }}
              className="px-3.5 py-1.5 bg-emerald-500 hover:bg-emerald-400 border-2 border-black text-black font-mono text-xs font-black uppercase flex items-center gap-1.5 shadow-[3px_3px_0px_#000] active:translate-x-[1px] active:translate-y-[1px] transition"
            >
              <User className="w-3.5 h-3.5" />
              <span>SIGN IN</span>
            </button>
          )}
        </div>
      </nav>

      {/* Main Content Area */}
      <main className="flex-1 flex flex-col items-center justify-center px-4 py-6 max-w-6xl mx-auto w-full">
        {errorMessage && (
          <div className="w-full max-w-xl mb-5 p-3 bg-rose-950 border-2 border-rose-600 text-rose-200 text-xs font-mono font-bold flex items-center justify-between shadow-[4px_4px_0px_#000] animate-fadeIn">
            <span>ERROR: {errorMessage}</span>
            <button
              onClick={() => setErrorMessage(null)}
              className="text-rose-400 hover:text-white px-1.5 py-0.5 border border-rose-600"
            >
              ✕
            </button>
          </div>
        )}

        {!currentUser && (
          <div className="w-full mb-5 p-3.5 bg-neutral-950/90 border-2 border-amber-500/80 shadow-[4px_4px_0px_#000] flex flex-col sm:flex-row items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 text-xs text-neutral-200">
              <Shield className="w-4 h-4 shrink-0 text-amber-400" />
              <span>
                Sign in or register an account to save match points permanently and climb the global rankings.
              </span>
            </div>
            <button
              onClick={() => {
                soundService.play('click');
                setShowAuthModal(true);
              }}
              className="shrink-0 px-3.5 py-1.5 bg-amber-400 hover:bg-amber-300 border-2 border-black text-black font-mono font-black uppercase text-[11px] shadow-[2px_2px_0px_#000]"
            >
              SIGN IN NOW
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 w-full items-start">
          {/* Left Column: Player Identity, Felt Theme & Quick Match */}
          <div className="lg:col-span-5 space-y-5">
            <div className="bg-neutral-900/95 border-2 border-neutral-700 p-5 shadow-[5px_5px_0px_#000]">
              <div className="flex items-center justify-between border-b-2 border-neutral-800 pb-2.5 mb-4">
                <span className="font-mono text-xs font-black uppercase tracking-wider text-neutral-200">
                  PLAYER PROFILE
                </span>
                <span className={`font-mono text-[10px] font-bold uppercase ${currentUser ? 'text-emerald-400' : 'text-neutral-500'}`}>
                  {currentUser ? 'SAVED ACCOUNT' : 'GUEST SESSION'}
                </span>
              </div>

              <div className="mb-4">
                <label className="block font-mono text-[11px] font-bold uppercase tracking-wider text-neutral-400 mb-1">
                  DISPLAY NAME
                </label>
                <input
                  type="text"
                  maxLength={16}
                  value={playerName}
                  onChange={(e) => handleNameChange(e.target.value)}
                  placeholder="Enter your nickname"
                  className="w-full px-3 py-2 bg-neutral-950 border-2 border-neutral-700 text-white font-mono text-sm font-bold focus:outline-none focus:border-amber-400 transition"
                />
              </div>

              <div className="mb-4">
                <label className="block font-mono text-[11px] font-bold uppercase tracking-wider text-neutral-400 mb-1.5">
                  AVATAR BADGE
                </label>
                <div className="grid grid-cols-4 gap-1.5">
                  {AVATARS.map((av) => (
                    <button
                      key={av.id}
                      type="button"
                      onClick={() => handleAvatarChange(av.id)}
                      className={`p-2 border-2 flex flex-col items-center justify-center transition ${
                        playerAvatar === av.id
                          ? 'bg-amber-400/20 border-amber-400 text-white shadow-[2px_2px_0px_#000]'
                          : 'bg-neutral-950 border-neutral-800 hover:border-neutral-600 text-neutral-400'
                      }`}
                    >
                      <span className="text-xl">{av.emoji}</span>
                      <span className="font-mono text-[9px] mt-0.5 font-bold">{av.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Table Felt Theme Picker */}
              <div>
                <label className="flex items-center gap-1.5 font-mono text-[11px] font-bold uppercase tracking-wider text-neutral-400 mb-1.5">
                  <Palette className="w-3.5 h-3.5 text-amber-400" />
                  TABLE FELT SURFACE
                </label>
                <div className="grid grid-cols-4 gap-1.5">
                  {TABLE_THEMES.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => handleThemeChange(t.id)}
                      className={`py-1.5 px-1 border-2 flex flex-col items-center gap-1 transition ${
                        tableTheme === t.id
                          ? 'bg-neutral-800 border-amber-400 text-white shadow-[2px_2px_0px_#000]'
                          : 'bg-neutral-950 border-neutral-800 text-neutral-400 hover:border-neutral-600'
                      }`}
                    >
                      <span className={`w-4 h-4 border border-white/60 ${t.swatch}`} />
                      <span className="font-mono text-[9px] font-bold">{t.label}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Quick Play Online CTA */}
            <div className="bg-neutral-900/95 border-2 border-amber-400 p-5 shadow-[5px_5px_0px_#000]">
              <div className="flex items-center gap-2.5 mb-2">
                <div className="p-1.5 bg-amber-400 border border-black text-black">
                  <Flame className="w-5 h-5 fill-current" />
                </div>
                <div>
                  <h3 className="font-display text-2xl font-black uppercase tracking-wide text-white leading-none">
                    QUICK MATCH
                  </h3>
                  <span className="font-mono text-[10px] text-amber-400 uppercase font-bold">
                    INSTANT SEAT · OFFICIAL 108-CARD DECK
                  </span>
                </div>
              </div>

              <p className="text-xs text-neutral-300 mb-4 leading-relaxed">
                Jump directly into an open table with real players, voice chat, and live turn sync.
              </p>

              <button
                disabled={isLoading}
                onClick={handleQuickMatch}
                className="w-full py-3.5 bg-amber-400 hover:bg-amber-300 border-2 border-black text-black font-mono font-black text-sm uppercase tracking-wider shadow-[4px_4px_0px_#000] active:translate-x-[2px] active:translate-y-[2px] active:shadow-none transition flex items-center justify-center gap-2 disabled:opacity-50"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>{isLoading ? 'FINDING SEAT...' : 'PLAY NOW'}</span>
              </button>
            </div>
          </div>

          {/* Right Column: Create Room, Join by Code & Public Tables */}
          <div className="lg:col-span-7 space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <button
                onClick={() => {
                  soundService.play('click');
                  setIsCreatingRoom(true);
                }}
                className="p-5 bg-neutral-900/95 border-2 border-neutral-700 hover:border-emerald-400 text-left shadow-[5px_5px_0px_#000] active:translate-x-[2px] active:translate-y-[2px] active:shadow-none transition group"
              >
                <div className="w-10 h-10 bg-emerald-950 border-2 border-emerald-500 text-emerald-400 flex items-center justify-center mb-3 group-hover:bg-emerald-500 group-hover:text-black transition">
                  <Plus className="w-5 h-5 stroke-[3]" />
                </div>
                <h4 className="font-display text-2xl font-black text-white uppercase tracking-wide mb-1 leading-none">
                  CREATE ROOM
                </h4>
                <p className="text-xs text-neutral-400 leading-relaxed">
                  Customize 2–4 seats, Stackable +2, Blitz turn clocks, and private invite codes.
                </p>
              </button>

              <div className="p-5 bg-neutral-900/95 border-2 border-neutral-700 shadow-[5px_5px_0px_#000] flex flex-col justify-between">
                <div>
                  <div className="w-10 h-10 bg-blue-950 border-2 border-blue-500 text-blue-400 flex items-center justify-center mb-3">
                    <LogIn className="w-5 h-5" />
                  </div>
                  <h4 className="font-display text-2xl font-black text-white uppercase tracking-wide mb-1 leading-none">
                    JOIN BY CODE
                  </h4>
                  <p className="text-xs text-neutral-400 mb-3">
                    Enter the 6-character code shared by your table host.
                  </p>
                </div>

                <div className="flex gap-2">
                  <input
                    type="text"
                    maxLength={6}
                    value={joinCodeInput}
                    onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
                    placeholder="CODE"
                    className="w-28 px-2 py-2 bg-neutral-950 border-2 border-neutral-700 text-center font-mono font-black text-sm text-amber-400 uppercase tracking-widest focus:outline-none focus:border-blue-400"
                  />
                  <button
                    disabled={isLoading || !joinCodeInput.trim()}
                    onClick={() => handleJoinByCode()}
                    className="flex-1 py-2 px-3 bg-blue-600 hover:bg-blue-500 disabled:bg-neutral-800 disabled:text-neutral-600 border-2 border-black text-white font-mono font-black text-xs uppercase tracking-wider shadow-[3px_3px_0px_#000] active:translate-x-[2px] active:translate-y-[2px] active:shadow-none transition"
                  >
                    JOIN
                  </button>
                </div>
              </div>
            </div>

            {/* Public Rooms Browser */}
            <div className="bg-neutral-900/95 border-2 border-neutral-700 p-5 shadow-[5px_5px_0px_#000]">
              <div className="flex items-center justify-between border-b-2 border-neutral-800 pb-2.5 mb-3">
                <div className="flex items-center gap-2">
                  <Users className="w-4 h-4 text-amber-400" />
                  <h4 className="font-mono text-xs font-black text-white uppercase tracking-wider">
                    OPEN PUBLIC TABLES ({publicRooms.length})
                  </h4>
                </div>
                <button
                  onClick={fetchPublicRooms}
                  disabled={loadingRooms}
                  className="p-1.5 border border-neutral-700 bg-neutral-950 hover:bg-neutral-800 text-neutral-400 hover:text-white"
                  title="Refresh Rooms"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loadingRooms ? 'animate-spin' : ''}`} />
                </button>
              </div>

              {publicRooms.length === 0 ? (
                <div className="p-8 text-center bg-neutral-950 border-2 border-neutral-800 text-xs font-mono text-neutral-400">
                  No open public tables right now. Create one or click Play Now.
                </div>
              ) : (
                <div className="space-y-2 max-h-60 overflow-y-auto">
                  {publicRooms.map((room) => (
                    <div
                      key={room.roomCode}
                      className="flex items-center justify-between p-3 bg-neutral-950 border-2 border-neutral-800 hover:border-neutral-600 transition"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-sm text-white">
                            {room.hostName}'s Table
                          </span>
                          <span className="font-mono text-[10px] text-amber-400 font-bold tabular-nums">
                            #{room.roomCode}
                          </span>
                        </div>
                        <div className="font-mono text-[11px] text-neutral-400 flex flex-wrap items-center gap-1.5 mt-0.5 tabular-nums">
                          <span>
                            {room.playerCount}/{room.maxPlayers} SEATS
                          </span>
                          <span>·</span>
                          <span>{room.isSingleRound ? '1 ROUND' : `${room.targetScore} PTS`}</span>
                          {room.stackDraw2 && (
                            <>
                              <span>·</span>
                              <span className="text-amber-400 font-bold">STACK +2</span>
                            </>
                          )}
                          <span>·</span>
                          <span>{room.turnTimeoutSec || 180}S TURN</span>
                        </div>
                      </div>

                      <button
                        onClick={() => handleJoinByCode(room.roomCode)}
                        className="py-1.5 px-3 bg-emerald-500 hover:bg-emerald-400 border-2 border-black text-black font-mono font-black text-xs uppercase flex items-center gap-1 shadow-[2px_2px_0px_#000] active:translate-x-[1px] active:translate-y-[1px] active:shadow-none transition"
                      >
                        <span>JOIN</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </main>

      <footer className="text-center py-3 bg-neutral-950/90 border-t-2 border-neutral-800 font-mono text-[11px] text-neutral-400">
        UNO CLUB · REAL-TIME HUMAN MULTIPLAYER · VOICE &amp; CAREER RANKINGS
      </footer>

      {/* CREATE ROOM MODAL */}
      {isCreatingRoom && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-sm p-4 animate-fadeIn">
          <div className="w-full max-w-md bg-neutral-900 border-2 border-neutral-700 p-6 shadow-[6px_6px_0px_#000] text-white max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b-2 border-neutral-800 pb-3 mb-4">
              <h3 className="font-display text-2xl font-black text-white uppercase tracking-wide">
                HOST NEW UNO TABLE
              </h3>
              <button
                onClick={() => setIsCreatingRoom(false)}
                className="w-6 h-6 border border-neutral-700 bg-neutral-950 hover:bg-rose-900 text-neutral-300 font-mono text-xs"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleCreateRoomSubmit} className="space-y-4">
              {/* Max Players */}
              <div>
                <label className="block font-mono text-xs font-bold uppercase tracking-wider text-neutral-300 mb-1.5">
                  PLAYER CAPACITY
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {[2, 3, 4].map((num) => (
                    <button
                      key={num}
                      type="button"
                      onClick={() => setMaxPlayers(num)}
                      className={`py-2 border-2 font-mono text-xs font-bold uppercase transition ${
                        maxPlayers === num
                          ? 'bg-amber-400 text-black border-black shadow-[2px_2px_0px_#000]'
                          : 'bg-neutral-950 border-neutral-800 text-neutral-400 hover:border-neutral-600'
                      }`}
                    >
                      {num} PLAYERS
                    </button>
                  ))}
                </div>
              </div>

              {/* Match Scoring Mode */}
              <div>
                <label className="block font-mono text-xs font-bold uppercase tracking-wider text-neutral-300 mb-1.5">
                  SCORING FORMAT
                </label>
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setIsSingleRound(false);
                      setTargetScore(500);
                    }}
                    className={`p-2 border-2 text-left font-mono transition ${
                      !isSingleRound && targetScore === 500
                        ? 'bg-amber-400 text-black border-black shadow-[2px_2px_0px_#000]'
                        : 'bg-neutral-950 border-neutral-800 text-neutral-400 hover:border-neutral-600'
                    }`}
                  >
                    <span className="font-bold text-xs block">500 PTS</span>
                    <span className={`text-[10px] ${!isSingleRound && targetScore === 500 ? 'text-black/80' : 'text-neutral-500'}`}>
                      Classic
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setIsSingleRound(false);
                      setTargetScore(200);
                    }}
                    className={`p-2 border-2 text-left font-mono transition ${
                      !isSingleRound && targetScore === 200
                        ? 'bg-amber-400 text-black border-black shadow-[2px_2px_0px_#000]'
                        : 'bg-neutral-950 border-neutral-800 text-neutral-400 hover:border-neutral-600'
                    }`}
                  >
                    <span className="font-bold text-xs block">200 PTS</span>
                    <span className={`text-[10px] ${!isSingleRound && targetScore === 200 ? 'text-black/80' : 'text-neutral-500'}`}>
                      Quick Match
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setIsSingleRound(true)}
                    className={`p-2 border-2 text-left font-mono transition ${
                      isSingleRound
                        ? 'bg-amber-400 text-black border-black shadow-[2px_2px_0px_#000]'
                        : 'bg-neutral-950 border-neutral-800 text-neutral-400 hover:border-neutral-600'
                    }`}
                  >
                    <span className="font-bold text-xs block">1 ROUND</span>
                    <span className={`text-[10px] ${isSingleRound ? 'text-black/80' : 'text-neutral-500'}`}>
                      Instant Win
                    </span>
                  </button>
                </div>
              </div>

              {/* House Rule: Stackable +2 */}
              <div>
                <label className="flex items-center gap-1.5 font-mono text-xs font-bold uppercase tracking-wider text-neutral-300 mb-1.5">
                  <Layers className="w-3.5 h-3.5 text-amber-400" />
                  DRAW TWO (+2) RULE
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setStackDraw2(false)}
                    className={`p-2 border-2 text-left font-mono transition ${
                      !stackDraw2
                        ? 'bg-amber-400 text-black border-black shadow-[2px_2px_0px_#000]'
                        : 'bg-neutral-950 border-neutral-800 text-neutral-400'
                    }`}
                  >
                    <span className="font-bold text-xs block">OFFICIAL</span>
                    <span className={`text-[10px] ${!stackDraw2 ? 'text-black/80' : 'text-neutral-500'}`}>
                      Draw 2 &amp; skip turn
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setStackDraw2(true)}
                    className={`p-2 border-2 text-left font-mono transition ${
                      stackDraw2
                        ? 'bg-amber-400 text-black border-black shadow-[2px_2px_0px_#000]'
                        : 'bg-neutral-950 border-neutral-800 text-neutral-400'
                    }`}
                  >
                    <span className="font-bold text-xs block">STACK +2</span>
                    <span className={`text-[10px] ${stackDraw2 ? 'text-black/80' : 'text-neutral-500'}`}>
                      Chain +2 onto next
                    </span>
                  </button>
                </div>
              </div>

              {/* Turn Clock */}
              <div>
                <label className="flex items-center gap-1.5 font-mono text-xs font-bold uppercase tracking-wider text-neutral-300 mb-1.5">
                  <Clock className="w-3.5 h-3.5 text-amber-400" />
                  TURN CLOCK
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { sec: 30, label: '30S BLITZ' },
                    { sec: 60, label: '60S FAST' },
                    { sec: 180, label: '3M RELAXED' },
                  ].map((opt) => (
                    <button
                      key={opt.sec}
                      type="button"
                      onClick={() => setTurnTimeoutSec(opt.sec)}
                      className={`py-2 border-2 font-mono text-xs font-bold uppercase transition ${
                        turnTimeoutSec === opt.sec
                          ? 'bg-amber-400 text-black border-black shadow-[2px_2px_0px_#000]'
                          : 'bg-neutral-950 border-neutral-800 text-neutral-400 hover:border-neutral-600'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Visibility */}
              <div>
                <label className="block font-mono text-xs font-bold uppercase tracking-wider text-neutral-300 mb-1.5">
                  VISIBILITY
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setIsPrivate(false)}
                    className={`py-2 px-3 border-2 font-mono text-xs font-bold uppercase transition ${
                      !isPrivate
                        ? 'bg-emerald-500 text-black border-black shadow-[2px_2px_0px_#000]'
                        : 'bg-neutral-950 border-neutral-800 text-neutral-400'
                    }`}
                  >
                    PUBLIC TABLE
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsPrivate(true)}
                    className={`py-2 px-3 border-2 font-mono text-xs font-bold uppercase transition ${
                      isPrivate
                        ? 'bg-blue-500 text-white border-black shadow-[2px_2px_0px_#000]'
                        : 'bg-neutral-950 border-neutral-800 text-neutral-400'
                    }`}
                  >
                    PRIVATE (CODE)
                  </button>
                </div>
              </div>

              <div className="pt-2 flex gap-3">
                <button
                  type="button"
                  onClick={() => setIsCreatingRoom(false)}
                  className="flex-1 py-2.5 bg-neutral-950 hover:bg-neutral-800 border-2 border-neutral-700 text-neutral-300 font-mono font-bold text-xs uppercase"
                >
                  CANCEL
                </button>
                <button
                  type="submit"
                  disabled={isLoading}
                  className="flex-1 py-2.5 bg-emerald-500 hover:bg-emerald-400 border-2 border-black text-black font-mono font-black text-xs uppercase tracking-wider shadow-[4px_4px_0px_#000] active:translate-x-[2px] active:translate-y-[2px] active:shadow-none transition"
                >
                  {isLoading ? 'CREATING...' : 'CREATE & HOST'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <AuthModal
        isOpen={showAuthModal}
        onClose={() => setShowAuthModal(false)}
        currentUser={currentUser}
      />

      <LeaderboardModal
        isOpen={showLeaderboard}
        onClose={() => setShowLeaderboard(false)}
        currentUsername={currentUser?.username}
      />

      <HowToPlayModal isOpen={showHowToPlay} onClose={() => setShowHowToPlay(false)} />
    </div>
  );
};
