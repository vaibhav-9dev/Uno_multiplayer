import React, { useState, useEffect, useMemo } from 'react';
import {
  ClientGameState,
  Card,
  ActiveColor,
  CardColor,
  CardValue,
  TableTheme,
  ActionEffectBanner,
} from '../types/uno.ts';
import { socketClient } from '../services/socket.ts';
import { soundService } from '../services/sound.ts';
import { CardView } from './CardView.tsx';
import { OpponentSeat } from './OpponentSeat.tsx';
import { ColorPickerModal } from './ColorPickerModal.tsx';
import { ChallengeModal } from './ChallengeModal.tsx';
import { ScoreboardModal } from './ScoreboardModal.tsx';
import { HowToPlayModal } from './HowToPlayModal.tsx';
import { VoiceChatBar } from './VoiceChatBar.tsx';
import {
  Volume2,
  VolumeX,
  HelpCircle,
  LogOut,
  Copy,
  Check,
  RotateCw,
  RotateCcw,
  Flame,
  AlertCircle,
  Play,
  Pause,
  Clock,
  Users,
  MessageSquare,
  ChevronDown,
  ChevronUp,
  AlertTriangle,
  StopCircle,
  FastForward,
  Home,
  Send,
  ArrowUpDown,
  Palette,
  Layers,
  Zap,
} from 'lucide-react';

interface GameTableProps {
  gameState: ClientGameState;
  onLeaveRoom: () => void;
}

interface ChatEntry {
  id: string;
  playerName: string;
  avatar: string;
  message?: string;
  emote?: string;
  timestamp: number;
}

const COLOR_BORDER_MAP: Record<ActiveColor, string> = {
  red: 'border-red-500',
  blue: 'border-blue-500',
  green: 'border-emerald-500',
  yellow: 'border-amber-400',
};

const COLOR_BG_MAP: Record<ActiveColor, string> = {
  red: 'bg-red-600 text-white',
  blue: 'bg-blue-600 text-white',
  green: 'bg-emerald-600 text-white',
  yellow: 'bg-amber-400 text-black',
};

const THEME_CONFIG: Record<TableTheme, { label: string; className: string; swatch: string }> = {
  emerald: { label: 'EMERALD FELT', className: 'felt-emerald', swatch: 'bg-emerald-700' },
  carbon: { label: 'CARBON', className: 'felt-carbon', swatch: 'bg-neutral-800' },
  crimson: { label: 'CRIMSON', className: 'felt-crimson', swatch: 'bg-rose-900' },
  navy: { label: 'NAVY FELT', className: 'felt-navy', swatch: 'bg-blue-900' },
};

const THEME_ORDER: TableTheme[] = ['emerald', 'carbon', 'crimson', 'navy'];

const COLOR_SORT_ORDER: Record<CardColor, number> = {
  red: 0,
  blue: 1,
  green: 2,
  yellow: 3,
  wild: 4,
};

const VALUE_SORT_ORDER: Record<CardValue, number> = {
  '0': 0,
  '1': 1,
  '2': 2,
  '3': 3,
  '4': 4,
  '5': 5,
  '6': 6,
  '7': 7,
  '8': 8,
  '9': 9,
  skip: 10,
  reverse: 11,
  draw2: 12,
  wild: 13,
  wild4: 14,
};

export const GameTable: React.FC<GameTableProps> = ({ gameState, onLeaveRoom }) => {
  const [isMuted, setIsMuted] = useState(soundService.getMuted());
  const [showHowToPlay, setShowHowToPlay] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [pendingWildCard, setPendingWildCard] = useState<Card | null>(null);
  const [showDrawer, setShowDrawer] = useState(false);
  const [drawerTab, setDrawerTab] = useState<'chat' | 'events'>('chat');
  const [chatHistory, setChatHistory] = useState<ChatEntry[]>([]);
  const [unreadChatCount, setUnreadChatCount] = useState(0);
  const [showAbortConfirm, setShowAbortConfirm] = useState(false);
  const [unoAlertText, setUnoAlertText] = useState<string | null>(null);
  const [recentChatReaction, setRecentChatReaction] = useState<{ name: string; text: string } | null>(null);
  const [chatInputText, setChatInputText] = useState('');
  const [dropSeconds, setDropSeconds] = useState(0);
  const [turnSecondsRemaining, setTurnSecondsRemaining] = useState(180);
  const [sortHand, setSortHand] = useState<boolean>(() => localStorage.getItem('uno_sort_hand') !== 'false');
  const [tableTheme, setTableTheme] = useState<TableTheme>(() => {
    const saved = localStorage.getItem('uno_table_theme') as TableTheme | null;
    return saved && THEME_CONFIG[saved] ? saved : 'emerald';
  });
  const [visibleEffect, setVisibleEffect] = useState<ActionEffectBanner | null>(null);

  const isMyTurn = gameState.activePlayerId === gameState.myPlayerId;
  const isHost = gameState.hostId === gameState.myPlayerId;
  const me = gameState.players.find((p) => p.id === gameState.myPlayerId);
  const pendingPenalty = gameState.pendingDrawPenalty || 0;

  const opponents = gameState.players
    .map((p, idx) => ({ player: p, originalIndex: idx }))
    .filter((item) => item.player.id !== gameState.myPlayerId);

  // Sorted or deal-order hand
  const displayedHand = useMemo(() => {
    if (!sortHand) return gameState.myHand;
    return [...gameState.myHand].sort((a, b) => {
      const colorDiff = COLOR_SORT_ORDER[a.color] - COLOR_SORT_ORDER[b.color];
      if (colorDiff !== 0) return colorDiff;
      return VALUE_SORT_ORDER[a.value] - VALUE_SORT_ORDER[b.value];
    });
  }, [gameState.myHand, sortHand]);

  // Helper to check if a card is playable
  const checkCardPlayable = (card: Card): boolean => {
    if (!isMyTurn || gameState.isPaused || gameState.activeChallenge) return false;
    if (!gameState.topDiscard || !gameState.activeColor) return false;
    if (pendingPenalty > 0) {
      return card.value === 'draw2';
    }
    return (
      card.color === 'wild' ||
      card.color === gameState.activeColor ||
      card.value === gameState.topDiscard.value
    );
  };

  const playableCount = useMemo(() => {
    if (!isMyTurn || gameState.isPaused) return 0;
    return displayedHand.filter((c) => checkCardPlayable(c)).length;
  }, [displayedHand, isMyTurn, gameState.isPaused, gameState.topDiscard, gameState.activeColor, pendingPenalty, gameState.activeChallenge]);

  // Display center action stamp cleanly for 2 seconds whenever a new action happens
  useEffect(() => {
    if (!gameState.lastActionEffect) return;
    setVisibleEffect(gameState.lastActionEffect);
    const timer = setTimeout(() => {
      setVisibleEffect((current) => (current?.id === gameState.lastActionEffect?.id ? null : current));
    }, 1850);
    return () => clearTimeout(timer);
  }, [gameState.lastActionEffect?.id]);

  // Timer for disconnected player
  useEffect(() => {
    if (!gameState.disconnectedPlayer) {
      setDropSeconds(0);
      return;
    }
    const interval = setInterval(() => {
      const elapsed = Math.floor((Date.now() - gameState.disconnectedPlayer!.disconnectedAt) / 1000);
      setDropSeconds(elapsed);
    }, 1000);
    return () => clearInterval(interval);
  }, [gameState.disconnectedPlayer]);

  // Turn timer countdown
  useEffect(() => {
    if (gameState.status !== 'in_progress' || gameState.isPaused) return;

    const updateTimer = () => {
      const elapsed = Date.now() - (gameState.turnStartedAt || Date.now());
      const remaining = Math.max(0, Math.ceil((gameState.turnTimeoutMs - elapsed) / 1000));
      setTurnSecondsRemaining(remaining);
    };

    updateTimer();
    const interval = setInterval(updateTimer, 1000);
    return () => clearInterval(interval);
  }, [gameState.status, gameState.isPaused, gameState.turnStartedAt, gameState.turnTimeoutMs, gameState.activePlayerId]);

  // Keyboard shortcuts (D = Draw, U = UNO!, M = Mute)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      const key = e.key.toLowerCase();
      if (key === 'd' && gameState.status === 'in_progress' && isMyTurn && !gameState.isPaused && !gameState.activeChallenge) {
        e.preventDefault();
        socketClient.drawCard();
      } else if (key === 'u' && gameState.status === 'in_progress' && me && me.cardCount <= 2) {
        e.preventDefault();
        soundService.play('click');
        socketClient.callUno();
      } else if (key === 'm') {
        e.preventDefault();
        setIsMuted(soundService.toggleMute());
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [gameState.status, isMyTurn, gameState.isPaused, gameState.activeChallenge, me]);

  const handleCycleTheme = () => {
    soundService.play('click');
    const idx = THEME_ORDER.indexOf(tableTheme);
    const next = THEME_ORDER[(idx + 1) % THEME_ORDER.length];
    setTableTheme(next);
    localStorage.setItem('uno_table_theme', next);
  };

  const handleToggleSort = () => {
    soundService.play('click');
    const next = !sortHand;
    setSortHand(next);
    localStorage.setItem('uno_sort_hand', String(next));
  };

  const handleCopyRoom = () => {
    soundService.play('click');
    const shareUrl = `${window.location.origin}?room=${gameState.roomCode}`;
    navigator.clipboard.writeText(shareUrl);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2000);
  };

  const handleToggleMute = () => {
    const muted = soundService.toggleMute();
    setIsMuted(muted);
  };

  // Real-time UNO alerts & chat stream
  useEffect(() => {
    const socket = socketClient.socket;
    const handleUnoAlert = (data: { playerName: string }) => {
      setUnoAlertText(`${data.playerName.toUpperCase()} SHOUTED UNO!`);
      setTimeout(() => setUnoAlertText(null), 3200);
    };

    const handleChat = (data: { playerName: string; avatar?: string; message?: string; emote?: string; timestamp?: number }) => {
      const text = data.emote || data.message || '';
      if (text) {
        setRecentChatReaction({ name: data.playerName, text });
        setTimeout(() => setRecentChatReaction(null), 3200);
        setChatHistory((prev) => [
          ...prev.slice(-49),
          {
            id: `${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
            playerName: data.playerName,
            avatar: data.avatar || 'fox',
            message: data.message,
            emote: data.emote,
            timestamp: data.timestamp || Date.now(),
          },
        ]);
        setUnreadChatCount((c) => (showDrawer && drawerTab === 'chat' ? 0 : c + 1));
      }
    };

    socket.on('game:uno-alert', handleUnoAlert);
    socket.on('game:chat-message', handleChat);

    return () => {
      socket.off('game:uno-alert', handleUnoAlert);
      socket.off('game:chat-message', handleChat);
    };
  }, [showDrawer, drawerTab]);

  const handleCardClick = (card: Card) => {
    if (!isMyTurn || gameState.isPaused || gameState.activeChallenge) return;
    if (card.color === 'wild') {
      soundService.play('click');
      setPendingWildCard(card);
    } else {
      socketClient.playCard(card.id);
    }
  };

  const handleSelectColor = (color: ActiveColor) => {
    if (!pendingWildCard) return;
    socketClient.playCard(pendingWildCard.id, color);
    setPendingWildCard(null);
  };

  const handleDrawCard = () => {
    if (!isMyTurn || gameState.isPaused || gameState.activeChallenge) return;
    socketClient.drawCard();
  };

  const handleSendEmote = (emote: string) => {
    soundService.play('click');
    socketClient.sendChat(undefined, emote);
  };

  const handleSendQuickPhrase = (phrase: string) => {
    soundService.play('click');
    socketClient.sendChat(phrase);
  };

  const handleConfirmAbort = () => {
    setShowAbortConfirm(false);
    soundService.play('click');
    socketClient.abortMatch('Match was aborted by player request.');
  };

  const renderOpponents = () => {
    if (opponents.length === 1) {
      return (
        <div className="flex justify-center w-full">
          <OpponentSeat
            player={opponents[0].player}
            isActiveTurn={gameState.activePlayerId === opponents[0].player.id}
            isHost={gameState.hostId === opponents[0].player.id}
            position="top"
          />
        </div>
      );
    }

    if (opponents.length === 2) {
      return (
        <div className="flex justify-between items-center w-full px-3 md:px-12">
          <OpponentSeat
            player={opponents[0].player}
            isActiveTurn={gameState.activePlayerId === opponents[0].player.id}
            isHost={gameState.hostId === opponents[0].player.id}
            position="left"
          />
          <OpponentSeat
            player={opponents[1].player}
            isActiveTurn={gameState.activePlayerId === opponents[1].player.id}
            isHost={gameState.hostId === opponents[1].player.id}
            position="right"
          />
        </div>
      );
    }

    if (opponents.length === 3) {
      return (
        <div className="grid grid-cols-3 items-center w-full px-2 md:px-8">
          <OpponentSeat
            player={opponents[0].player}
            isActiveTurn={gameState.activePlayerId === opponents[0].player.id}
            isHost={gameState.hostId === opponents[0].player.id}
            position="left"
          />
          <OpponentSeat
            player={opponents[1].player}
            isActiveTurn={gameState.activePlayerId === opponents[1].player.id}
            isHost={gameState.hostId === opponents[1].player.id}
            position="top"
          />
          <OpponentSeat
            player={opponents[2].player}
            isActiveTurn={gameState.activePlayerId === opponents[2].player.id}
            isHost={gameState.hostId === opponents[2].player.id}
            position="right"
          />
        </div>
      );
    }

    return null;
  };

  const activeTheme = THEME_CONFIG[tableTheme];

  return (
    <div className={`relative min-h-screen w-full ${activeTheme.className} text-white flex flex-col justify-between overflow-x-hidden select-none`}>
      {/* Top Architectural Header */}
      <header className="relative z-20 flex items-center justify-between px-3 md:px-6 py-2.5 bg-neutral-950/95 border-b-2 border-neutral-800 shadow-[0_2px_0px_#000]">
        {/* Left: Room Code & Rules Summary */}
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1.5 px-2.5 py-1 bg-neutral-900 border-2 border-neutral-700 shadow-[2px_2px_0px_#000]">
            <span className="font-mono text-[11px] text-neutral-400 font-bold uppercase">ROOM</span>
            <span className="font-mono text-sm font-black text-amber-400 tracking-wider tabular-nums">
              {gameState.roomCode}
            </span>
            <button
              onClick={handleCopyRoom}
              className="p-0.5 text-neutral-400 hover:text-white transition"
              title="Copy Invite Link"
            >
              {copiedCode ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
            </button>
          </div>

          <div className="hidden lg:flex items-center gap-2 font-mono text-[11px] text-neutral-400 tabular-nums">
            <span>{gameState.settings.isSingleRound ? '1 ROUND' : `${gameState.settings.targetScore} PTS`}</span>
            {gameState.settings.stackDraw2 && (
              <>
                <span>·</span>
                <span className="text-amber-400 font-bold">STACK +2</span>
              </>
            )}
            <span>·</span>
            <span>{gameState.settings.turnTimeoutSec || 180}S CLOCK</span>
          </div>
        </div>

        {/* Center: Turn Direction Plaque */}
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1.5 px-3 py-1 bg-neutral-900 border-2 border-neutral-700 font-mono text-xs font-bold text-neutral-200 shadow-[2px_2px_0px_#000]">
            {gameState.turnDirection === 1 ? (
              <>
                <RotateCw className="w-3.5 h-3.5 text-amber-400" />
                <span className="hidden md:inline uppercase">CLOCKWISE</span>
              </>
            ) : (
              <>
                <RotateCcw className="w-3.5 h-3.5 text-blue-400" />
                <span className="hidden md:inline uppercase">COUNTER-CW</span>
              </>
            )}
          </div>
        </div>

        {/* Right Controls */}
        <div className="flex items-center gap-1.5 md:gap-2">
          <VoiceChatBar roomCode={gameState.roomCode} />

          {/* Table Felt Switcher */}
          <button
            onClick={handleCycleTheme}
            className="hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 bg-neutral-900 hover:bg-neutral-800 border-2 border-neutral-700 text-neutral-300 hover:text-white font-mono text-[10px] font-bold uppercase shadow-[2px_2px_0px_#000] transition"
            title={`Table Theme: ${activeTheme.label} (click to switch)`}
          >
            <span className={`w-2.5 h-2.5 border border-white/70 ${activeTheme.swatch}`} />
            <Palette className="w-3.5 h-3.5 text-neutral-400" />
          </button>

          <button
            onClick={handleToggleMute}
            className="p-2 bg-neutral-900 hover:bg-neutral-800 border-2 border-neutral-700 text-neutral-300 hover:text-white shadow-[2px_2px_0px_#000] active:translate-x-[1px] active:translate-y-[1px] transition"
            title={isMuted ? 'Unmute Sound Effects (M)' : 'Mute Sound Effects (M)'}
          >
            {isMuted ? <VolumeX className="w-4 h-4 text-rose-400" /> : <Volume2 className="w-4 h-4" />}
          </button>

          {gameState.status === 'in_progress' && (
            <button
              onClick={() => {
                soundService.play('click');
                if (gameState.isPaused) {
                  socketClient.resumeMatch();
                } else {
                  socketClient.pauseMatch();
                }
              }}
              className={`px-2.5 py-1.5 border-2 font-mono text-xs font-bold uppercase transition flex items-center gap-1 shadow-[2px_2px_0px_#000] active:translate-x-[1px] active:translate-y-[1px] ${
                gameState.isPaused
                  ? 'bg-emerald-500 hover:bg-emerald-400 text-black border-black'
                  : 'bg-neutral-900 hover:bg-neutral-800 border-neutral-700 text-neutral-300 hover:text-white'
              }`}
              title={gameState.isPaused ? 'Resume Match' : 'Pause Match'}
            >
              {gameState.isPaused ? (
                <>
                  <Play className="w-3 h-3 fill-current" />
                  <span>RESUME</span>
                </>
              ) : (
                <>
                  <Pause className="w-3 h-3" />
                  <span className="hidden sm:inline">PAUSE</span>
                </>
              )}
            </button>
          )}

          <button
            onClick={() => {
              soundService.play('click');
              setShowHowToPlay(true);
            }}
            className="p-2 bg-neutral-900 hover:bg-neutral-800 border-2 border-neutral-700 text-neutral-300 hover:text-white shadow-[2px_2px_0px_#000] transition"
            title="Rules & How to Play"
          >
            <HelpCircle className="w-4 h-4 text-amber-400" />
          </button>

          {(gameState.status === 'in_progress' || gameState.status === 'round_over') && (
            <button
              onClick={() => {
                soundService.play('click');
                setShowAbortConfirm(true);
              }}
              className="px-2.5 py-1.5 bg-neutral-950 hover:bg-rose-950/60 border-2 border-rose-700 text-rose-300 hover:text-white transition flex items-center gap-1 font-mono text-xs font-bold uppercase shadow-[2px_2px_0px_#000]"
              title="Abort Match"
            >
              <StopCircle className="w-3.5 h-3.5 text-rose-400" />
              <span className="hidden sm:inline">ABORT</span>
            </button>
          )}

          <button
            onClick={() => {
              soundService.play('click');
              onLeaveRoom();
            }}
            className="p-2 bg-neutral-950 hover:bg-neutral-800 border-2 border-neutral-700 text-neutral-300 hover:text-white shadow-[2px_2px_0px_#000] transition"
            title="Leave Room"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Score Race Progress Strip (Multi-Round Active Matches) */}
      {gameState.status === 'in_progress' && !gameState.settings.isSingleRound && (
        <div className="relative z-10 w-full bg-neutral-950/85 border-b border-neutral-800/90 px-3 md:px-6 py-1.5 flex items-center justify-center gap-4 overflow-x-auto no-scrollbar">
          {gameState.players.map((p) => {
            const pct = Math.min(100, Math.round((p.totalScore / gameState.settings.targetScore) * 100));
            const isActive = p.id === gameState.activePlayerId;
            return (
              <div key={p.id} className="flex items-center gap-2 min-w-[110px] max-w-[170px] shrink-0">
                <span className={`font-mono text-[10px] font-bold truncate ${isActive ? 'text-amber-400' : 'text-neutral-300'}`}>
                  {p.name}
                </span>
                <div className="flex-1 h-1.5 bg-neutral-800 border border-neutral-700 overflow-hidden">
                  <div
                    className={`h-full transition-all duration-300 ${isActive ? 'bg-amber-400' : 'bg-emerald-500'}`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <span className="font-mono text-[10px] font-bold text-neutral-400 tabular-nums">
                  {p.totalScore}
                </span>
              </div>
            );
          })}
        </div>
      )}

      {/* Disconnected Player Alert Banner */}
      {gameState.disconnectedPlayer && gameState.status === 'in_progress' && (
        <div className="relative z-30 w-full bg-amber-400 text-black px-4 py-2 border-b-2 border-black font-mono font-bold text-xs md:text-sm shadow-[0_3px_0px_#000] flex flex-wrap items-center justify-between gap-3 animate-fadeIn">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-black shrink-0" />
            <span>
              <strong>{gameState.disconnectedPlayer.name.toUpperCase()}</strong> lost connection ({dropSeconds}s ago). Waiting for reconnection...
            </span>
          </div>

          <div className="flex items-center gap-2">
            {gameState.disconnectedPlayer.isTurnPlayer && (
              <button
                onClick={() => {
                  soundService.play('click');
                  socketClient.skipTurn();
                }}
                className="px-3 py-1 bg-black text-amber-300 hover:bg-neutral-800 text-xs font-mono font-black uppercase transition flex items-center gap-1 shadow-[2px_2px_0px_#000]"
              >
                <FastForward className="w-3.5 h-3.5" />
                SKIP TURN
              </button>
            )}

            <button
              onClick={() => {
                soundService.play('click');
                setShowAbortConfirm(true);
              }}
              className="px-3 py-1 bg-red-950 text-white hover:bg-red-900 text-xs font-mono font-black uppercase transition flex items-center gap-1 shadow-[2px_2px_0px_#000] border border-black"
            >
              <StopCircle className="w-3.5 h-3.5" />
              ABORT MATCH
            </button>
          </div>
        </div>
      )}

      {/* Only One Active Player Left Alert Banner */}
      {gameState.onlyOnePlayerLeft && gameState.status === 'in_progress' && (
        <div className="relative z-30 w-full bg-rose-600 text-white px-4 py-2 border-b-2 border-black font-mono font-bold text-xs md:text-sm shadow-[0_3px_0px_#000] flex flex-wrap items-center justify-between gap-3 animate-fadeIn">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-yellow-300 shrink-0" />
            <span>All opponents disconnected. You can wait or end the match.</span>
          </div>

          <button
            onClick={() => {
              soundService.play('click');
              socketClient.abortMatch('Match ended: Only 1 active player remained.');
            }}
            className="px-3 py-1 bg-black text-white hover:bg-neutral-900 font-mono font-black text-xs uppercase transition border border-white shadow-[2px_2px_0px_#000] flex items-center gap-1.5"
          >
            <StopCircle className="w-3.5 h-3.5" />
            <span>EXIT & ABORT</span>
          </button>
        </div>
      )}

      {/* Floating Big UNO Alert Notification */}
      {unoAlertText && (
        <div className="fixed top-16 left-1/2 -translate-x-1/2 z-50 animate-cardSnap pointer-events-none">
          <div className="px-5 py-2 bg-red-600 text-white font-display font-black text-xl tracking-wider border-2 border-amber-300 shadow-[5px_5px_0px_#000] flex items-center gap-2">
            <Flame className="w-5 h-5 text-amber-300 fill-current" />
            {unoAlertText}
          </div>
        </div>
      )}

      {/* Floating Reaction Emote / Phrase Bubble */}
      {recentChatReaction && (
        <div className="fixed top-28 left-1/2 -translate-x-1/2 z-40 animate-fadeIn pointer-events-none">
          <div className="px-3.5 py-1.5 bg-neutral-950 border-2 border-neutral-600 shadow-[4px_4px_0px_#000] flex items-center gap-2">
            <span className="font-mono text-xs font-bold text-amber-400">{recentChatReaction.name}:</span>
            <span className="text-sm font-bold text-white">{recentChatReaction.text}</span>
          </div>
        </div>
      )}

      {/* MAIN GAME TABLE / WAITING ROOM */}
      {gameState.status === 'waiting' ? (
        <div className="relative z-10 flex-1 flex flex-col items-center justify-center p-4 max-w-xl mx-auto w-full text-center">
          <div className="w-full bg-neutral-900/95 border-2 border-neutral-700 p-6 md:p-8 shadow-[6px_6px_0px_#000]">
            <div className="inline-flex p-3 bg-emerald-950 border-2 border-emerald-500 mb-3 text-emerald-400 shadow-[2px_2px_0px_#000]">
              <Users className="w-7 h-7" />
            </div>

            <h2 className="font-display text-3xl font-black text-white uppercase tracking-wide mb-1">
              WAITING FOR PLAYERS
            </h2>
            <p className="font-mono text-[11px] text-neutral-400 mb-5 uppercase tracking-wide">
              {gameState.settings.isSingleRound ? 'Single Round' : `First to ${gameState.settings.targetScore} PTS`}
              {' · '}
              {gameState.settings.stackDraw2 ? 'Stackable +2 ON' : 'Classic Rules'}
              {' · '}
              {gameState.settings.turnTimeoutSec || 180}s Turn Clock
            </p>

            {/* Room Code Card */}
            <div
              onClick={handleCopyRoom}
              className="cursor-pointer flex items-center justify-between p-3.5 bg-neutral-950 border-2 border-neutral-800 hover:border-amber-400 transition mb-5 shadow-[3px_3px_0px_#000]"
            >
              <div className="text-left font-mono">
                <span className="text-[10px] text-neutral-500 block uppercase font-bold">INVITE ROOM CODE</span>
                <span className="text-2xl font-black text-amber-400 tracking-widest tabular-nums">
                  {gameState.roomCode}
                </span>
              </div>
              <div className="flex items-center gap-1.5 px-3 py-1.5 bg-neutral-800 hover:bg-amber-400 hover:text-black text-neutral-200 border border-neutral-700 font-mono text-xs font-bold uppercase transition">
                {copiedCode ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedCode ? 'COPIED!' : 'COPY LINK'}</span>
              </div>
            </div>

            {/* Player Seats List */}
            <div className="space-y-2 mb-6 text-left">
              <span className="font-mono text-xs font-bold text-neutral-400 uppercase tracking-wider block mb-1">
                SEATS ({gameState.players.length}/{gameState.settings.maxPlayers})
              </span>
              {gameState.players.map((p) => {
                const isPlayerHost = p.id === gameState.hostId;
                const isCurrentMe = p.id === gameState.myPlayerId;
                return (
                  <div
                    key={p.id}
                    className={`flex items-center justify-between p-2.5 border-2 font-mono transition ${
                      isCurrentMe
                        ? 'bg-neutral-950 border-amber-400 shadow-[2px_2px_0px_#000]'
                        : 'bg-neutral-950 border-neutral-800'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <span className="text-xl">
                        {p.avatar === 'bear'
                          ? '🐻'
                          : p.avatar === 'panda'
                          ? '🐼'
                          : p.avatar === 'lion'
                          ? '🦁'
                          : p.avatar === 'tiger'
                          ? '🐯'
                          : p.avatar === 'rabbit'
                          ? '🐰'
                          : p.avatar === 'dragon'
                          ? '🐲'
                          : p.avatar === 'spark'
                          ? '⚡'
                          : '🦊'}
                      </span>
                      <div>
                        <div className="font-bold text-xs md:text-sm text-white flex items-center gap-1.5">
                          {p.name}
                          {isCurrentMe && (
                            <span className="text-[9px] px-1 bg-neutral-800 text-neutral-300 border border-neutral-700">
                              YOU
                            </span>
                          )}
                          {isPlayerHost && (
                            <span className="text-[9px] px-1 bg-amber-400 text-black font-black uppercase">
                              HOST
                            </span>
                          )}
                        </div>
                        <div className="text-[10px] text-neutral-500">
                          {p.isConnected ? 'ONLINE' : 'OFFLINE'}
                        </div>
                      </div>
                    </div>

                    <div>
                      {p.isReady ? (
                        <span className="font-mono text-[10px] px-2 py-0.5 bg-emerald-950 text-emerald-400 border border-emerald-600 font-bold uppercase flex items-center gap-1">
                          <Check className="w-3 h-3" />
                          READY
                        </span>
                      ) : (
                        <span className="font-mono text-[10px] px-2 py-0.5 bg-neutral-900 text-neutral-500 border border-neutral-800 uppercase">
                          WAITING
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Host Start Game OR Guest Ready Toggle */}
            {isHost ? (
              <button
                disabled={gameState.players.length < 2}
                onClick={() => {
                  soundService.play('click');
                  socketClient.startGame();
                }}
                className={`w-full py-3.5 border-2 font-mono font-black text-xs md:text-sm uppercase tracking-wider shadow-[4px_4px_0px_#000] active:translate-x-[2px] active:translate-y-[2px] active:shadow-none transition flex items-center justify-center gap-2 ${
                  gameState.players.length >= 2
                    ? 'bg-emerald-500 hover:bg-emerald-400 border-black text-black'
                    : 'bg-neutral-800 text-neutral-500 border-neutral-700 cursor-not-allowed'
                }`}
              >
                <Play className="w-4 h-4 fill-current" />
                {gameState.players.length >= 2
                  ? 'START UNO MATCH'
                  : 'NEED AT LEAST 2 PLAYERS TO START'}
              </button>
            ) : (
              <div className="space-y-2.5">
                <button
                  onClick={() => {
                    soundService.play('click');
                    socketClient.setReady(!me?.isReady);
                  }}
                  className={`w-full py-3 border-2 font-mono font-black text-xs uppercase tracking-wider shadow-[4px_4px_0px_#000] active:translate-x-[2px] active:translate-y-[2px] active:shadow-none transition flex items-center justify-center gap-2 ${
                    me?.isReady
                      ? 'bg-neutral-800 hover:bg-neutral-700 border-neutral-600 text-neutral-200'
                      : 'bg-amber-400 hover:bg-amber-300 border-black text-black'
                  }`}
                >
                  <Check className="w-4 h-4" />
                  <span>{me?.isReady ? 'READY! (CLICK TO CANCEL)' : 'MARK AS READY'}</span>
                </button>
                <div className="py-2 px-4 bg-neutral-950 border border-neutral-800 text-[11px] font-mono text-neutral-400">
                  Waiting for host to start the match...
                </div>
              </div>
            )}
          </div>
        </div>
      ) : (
        /* ================= ACTIVE GAME TABLE ================= */
        <div className="relative z-10 flex-1 flex flex-col justify-between py-2 px-2 md:px-6">
          {/* Opponents Section */}
          <div className="w-full pt-1 pb-2">{renderOpponents()}</div>

          {/* Center Table Play Arena */}
          <div className="relative flex flex-col items-center justify-center my-auto py-3">
            {/* Active Turn Banner + Turn Countdown Timer */}
            <div className="mb-4 flex flex-wrap items-center justify-center gap-2">
              <div
                className={`px-3.5 py-1 border-2 font-mono text-xs font-black uppercase tracking-wider shadow-[3px_3px_0px_#000] flex items-center gap-2 transition-colors ${
                  isMyTurn
                    ? 'bg-amber-400 text-black border-black shadow-[4px_4px_0px_#b45309]'
                    : 'bg-neutral-950 text-neutral-200 border-neutral-700'
                }`}
              >
                {isMyTurn ? (
                  <>
                    <Zap className="w-3.5 h-3.5 text-red-600 fill-current" />
                    <span>YOUR TURN</span>
                  </>
                ) : (
                  <span>
                    {gameState.players.find((p) => p.id === gameState.activePlayerId)?.name.toUpperCase() || 'PLAYER'}'S TURN
                  </span>
                )}
              </div>

              {gameState.status === 'in_progress' && (
                <div
                  className={`px-2.5 py-1 border-2 text-xs font-mono font-bold tabular-nums flex items-center gap-1.5 shadow-[2px_2px_0px_#000] ${
                    turnSecondsRemaining <= 15
                      ? 'bg-rose-950 border-rose-500 text-rose-300'
                      : 'bg-neutral-950 border-neutral-700 text-neutral-300'
                  }`}
                  title="Turn clock"
                >
                  <Clock className={`w-3 h-3 ${turnSecondsRemaining <= 15 ? 'text-rose-400' : 'text-amber-400'}`} />
                  <span>
                    {Math.floor(turnSecondsRemaining / 60)}:{String(turnSecondsRemaining % 60).padStart(2, '0')}
                  </span>
                </div>
              )}

              {/* Active +2 Stack Penalty Badge */}
              {pendingPenalty > 0 && (
                <div className="px-3 py-1 bg-red-600 border-2 border-amber-300 text-white font-mono text-xs font-black uppercase shadow-[3px_3px_0px_#000] flex items-center gap-1.5">
                  <Layers className="w-3.5 h-3.5 text-amber-300" />
                  <span>STACK PENALTY: +{pendingPenalty}</span>
                </div>
              )}
            </div>

            {/* Action Effect Stamp Popup */}
            {visibleEffect && (
              <div
                key={visibleEffect.id}
                className="absolute -top-6 left-1/2 -translate-x-1/2 z-30 pointer-events-none animate-impactStamp"
              >
                <div className="px-4 py-1.5 bg-neutral-950 border-2 border-amber-400 shadow-[4px_4px_0px_#000] text-center whitespace-nowrap">
                  <div className="font-display font-black text-lg tracking-wider text-amber-400 leading-none">
                    {visibleEffect.label}
                  </div>
                  {visibleEffect.sublabel && (
                    <div className="font-mono text-[10px] text-neutral-200 mt-0.5">{visibleEffect.sublabel}</div>
                  )}
                </div>
              </div>
            )}

            {/* Center Architectural Table Frame around Draw & Discard Piles */}
            <div className="relative px-6 py-5 md:px-10 md:py-6 bg-black/35 border-2 border-neutral-700/80 shadow-[6px_6px_0px_rgba(0,0,0,0.85)]">
              <div className="flex items-center justify-center gap-6 md:gap-10">
                {/* Draw Pile */}
                <div className="flex flex-col items-center">
                  <button
                    type="button"
                    onClick={isMyTurn && !gameState.isPaused ? handleDrawCard : undefined}
                    disabled={!isMyTurn || gameState.isPaused}
                    className={`relative transition-transform duration-150 focus:outline-none ${
                      isMyTurn && !gameState.isPaused
                        ? 'cursor-pointer hover:-translate-y-1 active:translate-y-0.5'
                        : 'cursor-not-allowed opacity-85'
                    }`}
                    title={
                      pendingPenalty > 0
                        ? `Draw +${pendingPenalty} stacked penalty cards`
                        : isMyTurn
                        ? 'Draw 1 Card (Shortcut: D)'
                        : 'Draw Pile'
                    }
                  >
                    <div className="absolute top-1 left-1 w-20 md:w-24 h-28 md:h-36 bg-neutral-900 border-2 border-neutral-700 -z-10" />
                    <div className="absolute top-2 left-2 w-20 md:w-24 h-28 md:h-36 bg-neutral-950 border-2 border-neutral-800 -z-20" />

                    <CardView
                      isFaceDown
                      size="lg"
                      className={
                        isMyTurn && playableCount === 0 && !gameState.pendingDrawnCard
                          ? 'ring-2 ring-amber-400 ring-offset-2 ring-offset-neutral-950 shadow-[4px_4px_0px_#000]'
                          : 'shadow-[4px_4px_0px_#000]'
                      }
                    />

                    <div
                      className={`absolute -bottom-3 left-1/2 -translate-x-1/2 px-2 py-0.5 border-2 text-[10px] font-mono font-bold whitespace-nowrap shadow-[2px_2px_0px_#000] tabular-nums ${
                        isMyTurn && pendingPenalty > 0
                          ? 'bg-red-600 border-amber-300 text-white'
                          : isMyTurn && playableCount === 0 && !gameState.pendingDrawnCard
                          ? 'bg-amber-400 border-black text-black'
                          : 'bg-neutral-950 border-neutral-700 text-neutral-200'
                      }`}
                    >
                      {isMyTurn && pendingPenalty > 0
                        ? `TAKE +${pendingPenalty}`
                        : isMyTurn && playableCount === 0 && !gameState.pendingDrawnCard
                        ? '+1 DRAW'
                        : `${gameState.drawPileCount} LEFT`}
                    </div>
                  </button>
                </div>

                {/* Active Color & Discard Pile */}
                <div className="flex flex-col items-center">
                  <div className="relative">
                    <div
                      className={`absolute -inset-2 border-2 ${
                        gameState.activeColor ? COLOR_BORDER_MAP[gameState.activeColor] : 'border-neutral-600'
                      } pointer-events-none`}
                    />

                    {gameState.topDiscard ? (
                      <div key={`${gameState.topDiscard.id}_${gameState.discardPileCount}`} className="animate-cardSnap">
                        <CardView card={gameState.topDiscard} size="lg" className="shadow-[4px_4px_0px_#000]" />
                      </div>
                    ) : (
                      <div className="w-24 h-36 border-2 border-dashed border-neutral-700 flex items-center justify-center text-xs font-mono text-neutral-500">
                        DISCARD
                      </div>
                    )}

                    {gameState.activeColor && (
                      <div
                        className={`absolute -bottom-3 left-1/2 -translate-x-1/2 px-2.5 py-0.5 ${
                          COLOR_BG_MAP[gameState.activeColor]
                        } font-mono text-[10px] font-black uppercase tracking-wider border-2 border-black whitespace-nowrap shadow-[2px_2px_0px_#000]`}
                      >
                        {gameState.activeColor}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Interactive Turn Action Prompt / Drawn Card Options */}
            {isMyTurn && !gameState.isPaused && gameState.pendingDrawnCard && (
              <div className="mt-5 p-3 bg-neutral-950 border-2 border-amber-400 shadow-[4px_4px_0px_#000] flex flex-col sm:flex-row items-center gap-3 animate-fadeIn">
                <span className="font-mono text-xs font-bold text-white uppercase">
                  DRAWN CARD IS PLAYABLE:
                </span>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => {
                      if (gameState.pendingDrawnCard?.color === 'wild') {
                        setPendingWildCard(gameState.pendingDrawnCard);
                      } else {
                        socketClient.playCard(gameState.pendingDrawnCard!.id);
                      }
                    }}
                    className="px-3.5 py-1.5 bg-emerald-500 hover:bg-emerald-400 border-2 border-black text-black font-mono font-black text-xs uppercase shadow-[2px_2px_0px_#000] active:translate-x-[1px] active:translate-y-[1px] transition"
                  >
                    PLAY NOW
                  </button>
                  <button
                    onClick={() => socketClient.passTurn()}
                    className="px-3.5 py-1.5 bg-neutral-900 hover:bg-neutral-800 border-2 border-neutral-700 text-neutral-300 font-mono font-bold text-xs uppercase shadow-[2px_2px_0px_#000] active:translate-x-[1px] active:translate-y-[1px] transition"
                  >
                    KEEP & PASS
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Bottom Player Hand Area */}
          <div className="relative z-20 w-full flex flex-col items-center pb-2">
            {/* Toolbar: Catch UNO / Quick Chat & Emotes / Sort & UNO Button */}
            <div className="flex flex-wrap items-center justify-between gap-2 w-full max-w-5xl px-2 mb-2">
              {/* Left: Catch UNO or Quick Reaction Bar */}
              <div className="flex flex-wrap items-center gap-1.5">
                {gameState.canCatchUnoTarget ? (
                  <button
                    onClick={() => {
                      soundService.play('click');
                      socketClient.catchUno();
                    }}
                    className="px-4 py-2 bg-red-600 hover:bg-red-500 text-white font-mono font-black text-xs uppercase tracking-wider border-2 border-amber-300 shadow-[4px_4px_0px_#000] flex items-center gap-1.5"
                    title={`Catch ${gameState.canCatchUnoTarget.targetPlayerName} for not calling UNO!`}
                  >
                    <AlertCircle className="w-4 h-4 text-amber-300" />
                    CATCH UNO! ({gameState.canCatchUnoTarget.targetPlayerName.toUpperCase()})
                  </button>
                ) : (
                  <>
                    <div className="flex items-center gap-0.5 bg-neutral-950 p-1 border-2 border-neutral-700 shadow-[2px_2px_0px_#000]">
                      {['🔥', '😱', '😂', 'GG'].map((emoji) => (
                        <button
                          key={emoji}
                          onClick={() => handleSendEmote(emoji)}
                          className="px-1.5 h-6 flex items-center justify-center hover:bg-neutral-800 text-xs font-mono font-bold transition"
                          title={`Send ${emoji}`}
                        >
                          {emoji}
                        </button>
                      ))}
                      <button
                        onClick={() => handleSendQuickPhrase('Nice play!')}
                        className="hidden md:flex px-2 h-6 items-center justify-center hover:bg-neutral-800 text-[10px] font-mono font-bold text-neutral-300 border-l border-neutral-800"
                      >
                        Nice!
                      </button>
                    </div>

                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (chatInputText.trim()) {
                          soundService.play('click');
                          socketClient.sendChat(chatInputText.trim());
                          setChatInputText('');
                        }
                      }}
                      className="hidden sm:flex items-center gap-1 bg-neutral-950 px-2 py-1 border-2 border-neutral-700 shadow-[2px_2px_0px_#000]"
                    >
                      <input
                        type="text"
                        value={chatInputText}
                        onChange={(e) => setChatInputText(e.target.value)}
                        placeholder="Quick chat..."
                        maxLength={60}
                        className="bg-transparent text-xs font-mono text-white placeholder-neutral-500 focus:outline-none w-24 md:w-32"
                      />
                      <button
                        type="submit"
                        disabled={!chatInputText.trim()}
                        className="p-0.5 text-amber-400 hover:text-white disabled:opacity-30 disabled:cursor-not-allowed transition"
                        title="Send Message"
                      >
                        <Send className="w-3.5 h-3.5" />
                      </button>
                    </form>
                  </>
                )}
              </div>

              {/* Right: Sort Hand & Official UNO Button */}
              <div className="flex items-center gap-2 ml-auto">
                <button
                  onClick={handleToggleSort}
                  className={`px-2.5 py-2 border-2 font-mono text-[11px] font-bold uppercase flex items-center gap-1.5 shadow-[2px_2px_0px_#000] active:translate-x-[1px] active:translate-y-[1px] transition ${
                    sortHand
                      ? 'bg-neutral-800 border-amber-400/80 text-amber-300'
                      : 'bg-neutral-950 border-neutral-700 text-neutral-400 hover:text-white'
                  }`}
                  title="Toggle Color & Rank Card Sorting"
                >
                  <ArrowUpDown className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">{sortHand ? 'SORTED' : 'SORT'}</span>
                </button>

                <button
                  onClick={() => {
                    soundService.play('click');
                    socketClient.callUno();
                  }}
                  className={`px-4 py-2 font-display font-black text-base tracking-wider uppercase shadow-[4px_4px_0px_#000] active:translate-x-[2px] active:translate-y-[2px] active:shadow-none transition-colors flex items-center gap-1.5 border-2 ${
                    me && (me.cardCount === 1 || me.cardCount === 2)
                      ? 'bg-red-600 hover:bg-red-500 text-white border-amber-300 ring-2 ring-red-500'
                      : 'bg-neutral-950 hover:bg-neutral-800 text-neutral-300 border-neutral-700'
                  }`}
                  title="Shout UNO when down to 1 or 2 cards (Shortcut: U)"
                >
                  <Flame className="w-4 h-4 text-amber-300 fill-current" />
                  <span>UNO!</span>
                  {me?.calledUno && <Check className="w-3.5 h-3.5 text-emerald-400" />}
                </button>
              </div>
            </div>

            {/* Hand Cards Fan Spread */}
            <div className="w-full flex justify-center overflow-x-auto py-3 px-4 no-scrollbar">
              <div className="inline-flex items-end justify-center min-w-max pb-2 pt-3">
                {displayedHand.length === 0 ? (
                  <div className="font-mono text-xs text-neutral-400 italic">No cards in hand.</div>
                ) : (
                  displayedHand.map((card, index) => {
                    const isPlayable = checkCardPlayable(card);
                    const total = displayedHand.length;
                    const spreadAngle = total > 1 ? Math.min(2.8, 24 / total) : 0;
                    const angle = (index - (total - 1) / 2) * spreadAngle;
                    const translateY = Math.abs(index - (total - 1) / 2) * 1.5;

                    return (
                      <div
                        key={card.id}
                        className="-ml-3 sm:-ml-4 first:ml-0 transition-transform duration-150"
                        style={{
                          transform: `translateY(${translateY}px) rotate(${angle}deg)`,
                          zIndex: index,
                        }}
                      >
                        <CardView
                          card={card}
                          size="md"
                          isPlayable={isPlayable}
                          dimUnplayable={isMyTurn && !gameState.isPaused && !isPlayable}
                          disabled={!isMyTurn || gameState.isPaused}
                          onClick={() => handleCardClick(card)}
                        />
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            {/* Player Status Strip */}
            <div className="flex flex-wrap items-center justify-center gap-2.5 font-mono text-[11px] text-neutral-400 mt-0.5 bg-neutral-950/95 border-2 border-neutral-800 px-3 py-1 tabular-nums shadow-[2px_2px_0px_#000]">
              <span className="font-bold text-white">
                HAND <strong className="text-amber-400">{gameState.myHand.length}</strong>
              </span>
              {isMyTurn && !gameState.isPaused && (
                <>
                  <span>·</span>
                  <span className={playableCount > 0 ? 'text-emerald-400 font-bold' : 'text-amber-400 font-bold'}>
                    {playableCount > 0
                      ? `${playableCount} PLAYABLE`
                      : pendingPenalty > 0
                      ? `TAKE +${pendingPenalty}`
                      : 'DRAW CARD'}
                  </span>
                </>
              )}
              <span>·</span>
              <span>
                SCORE <strong className="text-white">{me?.totalScore || 0} PTS</strong>
              </span>
              {me?.calledUno && (
                <>
                  <span>·</span>
                  <span className="text-amber-400 font-bold flex items-center gap-1">
                    <Flame className="w-3 h-3 text-red-500 fill-current" /> UNO ACTIVE
                  </span>
                </>
              )}
              <span className="hidden lg:inline text-neutral-600">· [D] DRAW · [U] UNO</span>
            </div>
          </div>
        </div>
      )}

      {/* Persistent Tabbed Chat & Game Events Drawer */}
      <div className="fixed bottom-2 right-2 z-40">
        <button
          onClick={() => {
            const opening = !showDrawer;
            setShowDrawer(opening);
            if (opening && drawerTab === 'chat') {
              setUnreadChatCount(0);
            }
          }}
          className="flex items-center gap-1.5 px-3 py-1.5 bg-neutral-950 hover:bg-neutral-900 border-2 border-neutral-700 font-mono text-xs font-bold text-neutral-200 shadow-[3px_3px_0px_#000] transition uppercase"
        >
          <MessageSquare className="w-3.5 h-3.5 text-amber-400" />
          <span>FEED</span>
          {unreadChatCount > 0 && !showDrawer && (
            <span className="px-1 bg-amber-400 text-black text-[10px] font-black tabular-nums">
              {unreadChatCount}
            </span>
          )}
          {showDrawer ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
        </button>

        {showDrawer && (
          <div className="absolute bottom-10 right-0 w-80 md:w-96 bg-neutral-950 border-2 border-neutral-700 shadow-[5px_5px_0px_#000] flex flex-col max-h-72">
            {/* Tabs */}
            <div className="flex border-b-2 border-neutral-800 bg-neutral-900">
              <button
                onClick={() => {
                  setDrawerTab('chat');
                  setUnreadChatCount(0);
                }}
                className={`flex-1 py-2 font-mono text-[11px] font-bold uppercase transition ${
                  drawerTab === 'chat'
                    ? 'bg-neutral-950 text-amber-400 border-b-2 border-amber-400'
                    : 'text-neutral-400 hover:text-white'
                }`}
              >
                CHAT ({chatHistory.length})
              </button>
              <button
                onClick={() => setDrawerTab('events')}
                className={`flex-1 py-2 font-mono text-[11px] font-bold uppercase transition ${
                  drawerTab === 'events'
                    ? 'bg-neutral-950 text-amber-400 border-b-2 border-amber-400'
                    : 'text-neutral-400 hover:text-white'
                }`}
              >
                GAME LOG ({gameState.logs.length})
              </button>
            </div>

            {/* Content */}
            <div className="p-3 overflow-y-auto space-y-1.5 font-mono text-xs text-neutral-300 flex-1 max-h-56">
              {drawerTab === 'chat' ? (
                chatHistory.length === 0 ? (
                  <div className="text-neutral-500 italic py-4 text-center">
                    No chat messages yet. Say hello!
                  </div>
                ) : (
                  chatHistory.map((item) => (
                    <div key={item.id} className="py-1 border-b border-neutral-900">
                      <span className="text-amber-400 font-bold">{item.playerName}: </span>
                      <span className="text-neutral-200">{item.emote || item.message}</span>
                    </div>
                  ))
                )
              ) : gameState.logs.length === 0 ? (
                <div className="text-neutral-500 italic py-4 text-center">No actions logged yet.</div>
              ) : (
                [...gameState.logs].reverse().map((entry) => (
                  <div
                    key={entry.id}
                    className={`py-0.5 border-b border-neutral-900 ${
                      entry.type === 'challenge'
                        ? 'text-amber-300 font-semibold'
                        : entry.type === 'uno'
                        ? 'text-rose-400 font-bold'
                        : entry.type === 'round_win'
                        ? 'text-emerald-400 font-bold'
                        : entry.type === 'pause' || entry.type === 'resume'
                        ? 'text-blue-300 font-semibold'
                        : entry.type === 'timeout'
                        ? 'text-orange-400 font-bold'
                        : 'text-neutral-300'
                    }`}
                  >
                    {entry.message}
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </div>

      {/* MODALS */}
      {gameState.isPaused && (
        <div className="fixed inset-0 z-45 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 animate-fadeIn">
          <div className="w-full max-w-sm bg-neutral-900 border-2 border-amber-400 p-6 shadow-[6px_6px_0px_#000] text-white text-center">
            <div className="w-12 h-12 bg-amber-400 border border-black text-black mx-auto mb-3 flex items-center justify-center">
              <Pause className="w-6 h-6" />
            </div>
            <h3 className="font-display text-2xl font-black uppercase tracking-wide text-amber-400 mb-1">
              MATCH PAUSED
            </h3>
            <p className="font-mono text-xs text-neutral-300 mb-5">
              Paused by <strong className="text-white">{gameState.pausedBy || 'Player'}</strong>. Turns and card actions are frozen.
            </p>
            <button
              onClick={() => {
                soundService.play('click');
                socketClient.resumeMatch();
              }}
              className="w-full py-3 bg-emerald-500 hover:bg-emerald-400 border-2 border-black text-black font-mono font-black text-xs uppercase tracking-wider shadow-[4px_4px_0px_#000] active:translate-x-[2px] active:translate-y-[2px] active:shadow-none transition flex items-center justify-center gap-2"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>RESUME GAME</span>
            </button>
          </div>
        </div>
      )}

      {showAbortConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-sm p-4 animate-fadeIn">
          <div className="w-full max-w-md bg-neutral-900 border-2 border-rose-600 p-6 shadow-[6px_6px_0px_#000] text-white text-center">
            <div className="w-12 h-12 bg-rose-950 border-2 border-rose-600 text-rose-400 mx-auto mb-3 flex items-center justify-center">
              <StopCircle className="w-6 h-6" />
            </div>
            <h3 className="font-display text-2xl font-black uppercase tracking-wide text-rose-400 mb-1">
              ABORT MATCH?
            </h3>
            <p className="font-mono text-xs text-neutral-300 mb-5">
              Are you sure you want to abort the match? The game will immediately end for all players.
            </p>
            <div className="flex gap-2.5">
              <button
                onClick={() => setShowAbortConfirm(false)}
                className="flex-1 py-2.5 bg-neutral-950 hover:bg-neutral-800 border-2 border-neutral-700 text-neutral-300 font-mono font-bold text-xs uppercase"
              >
                CANCEL
              </button>
              <button
                onClick={handleConfirmAbort}
                className="flex-1 py-2.5 bg-rose-600 hover:bg-rose-500 border-2 border-black text-white font-mono font-black text-xs uppercase tracking-wider shadow-[3px_3px_0px_#000]"
              >
                YES, ABORT
              </button>
            </div>
          </div>
        </div>
      )}

      {gameState.status === 'aborted' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-sm p-4 animate-fadeIn">
          <div className="w-full max-w-md bg-neutral-900 border-2 border-amber-400 p-6 shadow-[6px_6px_0px_#000] text-white text-center">
            <div className="w-12 h-12 bg-amber-400 border border-black text-black mx-auto mb-3 flex items-center justify-center">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <h3 className="font-display text-2xl font-black uppercase tracking-wide text-amber-400 mb-1">
              MATCH ABORTED
            </h3>
            <p className="font-mono text-xs text-neutral-200 mb-1">
              {gameState.abortInfo?.abortedBy ? (
                <>
                  Aborted by <strong className="text-white">{gameState.abortInfo.abortedBy}</strong>
                </>
              ) : (
                'The match was ended early.'
              )}
            </p>
            <p className="font-mono text-xs text-neutral-400 mb-5">
              {gameState.abortInfo?.reason || 'Player disconnected or requested to abort.'}
            </p>
            <button
              onClick={() => {
                soundService.play('click');
                onLeaveRoom();
              }}
              className="w-full py-3 bg-amber-400 hover:bg-amber-300 border-2 border-black text-black font-mono font-black text-xs uppercase tracking-wider shadow-[4px_4px_0px_#000] flex items-center justify-center gap-2"
            >
              <Home className="w-4 h-4" />
              <span>RETURN TO LOBBY</span>
            </button>
          </div>
        </div>
      )}

      <ColorPickerModal
        isOpen={pendingWildCard !== null}
        onSelectColor={handleSelectColor}
        title={pendingWildCard?.value === 'wild4' ? 'WILD +4 COLOR' : 'WILD COLOR'}
      />

      {gameState.activeChallenge && gameState.activeChallenge.targetPlayerId === gameState.myPlayerId && (
        <ChallengeModal
          challenge={gameState.activeChallenge}
          onDecision={(didChallenge) => socketClient.resolveChallenge(didChallenge)}
        />
      )}

      <ScoreboardModal
        gameState={gameState}
        onNextRound={() => socketClient.nextRound()}
        onRestartMatch={() => socketClient.startGame()}
        onLeaveRoom={onLeaveRoom}
      />

      <HowToPlayModal isOpen={showHowToPlay} onClose={() => setShowHowToPlay(false)} />
    </div>
  );
};
