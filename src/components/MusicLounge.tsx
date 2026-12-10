import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  Download,
  ListMusic,
  Music2,
  Pause,
  Play,
  Radio,
  Repeat,
  Shuffle,
  SkipBack,
  SkipForward,
  Volume2,
} from 'lucide-react';
import {
  fetchMusicLoungeAndTracks,
  fetchSongReleaseAudioUrlCached,
  type LoungeTrackRecord,
  type MusicLoungeRecord,
} from '../services/submissionsService';
import type { ClassroomSettings } from '../utils/classroomSettings';
import { formatSettingLabel } from '../types/song';
import {
  formatList,
  formatSongDisplayName,
  sanitizeDownloadFilename,
} from '../utils/lyricsBuilder';
import { resolveUiTheme, type ClassroomUiTheme } from '../utils/uiThemes';
import { CharacterAvatar, LOUNGE_STAGE_IMAGE } from './CharacterAvatar';
import { SceneIllustration } from './SceneIllustration';
import { SpeakButton } from './SpeakButton';

interface MusicLoungeProps {
  loungeId: string;
  classroomSettings: ClassroomSettings;
  isV2?: boolean;
  uiTheme?: ClassroomUiTheme;
  onExitToStudio: () => void;
}

function formatSeconds(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const whole = Math.floor(sec);
  const mins = Math.floor(whole / 60);
  const rem = whole % 60;
  return `${mins}:${String(rem).padStart(2, '0')}`;
}

export const MusicLounge: React.FC<MusicLoungeProps> = ({
  loungeId,
  classroomSettings,
  isV2 = false,
  uiTheme = 'storybook',
  onExitToStudio,
}) => {
  const theme = resolveUiTheme(uiTheme);
  const [lounge, setLounge] = useState<MusicLoungeRecord | null>(null);
  const [tracks, setTracks] = useState<LoungeTrackRecord[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string>('');

  const [currentIndex, setCurrentIndex] = useState<number>(0);
  const [audioUrl, setAudioUrl] = useState<string>('');
  const [loadingAudio, setLoadingAudio] = useState<boolean>(false);
  const [audioError, setAudioError] = useState<string>('');

  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [autoPlayNext, setAutoPlayNext] = useState<boolean>(true);
  const [shuffleOn, setShuffleOn] = useState<boolean>(false);
  const [loopOne, setLoopOne] = useState<boolean>(false);
  const [showLyricsDrawer, setShowLyricsDrawer] = useState<boolean>(true);

  const [currentTime, setCurrentTime] = useState<number>(0);
  const [duration, setDuration] = useState<number>(0);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const shouldAutoStartRef = useRef<boolean>(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setLoadError('');
    void fetchMusicLoungeAndTracks(loungeId)
      .then((res) => {
        if (cancelled) return;
        if (!res) {
          setLoadError('This Music Lounge link could not be found or has been turned off by the teacher.');
          setLounge(null);
          setTracks([]);
        } else {
          setLounge(res.lounge);
          setTracks(res.tracks);
          setCurrentIndex(0);
        }
      })
      .catch((err) => {
        if (cancelled) return;
        setLoadError(err instanceof Error ? err.message : 'Could not open this Music Lounge.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [loungeId]);

  const activeTrack = tracks[currentIndex] ?? null;
  const lyricsAllowed = lounge ? lounge.showLyrics !== false : true;

  const loadTrackAudio = useCallback(async (track: LoungeTrackRecord, autoPlay: boolean) => {
    setLoadingAudio(true);
    setAudioError('');
    setCurrentTime(0);
    setDuration(0);
    shouldAutoStartRef.current = autoPlay;
    try {
      const url = await fetchSongReleaseAudioUrlCached(
        track.releaseToken,
        track.audioMimeType,
        track.chunkCount
      );
      setAudioUrl(url);
    } catch (err) {
      setAudioError(err instanceof Error ? err.message : 'Could not load audio for this song.');
      setAudioUrl('');
      setIsPlaying(false);
    } finally {
      setLoadingAudio(false);
    }
  }, []);

  useEffect(() => {
    if (!activeTrack) {
      setAudioUrl('');
      return;
    }
    void loadTrackAudio(activeTrack, shouldAutoStartRef.current);
  }, [activeTrack, loadTrackAudio]);

  useEffect(() => {
    const el = audioRef.current;
    if (!el || !audioUrl) return;
    if (shouldAutoStartRef.current) {
      void el.play().catch(() => {
        setIsPlaying(false);
      });
    }
  }, [audioUrl]);

  const selectTrackIndex = (idx: number, autoPlay = true) => {
    if (tracks.length === 0) return;
    const bounded = ((idx % tracks.length) + tracks.length) % tracks.length;
    shouldAutoStartRef.current = autoPlay;
    if (bounded === currentIndex && audioRef.current) {
      audioRef.current.currentTime = 0;
      if (autoPlay) {
        void audioRef.current.play().catch(() => {});
      }
      return;
    }
    setCurrentIndex(bounded);
  };

  const handleNextTrack = useCallback(
    (autoPlay = true) => {
      if (tracks.length === 0) return;
      if (shuffleOn && tracks.length > 1) {
        let next = Math.floor(Math.random() * tracks.length);
        while (next === currentIndex) {
          next = Math.floor(Math.random() * tracks.length);
        }
        shouldAutoStartRef.current = autoPlay;
        setCurrentIndex(next);
        return;
      }
      shouldAutoStartRef.current = autoPlay;
      setCurrentIndex((prev) => (prev + 1) % tracks.length);
    },
    [tracks.length, shuffleOn, currentIndex]
  );

  const handlePrevTrack = () => {
    if (tracks.length === 0) return;
    if (audioRef.current && audioRef.current.currentTime > 4) {
      audioRef.current.currentTime = 0;
      return;
    }
    shouldAutoStartRef.current = isPlaying;
    setCurrentIndex((prev) => (prev - 1 + tracks.length) % tracks.length);
  };

  const handleTogglePlay = async () => {
    const el = audioRef.current;
    if (!el || !audioUrl) return;
    if (el.paused) {
      try {
        await el.play();
      } catch {
        setIsPlaying(false);
      }
    } else {
      el.pause();
    }
  };

  const activeFileExt = useMemo(() => {
    if (!activeTrack) return 'mp3';
    return activeTrack.audioMimeType?.includes('wav') ? 'wav' : 'mp3';
  }, [activeTrack]);

  return (
    <div
      className={`min-h-[100dvh] text-stone-900 flex flex-col ${
        isV2 ? theme.loungeBgV2 : theme.loungeBgV1
      }`}
    >
      {/* Three-Zone Top Bar */}
      <header className="bg-white/95 backdrop-blur-xs border-b border-stone-200 px-4 sm:px-6 lg:px-8 py-3">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-4 sm:gap-8">
          <span className="text-base sm:text-xl font-bold tracking-tight text-stone-900 whitespace-nowrap shrink-0 flex items-center gap-2">
            {isV2 && <Radio className={`w-5 h-5 ${theme.iconAccent}`} />}
            Bremen Music Lounge
          </span>

          <div className="hidden md:flex items-center gap-3 text-sm text-stone-600 truncate">
            <span>{lounge ? lounge.title : 'Classroom Radio Station'}</span>
            {lounge && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">
                  {tracks.length} {tracks.length === 1 ? 'Song' : 'Songs'}
                </span>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={onExitToStudio}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-stone-300 bg-white hover:bg-stone-100 text-stone-800 text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
            Song Studio
          </button>
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-7 space-y-5">
        {/* Version 2 Bremen Town Square Concert Banner */}
        {isV2 && !loading && lounge && !loadError && (
          <div className="relative rounded-3xl overflow-hidden border-2 border-amber-300/80 shadow-lg bg-slate-900 h-36 sm:h-48">
            <img
              src={LOUNGE_STAGE_IMAGE}
              alt="Bremen Town Square Concert Stage"
              loading="eager"
              decoding="async"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover object-center"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/40 to-transparent" />
            <div className="absolute inset-x-0 bottom-0 p-4 sm:p-6 flex flex-wrap items-end justify-between gap-3">
              <div>
                <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-amber-400 text-slate-950 text-[11px] font-extrabold uppercase tracking-wider mb-1.5">
                  <Music2 className="w-3.5 h-3.5" />
                  Bremen Town Radio Stage
                </div>
                <h2 className="text-xl sm:text-2xl font-extrabold text-white leading-tight">
                  {lounge.title}
                </h2>
              </div>
              <div className="text-right text-xs font-semibold text-amber-100 bg-slate-900/75 px-3 py-1.5 rounded-xl border border-amber-300/30">
                {lounge.targetClass === 'ALL' ? 'All P3 Classes' : `Class ${lounge.targetClass}`} · {tracks.length} {tracks.length === 1 ? 'Song' : 'Songs'}
              </div>
            </div>
          </div>
        )}

        {loading ? (
          <div className="bg-white border border-stone-200 rounded-2xl p-10 text-center text-sm text-stone-600">
            Tuning into Classroom Radio Lounge...
          </div>
        ) : loadError || !lounge ? (
          <div className="max-w-xl mx-auto bg-white border border-rose-200 rounded-2xl p-8 text-center space-y-4">
            <Radio className="w-10 h-10 text-rose-600 mx-auto" />
            <h1 className="text-xl font-bold text-stone-900">Music Lounge Unavailable</h1>
            <p className="text-sm text-stone-600 leading-relaxed">
              {loadError || 'This radio link is not active right now.'}
            </p>
            <button
              type="button"
              onClick={onExitToStudio}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold"
            >
              <ArrowLeft className="w-4 h-4" />
              Go to Bremen Song Studio
            </button>
          </div>
        ) : tracks.length === 0 ? (
          <div className="bg-white border border-stone-200 rounded-2xl p-10 text-center text-sm text-stone-600">
            No songs have been added to this Music Lounge yet.
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left / Primary Now Playing Stage */}
            <section
              className={`lg:col-span-7 bg-white rounded-2xl p-5 sm:p-7 space-y-6 ${
                isV2 ? theme.loungeCardV2 : 'border border-stone-200'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-stone-200">
                <div className="text-xs text-stone-500 flex items-center gap-2">
                  <Radio className={`w-4 h-4 ${theme.iconAccent}`} />
                  <span className="font-semibold text-stone-900">{lounge.title}</span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {lounge.targetClass === 'ALL' ? 'All P3 Classes' : `Class ${lounge.targetClass}`}
                  </span>
                </div>
                <div className="text-xs font-mono tabular-nums text-stone-500">
                  Track {currentIndex + 1} / {tracks.length}
                </div>
              </div>

              {activeTrack && (
                <div className="space-y-5">
                  <div className="flex flex-col sm:flex-row sm:items-center gap-4">
                    <div className="relative flex items-center gap-3 shrink-0">
                      {isV2 ? (
                        <div className="relative">
                          <div
                            className={`w-24 h-24 rounded-full p-2 bg-gradient-to-tr from-slate-900 via-stone-700 to-slate-900 border-2 border-amber-400 shadow-md flex items-center justify-center ${
                              isPlaying ? 'animate-spin-slow' : ''
                            }`}
                          >
                            <CharacterAvatar
                              character={activeTrack.character || 'Bremen Band'}
                              className="w-16 h-16 rounded-full border-2 border-amber-300"
                            />
                          </div>
                          {activeTrack.setting && (
                            <SceneIllustration
                              setting={activeTrack.setting}
                              className="w-10 h-8 absolute -bottom-1 -right-1 shadow-md border-2 border-white"
                            />
                          )}
                        </div>
                      ) : (
                        <CharacterAvatar
                          character={activeTrack.character || 'Bremen Band'}
                          className="w-20 h-20"
                        />
                      )}
                    </div>

                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="text-xs text-stone-500 flex flex-wrap items-center gap-1.5">
                        <span className={`font-bold ${theme.eyebrowText}`}>{activeTrack.studentClass}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-semibold text-stone-800">{activeTrack.groupName}</span>
                        {activeTrack.groupMembersDisplay && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{activeTrack.groupMembersDisplay}</span>
                          </>
                        )}
                      </div>
                      <div className="flex items-center gap-3">
                        <h1 className="text-2xl sm:text-3xl font-bold text-stone-900 text-balance leading-tight">
                          {activeTrack.songTitle}
                        </h1>
                        {isV2 && isPlaying && (
                          <div className="flex items-end gap-1 h-5 shrink-0" aria-hidden="true">
                            <span className="w-1 bg-emerald-500 rounded-full eq-bar-1 h-2" />
                            <span className="w-1 bg-amber-500 rounded-full eq-bar-2 h-4" />
                            <span className="w-1 bg-rose-500 rounded-full eq-bar-3 h-3" />
                            <span className="w-1 bg-indigo-500 rounded-full eq-bar-4 h-5" />
                          </div>
                        )}
                      </div>
                      <div className="text-xs sm:text-sm text-stone-600">
                        {activeTrack.character}
                        {activeTrack.setting ? ` · ${formatSettingLabel(activeTrack.setting)}` : ''}
                        {' · '}
                        {activeTrack.feeling} · {activeTrack.genre}
                        {activeTrack.instruments?.length ? ` · ${formatList(activeTrack.instruments)}` : ''}
                      </div>
                    </div>
                  </div>

                  {/* Radio Transport & Scrubber */}
                  <div
                    className={`rounded-xl border p-4 sm:p-5 space-y-4 ${
                      isV2 ? theme.loungeTransportV2 : 'border-stone-200 bg-stone-50'
                    }`}
                  >
                    <audio
                      ref={audioRef}
                      src={audioUrl || undefined}
                      loop={loopOne}
                      onPlay={() => setIsPlaying(true)}
                      onPause={() => setIsPlaying(false)}
                      onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
                      onLoadedMetadata={(e) => setDuration(e.currentTarget.duration)}
                      onEnded={() => {
                        if (loopOne) return;
                        if (autoPlayNext) {
                          handleNextTrack(true);
                        } else {
                          setIsPlaying(false);
                        }
                      }}
                      className="hidden"
                    />

                    {/* Seek Slider */}
                    <div className="space-y-1.5">
                      <input
                        type="range"
                        aria-label="Song progress"
                        min={0}
                        max={duration || 30}
                        step={0.1}
                        value={Math.min(currentTime, duration || 30)}
                        disabled={!audioUrl}
                        onChange={(e) => {
                          const val = Number(e.target.value);
                          setCurrentTime(val);
                          if (audioRef.current) {
                            audioRef.current.currentTime = val;
                          }
                        }}
                        className={`w-full cursor-pointer ${theme.sliderAccent}`}
                      />
                      <div className="flex items-center justify-between text-xs font-mono tabular-nums text-stone-500">
                        <span>{formatSeconds(currentTime)}</span>
                        <span>
                          {loadingAudio
                            ? 'Loading track...'
                            : duration > 0
                            ? formatSeconds(duration)
                            : '0:30'}
                        </span>
                      </div>
                    </div>

                    {audioError && (
                      <div role="alert" className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2 flex items-center justify-between gap-2">
                        <span>{audioError}</span>
                        <button
                          type="button"
                          onClick={() => void loadTrackAudio(activeTrack, true)}
                          className="px-2.5 py-1 rounded bg-rose-600 text-white font-semibold"
                        >
                          Retry
                        </button>
                      </div>
                    )}

                    {/* Main Buttons (Strictly listen-only controls) */}
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={handlePrevTrack}
                          aria-label="Previous song"
                          className="p-2.5 rounded-xl border border-stone-300 bg-white hover:bg-stone-100 text-stone-800"
                        >
                          <SkipBack className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          disabled={loadingAudio || !audioUrl}
                          onClick={() => void handleTogglePlay()}
                          className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-xl disabled:opacity-60 text-white text-sm font-bold shadow-xs whitespace-nowrap ${
                            isV2 ? theme.primaryBtnV2 : theme.primaryBtn
                          }`}
                        >
                          {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                          <span>{loadingAudio ? 'Loading...' : isPlaying ? 'Pause' : 'Listen Now'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleNextTrack(true)}
                          aria-label="Next song"
                          className="p-2.5 rounded-xl border border-stone-300 bg-white hover:bg-stone-100 text-stone-800"
                        >
                          <SkipForward className="w-4 h-4" />
                        </button>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setAutoPlayNext((prev) => !prev)}
                          className={`px-3 py-2 rounded-lg border text-xs font-semibold transition-colors whitespace-nowrap ${
                            autoPlayNext
                              ? 'bg-emerald-50 border-emerald-400 text-emerald-900'
                              : 'bg-white border-stone-300 text-stone-600 hover:bg-stone-100'
                          }`}
                        >
                          Auto-Play Next {autoPlayNext ? 'ON' : 'OFF'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setShuffleOn((prev) => !prev)}
                          aria-label="Toggle shuffle"
                          className={`inline-flex items-center gap-1 px-2.5 py-2 rounded-lg border text-xs font-semibold transition-colors whitespace-nowrap ${
                            shuffleOn
                              ? 'bg-sky-50 border-sky-400 text-sky-900'
                              : 'bg-white border-stone-300 text-stone-600 hover:bg-stone-100'
                          }`}
                        >
                          <Shuffle className="w-3.5 h-3.5" />
                          Shuffle
                        </button>
                        <button
                          type="button"
                          onClick={() => setLoopOne((prev) => !prev)}
                          aria-label="Toggle loop song"
                          className={`inline-flex items-center gap-1 px-2.5 py-2 rounded-lg border text-xs font-semibold transition-colors whitespace-nowrap ${
                            loopOne
                              ? 'bg-amber-50 border-amber-400 text-amber-900'
                              : 'bg-white border-stone-300 text-stone-600 hover:bg-stone-100'
                          }`}
                        >
                          <Repeat className="w-3.5 h-3.5" />
                          Loop
                        </button>
                        {audioUrl && (
                          <a
                            href={audioUrl}
                            download={`${sanitizeDownloadFilename(
                              activeTrack.studentClass,
                              activeTrack.groupName,
                              activeTrack.songTitle
                            )}.${activeFileExt}`}
                            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-stone-300 bg-white hover:bg-stone-100 text-stone-800 text-xs font-semibold whitespace-nowrap"
                          >
                            <Download className="w-3.5 h-3.5" />
                            .{activeFileExt}
                          </a>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Lyrics Drawer (Strictly respects Teacher Lounge showLyrics setting) */}
                  {lyricsAllowed && (
                    <div className="border-t border-stone-200 pt-4 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => setShowLyricsDrawer((prev) => !prev)}
                          className="inline-flex items-center gap-1.5 text-sm font-bold text-stone-800 hover:text-emerald-800"
                        >
                          {showLyricsDrawer ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                          {showLyricsDrawer ? 'Hide Song Lyrics' : 'Show Song Lyrics'}
                        </button>
                        <SpeakButton
                          text={activeTrack.lyrics}
                          settings={classroomSettings}
                          label="Read Lyrics"
                        />
                      </div>

                      {showLyricsDrawer && (
                        <pre className="rounded-xl border border-stone-200 bg-stone-50 p-4 whitespace-pre-wrap font-sans text-sm sm:text-base leading-relaxed text-stone-900">
                          {activeTrack.lyrics}
                        </pre>
                      )}
                    </div>
                  )}
                </div>
              )}
            </section>

            {/* Right / Class Playlist Queue */}
            <aside
              className={`lg:col-span-5 bg-white rounded-2xl p-5 space-y-4 ${
                isV2 ? theme.loungeCardV2 : 'border border-stone-200'
              }`}
            >
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-stone-200">
                <div className="flex items-center gap-2">
                  <ListMusic className={`w-4 h-4 ${theme.iconAccent}`} />
                  <h2 className="text-base font-bold text-stone-900">Class Radio Playlist</h2>
                </div>
                <span className="text-xs font-mono tabular-nums text-stone-500">
                  {tracks.length} {tracks.length === 1 ? 'track' : 'tracks'}
                </span>
              </div>

              <div className="space-y-2 max-h-[65dvh] overflow-y-auto pr-1">
                {tracks.map((track, idx) => {
                  const isActive = idx === currentIndex;
                  const displayName = formatSongDisplayName(
                    track.studentClass,
                    track.groupName,
                    track.songTitle
                  );
                  return (
                    <button
                      key={track.trackId}
                      type="button"
                      onClick={() => selectTrackIndex(idx, true)}
                      className={`w-full text-left rounded-xl border p-3 transition-colors flex items-center gap-3 ${
                        isActive
                          ? theme.activeTrackCard
                          : 'bg-white border-stone-200 text-stone-800 hover:bg-stone-50'
                      }`}
                    >
                      <span
                        className={`w-7 h-7 rounded-lg flex items-center justify-center text-xs font-mono font-bold tabular-nums shrink-0 ${
                          isActive ? theme.activeTrackBadge : 'bg-stone-100 text-stone-600'
                        }`}
                      >
                        {isActive && isPlaying ? (
                          <Volume2 className="w-3.5 h-3.5" />
                        ) : (
                          String(idx + 1).padStart(2, '0')
                        )}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-bold truncate">{displayName}</div>
                        <div className="text-xs text-stone-500 truncate mt-0.5">
                          {track.character} · {track.genre}
                          {track.groupMembersDisplay ? ` · ${track.groupMembersDisplay}` : ''}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </aside>
          </div>
        )}
      </main>
    </div>
  );
};
