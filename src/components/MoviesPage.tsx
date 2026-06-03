import React, { useState, useRef } from 'react';
import { Search, Loader2, ArrowLeft, Download, ExternalLink, Image as ImageIcon, Film, Database, Play, Send, X, Zap, Settings, List } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

interface MoviesPageProps {
  darkMode: boolean;
}

export default function MoviesPage({ darkMode }: MoviesPageProps) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<'hollywood' | 'bollywood'>('hollywood');
  const [isSearching, setIsSearching] = useState(false);
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [searchError, setSearchError] = useState('');
  const [workingDomains, setWorkingDomains] = useState<{hollywood: string, bollywood: string} | null>(null);

  React.useEffect(() => {
    fetch('/api/config')
      .then(res => res.json())
      .then(data => setWorkingDomains(data.workingDomains))
      .catch(err => console.error("Failed to fetch config:", err));
  }, []);

  const [selectedMovie, setSelectedMovie] = useState<any | null>(null);
  const [isScraping, setIsScraping] = useState(false);
  const [scrapeResult, setScrapeResult] = useState<any | null>(null);
  const [scrapeError, setScrapeError] = useState('');
  const [playingUrl, setPlayingUrl] = useState<string | null>(null);
  const [playingTitle, setPlayingTitle] = useState<string>('');
  
  const videoRef = useRef<HTMLVideoElement>(null);
  const [audioTracks, setAudioTracks] = useState<any[]>([]);
  const [showAudioMenu, setShowAudioMenu] = useState(false);

  const handleLoadedMetadata = () => {
    const video = videoRef.current as any;
    if (video && video.audioTracks) {
      const tracks = video.audioTracks;
      const tracksArray = [];
      for (let i = 0; i < tracks.length; i++) {
        tracksArray.push(tracks[i]);
      }
      setAudioTracks(tracksArray);
    }
  };

  const changeAudioTrack = (index: number) => {
    const video = videoRef.current as any;
    if (video && video.audioTracks) {
      const tracks = video.audioTracks;
      for (let i = 0; i < tracks.length; i++) {
        tracks[i].enabled = (i === index);
      }
      
      const tracksArray = [];
      for (let i = 0; i < tracks.length; i++) {
        tracksArray.push(tracks[i]);
      }
      setAudioTracks(tracksArray);
      setShowAudioMenu(false);
    }
  };

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim()) return;

    setIsSearching(true);
    setSearchError('');
    setSearchResults([]);
    setSelectedMovie(null);
    setScrapeResult(null);

    try {
      const res = await fetch(`/api/movies/search?q=${encodeURIComponent(query)}&category=${category}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to search');
      setSearchResults(data.results || []);
    } catch (err: any) {
      setSearchError(err.message);
    } finally {
      setIsSearching(false);
    }
  };

  const handleMovieClick = async (movie: any) => {
    setSelectedMovie(movie);
    setIsScraping(true);
    setScrapeError('');
    setScrapeResult(null);

    try {
      const res = await fetch('/api/scrape', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: movie.url, fullPage: false })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to fetch details');
      
      setScrapeResult(data);
    } catch (err: any) {
      setScrapeError(err.message);
    } finally {
      setIsScraping(false);
    }
  };

  if (playingUrl) {
    return (
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0 }}
        className={`w-full mx-auto flex flex-col gap-6 pb-20 pt-4 ${darkMode ? 'text-white' : 'text-gray-900'}`}
      >
        <div className="w-full max-w-7xl mx-auto flex items-center justify-between px-4">
          <button 
            onClick={() => {
              setPlayingUrl(null);
              setPlayingTitle('');
            }}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-bold transition-all shadow-sm ${
              darkMode ? 'bg-[#1c1c1f] hover:bg-gray-800 text-gray-300 border border-gray-800' : 'bg-white border hover:bg-gray-50 text-gray-700'
            }`}
          >
            <ArrowLeft size={16} /> Back to details
          </button>
        </div>

        <div className="w-full relative bg-black shadow-2xl overflow-hidden group">
          <div className="w-full max-w-7xl mx-auto aspect-video relative">
            <video 
              ref={videoRef}
              onLoadedMetadata={handleLoadedMetadata}
              src={playingUrl} 
              controls 
              autoPlay 
              controlsList="nodownload"
              className="w-full h-full bg-black outline-none"
            >
              Your browser does not support the video tag.
            </video>
            
            {(true) && (
              <div className="absolute top-4 right-4 z-[110]">
                <div className="relative">
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      setShowAudioMenu(!showAudioMenu);
                    }}
                    className="p-2.5 bg-black/60 hover:bg-black/80 text-white rounded-xl backdrop-blur-md transition-all flex items-center gap-2 border border-white/20 shadow-lg"
                    title="Audio Tracks"
                  >
                    <Settings size={18} />
                    <span className="text-sm font-bold flex items-center gap-2">Audio <span className="px-1.5 py-0.5 bg-emerald-500 rounded text-[10px] text-white font-black">{audioTracks.length}</span></span>
                  </button>
                  
                  <AnimatePresence>
                    {showAudioMenu && (
                      <motion.div
                        initial={{ opacity: 0, y: -10 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -10 }}
                        className="absolute right-0 top-full mt-3 w-56 bg-[#111113] border border-white/10 rounded-2xl shadow-2xl overflow-hidden"
                      >
                        <div className="p-3 bg-black/40 border-b border-white/10 flex justify-between items-center">
                          <h4 className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Select Language</h4>
                          <span className="text-[10px] text-gray-500 font-medium bg-white/5 px-2 py-0.5 rounded">Detected</span>
                        </div>
                        <div className="max-h-60 overflow-y-auto custom-scrollbar">
                          {typeof document !== 'undefined' && !('audioTracks' in document.createElement('video')) ? (
                            <div className="p-4 text-xs text-gray-400 text-center leading-relaxed">
                              Your browser does not support checking or changing audio tracks natively.<br/><br/>
                              Try using <b>Safari</b>, or enable <br/><code>chrome://flags/#enable-experimental-web-platform-features</code><br/> in Chrome.<br/><br/>
                              <button onClick={() => {
                                const absolutePlayingUrl = playingUrl ? (playingUrl.startsWith('http') ? playingUrl : `${window.location.origin}${playingUrl}`) : '';
                                navigator.clipboard.writeText(absolutePlayingUrl);
                                alert('Stream URL copied! Open VLC Player -> Media -> Open Network Stream and paste the URL to switch audio tracks.');
                              }} className="mt-2 px-3 py-1.5 bg-emerald-500/20 text-emerald-400 rounded-lg hover:bg-emerald-500/30 transition-colors w-full font-bold">
                                Copy Stream URL for VLC
                              </button>
                            </div>
                          ) : audioTracks.length <= 1 ? (
                            <div className="p-4 text-xs text-gray-400 text-center">
                              No alternative audio tracks detected in this video.
                            </div>
                          ) : audioTracks.map((track, idx) => {
                             // Attempt to map common language codes to full names if available
                             let trackLang = (track.language || "").toLowerCase();
                             let langDisplay = track.label || track.language || `Track ${idx + 1}`;
                             if (trackLang === 'hin' || trackLang === 'hi' || langDisplay.toLowerCase().includes('hindi')) langDisplay = "Hindi";
                             else if (trackLang === 'eng' || trackLang === 'en' || langDisplay.toLowerCase().includes('english')) langDisplay = "English";
                             else if (trackLang === 'tam' || trackLang === 'ta' || langDisplay.toLowerCase().includes('tamil')) langDisplay = "Tamil";
                             else if (trackLang === 'tel' || trackLang === 'te' || langDisplay.toLowerCase().includes('telugu')) langDisplay = "Telugu";
                             else if (trackLang === 'mal' || trackLang === 'ml' || langDisplay.toLowerCase().includes('malayalam')) langDisplay = "Malayalam";

                             return (
                              <button
                                key={idx}
                                onClick={() => changeAudioTrack(idx)}
                                className={`w-full text-left px-5 py-3.5 text-sm transition-colors flex items-center justify-between border-b border-white/5 last:border-0 ${track.enabled ? 'bg-emerald-500/10 text-emerald-400 font-bold' : 'text-gray-300 hover:bg-white/5 font-medium'}`}
                              >
                                <span>{langDisplay}</span>
                                {track.enabled && <div className="w-1.5 h-1.5 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.8)]" />}
                              </button>
                            );
                          })}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="max-w-7xl mx-auto w-full px-4 space-y-10 mt-4">
          <div>
            <h2 className="text-3xl md:text-4xl font-black mb-4">{scrapeResult?.cleanTitle || selectedMovie?.title || "Movie Player"}</h2>
            <div className="flex items-center gap-3 flex-wrap">
              <span className={`px-3 py-1.5 rounded-lg text-xs font-black tracking-widest uppercase ${darkMode ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30' : 'bg-emerald-100 text-emerald-700 border border-emerald-200'}`}>
                Now Playing
              </span>
              <p className={`text-base md:text-lg font-bold ${darkMode ? 'text-gray-300' : 'text-gray-600'}`}>
                {playingTitle}
              </p>
            </div>
            
            <div className="mt-6 flex flex-wrap items-center gap-3">
              <a 
                href={playingUrl ? `vlc://${(playingUrl.startsWith('http') ? playingUrl : `${window.location.origin}${playingUrl}`).replace(/^https?:\/\//, '')}` : '#'}
                className="flex items-center gap-2 px-4 py-2.5 rounded-xl font-bold text-sm bg-orange-500 hover:bg-orange-600 text-white shadow-lg transition-all hover:-translate-y-0.5"
              >
                <Play size={16} className="fill-current" /> Play in VLC
              </a>
              <a 
                href={playingUrl ? `intent://${(playingUrl.startsWith('http') ? playingUrl : `${window.location.origin}${playingUrl}`).replace(/^https?:\/\//, '')}#Intent;package=com.mxtech.videoplayer.ad;scheme=https;end` : '#'}
                className="flex items-center gap-2 px-4 py-2.5 rounded-xl font-bold text-sm bg-blue-500 hover:bg-blue-600 text-white shadow-lg transition-all hover:-translate-y-0.5"
              >
                <Play size={16} className="fill-current" /> Play in MX Player
              </a>
              <a 
                href={playingUrl ? (playingUrl.startsWith('http') ? playingUrl : `${window.location.origin}${playingUrl}`) : '#'}
                target="_blank"
                rel="noreferrer"
                download
                className={`flex items-center gap-2 px-4 py-2.5 rounded-xl font-bold text-sm shadow-lg transition-all hover:-translate-y-0.5 ${
                  darkMode ? 'bg-[#1c1c1f] hover:bg-gray-800 text-white border border-gray-800' : 'bg-white hover:bg-gray-50 border text-gray-900 border-gray-200'
                }`}
              >
                <Download size={16} /> Download
              </a>
            </div>
          </div>

          {scrapeResult?.downloadLinks && scrapeResult.downloadLinks.length > 0 && (
            <div className="space-y-6">
              <div className="flex items-center justify-between border-b pb-4 border-gray-800/20 dark:border-gray-800">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-gray-100 dark:bg-[#1c1c1f] border border-gray-200 dark:border-gray-800 flex items-center justify-center">
                    <List size={20} className={darkMode ? "text-white" : "text-gray-900"} />
                  </div>
                  <h3 className="text-xl md:text-2xl font-black">Episodes & links</h3>
                </div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                {scrapeResult.downloadLinks.filter((l: any) => !(l.label || "").toLowerCase().includes("vcloud.zip")).map((link: any, idx: number) => {
                  const originalUrl = link.originalUrl || link.url;
                  const directUrl = link.url;
                  const vcloudUrl = link.vcloudUrl;
                  const isVcloud = Boolean(vcloudUrl) || originalUrl.toLowerCase().includes('vcloud') || directUrl.toLowerCase().includes('vcloud');
                  const streamUrl = isVcloud ? `/api/url?url=${encodeURIComponent(vcloudUrl || directUrl)}` : directUrl;
                  const isCurrentlyPlaying = playingUrl === streamUrl;
                  const label = (link.label || "").replace(/vcloud\.zip/ig, '').replace(/\[\]/g, '').trim() || "Watch";

                  return (
                    <button
                      key={idx}
                      onClick={() => {
                        setPlayingUrl(streamUrl);
                        setPlayingTitle(link.label || 'Stream Output');
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      }}
                      className={`text-left p-4 rounded-2xl border transition-all hover:-translate-y-1 group ${
                        isCurrentlyPlaying 
                          ? darkMode ? 'bg-emerald-500/10 border-emerald-500/50 shadow-[0_0_20px_rgba(16,185,129,0.1)]' : 'bg-emerald-50 border-emerald-500 shadow-sm'
                          : darkMode ? 'bg-[#1c1c1f] border-gray-800 hover:border-emerald-500/30' : 'bg-white border-gray-200 shadow-sm hover:border-emerald-500/30'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-4">
                        <span className={`font-bold line-clamp-3 text-sm leading-snug transition-colors ${isCurrentlyPlaying ? 'text-emerald-500' : (darkMode ? 'text-gray-300 group-hover:text-emerald-400' : 'text-gray-700 group-hover:text-emerald-600')}`}>
                          {label}
                        </span>
                        {isCurrentlyPlaying && (
                          <div className="flex items-center gap-1 shrink-0 px-2 py-1 bg-emerald-500/20 text-emerald-500 rounded-md text-[10px] font-bold uppercase tracking-widest border border-emerald-500/30">
                           <Play size={10} className="fill-current" /> Playing 
                          </div>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </motion.div>
    );
  }

  return (
    <div className="w-full">
      <div className="max-w-5xl mx-auto space-y-8">
        
        {/* Header & Search */}
        {!selectedMovie && (
          <div className="space-y-6">
            <div className="text-center space-y-4 mb-4">
              <div className="inline-flex items-center justify-center space-x-3 bg-emerald-500/10 px-4 py-1.5 rounded-full mb-2">
                <span className="relative flex h-2 w-2">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
                </span>
                <span className="text-[10px] font-bold uppercase tracking-widest text-emerald-500">Pirate69 Movie Search</span>
              </div>
              <h1 className="text-4xl md:text-5xl font-black tracking-tight flex items-center justify-center gap-3">
                <span className={darkMode ? "text-white" : "text-gray-900"}>Find Any Movie</span>
              </h1>
              <p className={`text-sm md:text-base max-w-lg mx-auto ${darkMode ? "text-gray-400" : "text-gray-500"}`}>
                Enter a title to instantly search our catalog and extract direct download links. For best results, please try accurate spelling of the movie.
              </p>
            </div>

            <div className="max-w-md mx-auto flex p-1.5 rounded-2xl bg-gray-500/10 border border-gray-500/20">
              <button
                onClick={() => setCategory('hollywood')}
                className={`flex-1 py-3 rounded-xl font-bold text-sm transition-all flex items-center justify-center gap-2 ${
                  category === 'hollywood'
                    ? 'bg-emerald-500 text-white shadow-lg shadow-emerald-500/25'
                    : `hover:bg-gray-500/10 ${darkMode ? 'text-gray-400' : 'text-gray-600'}`
                }`}
              >
                <Film size={18} />
                Hollywood
              </button>
              <button
                onClick={() => setCategory('bollywood')}
                className={`flex-1 py-3 rounded-xl font-bold text-sm transition-all flex items-center justify-center gap-2 ${
                  category === 'bollywood'
                    ? 'bg-emerald-500 text-white shadow-lg shadow-emerald-500/25'
                    : `hover:bg-gray-500/10 ${darkMode ? 'text-gray-400' : 'text-gray-600'}`
                }`}
              >
                <Film size={18} />
                Bollywood
              </button>
            </div>

            <form onSubmit={handleSearch} className="max-w-2xl mx-auto flex flex-col sm:flex-row gap-3 mt-4">
              <div className="relative flex-1 group">
                <Search className={`absolute left-4 top-1/2 -translate-y-1/2 transition-colors ${darkMode ? 'text-gray-500 group-focus-within:text-emerald-400' : 'text-gray-400 group-focus-within:text-emerald-500'}`} size={20} />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="e.g. Inception, The Batman..."
                  className={`w-full h-14 pl-12 pr-4 rounded-2xl border transition-all text-base ${
                    darkMode 
                      ? 'bg-[#1a1a1a] border-gray-800 text-white focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 placeholder:text-gray-600' 
                      : 'bg-white border-gray-200 text-gray-900 focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 placeholder:text-gray-400 shadow-sm'
                  }`}
                />
              </div>
              <button
                type="submit"
                disabled={isSearching || !query.trim()}
                className={`w-full sm:w-auto h-14 px-8 rounded-2xl font-bold transition-all flex items-center justify-center gap-2 ${
                  isSearching || !query.trim()
                    ? 'opacity-50 cursor-not-allowed bg-emerald-500 text-white'
                    : 'bg-emerald-500 hover:bg-emerald-600 active:scale-95 text-white shadow-lg shadow-emerald-500/25 border-b-4 border-emerald-600'
                }`}
              >
                {isSearching ? <Loader2 className="animate-spin" size={20} /> : <Search size={20} />}
                <span>{isSearching ? 'Searching...' : 'Search'}</span>
              </button>
            </form>

            <div className="flex justify-center mt-4">
              <a
                href="https://t.me/vegamovies3"
                target="_blank"
                rel="noopener noreferrer"
                className={`flex items-center gap-2 px-6 py-3 rounded-xl text-sm font-bold transition-all shadow-sm ${
                  darkMode 
                    ? 'bg-[#2AABEE]/10 text-[#2AABEE] hover:bg-[#2AABEE] hover:text-white border border-[#2AABEE]/20 hover:border-[#2AABEE] hover:shadow-lg hover:shadow-[#2AABEE]/20' 
                    : 'bg-[#2AABEE]/10 text-[#2AABEE] border border-[#2AABEE]/20 hover:bg-[#2AABEE] hover:text-white hover:border-[#2AABEE] hover:shadow-lg hover:shadow-[#2AABEE]/20'
                }`}
              >
                <Send size={18} className="-ml-1" />
                <span>Join Telegram</span>
              </a>
            </div>

            {searchError && (
              <div className="max-w-2xl mx-auto p-4 rounded-xl bg-red-500/10 border border-red-500/20 text-red-500 text-sm text-center">
                {searchError}
              </div>
            )}

            {/* Results Grid */}
            <div className={`mt-10 ${searchResults.length > 0 ? "grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4 md:gap-6" : ""}`}>
              {searchResults.map((movie, idx) => (
                <motion.button
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: idx * 0.05 }}
                  key={idx}
                  onClick={() => handleMovieClick(movie)}
                  className={`relative group rounded-2xl overflow-hidden aspect-[2/3] text-left transition-all hover:-translate-y-1 hover:shadow-xl active:scale-[0.98] border ${
                    darkMode ? 'bg-[#1c1c1f] border-gray-800 hover:border-emerald-500/30' : 'bg-white border-gray-200 hover:border-emerald-500/30'
                  }`}
                >
                  {movie.thumbnail ? (
                    <img src={movie.thumbnail} alt={movie.title} className="absolute inset-0 w-full h-full object-cover transition-transform duration-500 group-hover:scale-110" />
                  ) : (
                    <div className="absolute inset-0 flex items-center justify-center bg-gray-100 dark:bg-gray-800">
                      <ImageIcon className="text-gray-400" size={32} />
                    </div>
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-black/95 via-black/40 to-transparent flex flex-col justify-end p-4">
                    <h3 className="text-white font-bold text-sm leading-tight line-clamp-3 group-hover:text-emerald-400 transition-colors">
                      {movie.cleanTitle || movie.title}
                    </h3>
                  </div>
                </motion.button>
              ))}
            </div>
            
            {!isSearching && searchResults.length === 0 && query && !searchError && (
              <div className="text-center py-12 text-gray-500">
                No results found for "{query}". Try a different keyword.
              </div>
            )}
          </div>
        )}

        {/* Detailed View */}
        {selectedMovie && (
          <motion.div
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            className="space-y-6"
          >
            <button
              onClick={() => setSelectedMovie(null)}
              className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-bold transition-all ${
                darkMode ? 'bg-gray-800 hover:bg-gray-700 text-gray-300' : 'bg-white border hover:bg-gray-50 text-gray-600'
              }`}
            >
              <ArrowLeft size={16} />
              Back to search
            </button>

            {isScraping ? (
              <div className={`p-12 rounded-3xl border flex flex-col items-center justify-center gap-4 ${
                darkMode ? 'bg-[#1a1a1a] border-gray-800' : 'bg-white border-gray-200'
              }`}>
                <Loader2 className="animate-spin text-emerald-500" size={48} />
                <p className={`font-bold ${darkMode ? 'text-gray-300' : 'text-gray-600'}`}>Extracting download links for {selectedMovie.cleanTitle}...</p>
                <p className="text-sm text-gray-500">This may take a few seconds as we bypass protections.</p>
              </div>
            ) : scrapeError ? (
              <div className="p-8 rounded-3xl border bg-red-500/10 border-red-500/20 text-center space-y-4">
                <p className="text-red-500 font-bold">{scrapeError}</p>
                <button
                  onClick={() => handleMovieClick(selectedMovie)}
                  className="px-6 py-2 bg-red-500 text-white rounded-xl font-bold hover:bg-red-600 transition-all"
                >
                  Retry
                </button>
              </div>
            ) : scrapeResult ? (
              <div className={`rounded-3xl border overflow-hidden ${darkMode ? 'bg-[#111113] border-gray-800' : 'bg-white border-gray-200 shadow-xl'}`}>
                <div className="flex flex-col md:flex-row">
                  {/* Poster Sidebar */}
                  <div className={`w-full md:w-1/3 p-6 flex flex-col items-center gap-6 border-b md:border-b-0 md:border-r ${darkMode ? 'border-gray-800' : 'border-gray-100 bg-gray-50'}`}>
                    <div className="w-full aspect-[2/3] rounded-2xl overflow-hidden shadow-2xl relative bg-gray-100 dark:bg-gray-900 border border-gray-200 dark:border-gray-800">
                       {scrapeResult.poster || selectedMovie.thumbnail ? (
                         <img src={scrapeResult.poster || selectedMovie.thumbnail} alt="Poster" className="w-full h-full object-cover" />
                       ) : (
                         <div className="absolute inset-0 flex items-center justify-center">
                           <ImageIcon className="text-gray-400" size={48} />
                         </div>
                       )}
                    </div>
                    <div className="w-full space-y-3">
                       {scrapeResult.info && Object.entries(scrapeResult.info).slice(0, 5).map(([key, value]) => (
                         <div key={key} className="flex flex-col">
                           <span className="text-[10px] font-bold uppercase tracking-wider text-gray-500">{key}</span>
                           <span className={`text-sm font-medium ${darkMode ? 'text-gray-300' : 'text-gray-800'}`}>{String(value)}</span>
                         </div>
                       ))}
                    </div>
                  </div>

                  {/* Main Content */}
                  <div className="w-full md:w-2/3 p-6 md:p-8 lg:p-10">
                    <h2 className={`text-3xl font-black mb-8 ${darkMode ? 'text-white' : 'text-gray-900'}`}>
                      {scrapeResult.cleanTitle || selectedMovie.title}
                    </h2>

                    <div className="space-y-6">
                      <div className="flex items-center justify-between border-b pb-2 border-gray-800/20 dark:border-gray-800">
                        <h3 className="text-sm font-bold uppercase tracking-widest text-emerald-500">
                          {scrapeResult.downloadLinks && scrapeResult.downloadLinks.length > 0 ? "Download Links" : "No Links Found"}
                        </h3>
                        <span className="px-2 py-1 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 rounded-md text-xs font-bold">
                          {scrapeResult.downloadLinks?.length || 0} files
                        </span>
                      </div>

                      {scrapeResult.downloadLinks && scrapeResult.downloadLinks.length > 0 ? (
                        <div className="space-y-3 max-h-[60vh] overflow-y-auto custom-scrollbar pr-2">
                          {scrapeResult.downloadLinks.filter((l: any) => !(l.label || "").toLowerCase().includes("vcloud.zip")).map((link: any, idx: number) => {
                            const originalUrl = link.originalUrl || link.url;
                            const directUrl = link.url;
                            const vcloudUrl = link.vcloudUrl;
                            
                            let hostname = "";
                            try {
                              hostname = new URL(originalUrl).hostname.replace('vcloud.zip', 'vcloud');
                            } catch (e) {}

                            const lowerLabel = (link.label || "").toLowerCase();
                            const is4k = lowerLabel.includes('2160p') || lowerLabel.includes('4k');
                            const is1080p = lowerLabel.includes('1080p');
                            const is720p = lowerLabel.includes('720p');
                            const is480p = lowerLabel.includes('480p');
                            
                            const isVcloud = Boolean(vcloudUrl) || originalUrl.toLowerCase().includes('vcloud') || directUrl.toLowerCase().includes('vcloud');
                            const streamUrl = isVcloud ? `/api/url?url=${encodeURIComponent(vcloudUrl || directUrl)}` : directUrl;
                            const fastDownloadHref = isVcloud ? streamUrl : directUrl;
                            const regularDownloadHref = isVcloud ? (vcloudUrl || originalUrl) : originalUrl;

                            let qualityHoverBorder = darkMode ? 'hover:border-emerald-500/50' : 'hover:border-emerald-500';
                            let qualityShadow = darkMode ? 'hover:shadow-[0_8px_20px_rgb(16,185,129,0.1)]' : 'hover:shadow-[0_8px_20px_rgb(16,185,129,0.15)]';
                            let titleHover = darkMode ? 'group-hover:text-emerald-400' : 'group-hover:text-emerald-600';
                            let badgeLabel = "";
                            let badgeStyle = "";

                            if (is4k) {
                              qualityHoverBorder = darkMode ? 'hover:border-purple-500/50' : 'hover:border-purple-500';
                              qualityShadow = darkMode ? 'hover:shadow-[0_8px_20px_rgb(168,85,247,0.1)]' : 'hover:shadow-[0_8px_20px_rgb(168,85,247,0.15)]';
                              titleHover = darkMode ? 'group-hover:text-purple-400' : 'group-hover:text-purple-600';
                              badgeLabel = "4K";
                              badgeStyle = darkMode ? 'bg-purple-900/40 text-purple-300 border-purple-700/50' : 'bg-purple-100 text-purple-700 border-purple-200';
                            } else if (is1080p) {
                              qualityHoverBorder = darkMode ? 'hover:border-rose-500/50' : 'hover:border-rose-500';
                              qualityShadow = darkMode ? 'hover:shadow-[0_8px_20px_rgb(244,63,94,0.1)]' : 'hover:shadow-[0_8px_20px_rgb(244,63,94,0.15)]';
                              titleHover = darkMode ? 'group-hover:text-rose-400' : 'group-hover:text-rose-600';
                              badgeLabel = "1080p";
                              badgeStyle = darkMode ? 'bg-rose-900/40 text-rose-300 border-rose-700/50' : 'bg-rose-100 text-rose-700 border-rose-200';
                            } else if (is720p) {
                              qualityHoverBorder = darkMode ? 'hover:border-amber-500/50' : 'hover:border-amber-500';
                              qualityShadow = darkMode ? 'hover:shadow-[0_8px_20px_rgb(245,158,11,0.1)]' : 'hover:shadow-[0_8px_20px_rgb(245,158,11,0.15)]';
                              titleHover = darkMode ? 'group-hover:text-amber-400' : 'group-hover:text-amber-600';
                              badgeLabel = "720p";
                              badgeStyle = darkMode ? 'bg-amber-900/40 text-amber-300 border-amber-700/50' : 'bg-amber-100 text-amber-700 border-amber-200';
                            } else if (is480p) {
                              qualityHoverBorder = darkMode ? 'hover:border-blue-500/50' : 'hover:border-blue-500';
                              qualityShadow = darkMode ? 'hover:shadow-[0_8px_20px_rgb(59,130,246,0.1)]' : 'hover:shadow-[0_8px_20px_rgb(59,130,246,0.15)]';
                              titleHover = darkMode ? 'group-hover:text-blue-400' : 'group-hover:text-blue-600';
                              badgeLabel = "480p";
                              badgeStyle = darkMode ? 'bg-blue-900/40 text-blue-300 border-blue-700/50' : 'bg-blue-100 text-blue-700 border-blue-200';
                            }

                            return (
                            <div
                              key={idx}
                              className={`group flex flex-col md:flex-row md:items-center justify-between p-4 rounded-2xl border transition-all hover:-translate-y-[2px] gap-4 ${
                                darkMode 
                                  ? `bg-[#1c1c1f] border-gray-800 ${qualityHoverBorder} ${qualityShadow}` 
                                  : `bg-white shadow-sm border-gray-200 ${qualityHoverBorder} ${qualityShadow}`
                              }`}
                            >
                              <div className="flex flex-col gap-1 pr-4 mr-auto">
                                <div className="flex items-center gap-2 flex-wrap">
                                  {badgeLabel && (
                                    <span className={`text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-full border ${badgeStyle}`}>
                                      {badgeLabel}
                                    </span>
                                  )}
                                  <span className={`font-bold line-clamp-2 transition-colors ${darkMode ? `text-gray-200 ${titleHover}` : `text-gray-700 ${titleHover}`}`}>
                                    {(link.label || "").replace(/vcloud\.zip/ig, '').replace(/\[\]/g, '').trim() || "Download Link"}
                                  </span>
                                </div>
                                {hostname && hostname !== 'vcloud' && (
                                  <span className="text-[10px] text-gray-500 font-mono tracking-wider uppercase flex items-center gap-1 mt-1">
                                    <Database size={10} />
                                    {hostname}
                                  </span>
                                )}
                              </div>
                              <div className="shrink-0 flex flex-wrap md:justify-end items-center gap-2 mt-2 md:mt-0">
                                {!((link.label && link.label.toLowerCase().includes('batch')) || (link.label && link.label.toLowerCase().includes('zip')) || (link.url && link.url.toLowerCase().includes('batch'))) && (
                                <button
                                  onClick={(e) => {
                                    e.preventDefault();
                                    setPlayingUrl(streamUrl);
                                    setPlayingTitle(link.label || 'Stream Output');
                                  }}
                                  className={`flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl text-sm font-bold transition-all shadow-sm ${
                                    darkMode 
                                      ? 'bg-gradient-to-r from-blue-600/20 to-indigo-600/20 text-blue-400 border border-blue-500/30 hover:from-blue-600 hover:to-indigo-600 hover:text-white hover:shadow-lg hover:shadow-blue-500/30' 
                                      : 'bg-gradient-to-r from-blue-50 to-indigo-50 text-blue-600 border border-blue-200 hover:from-blue-500 hover:to-indigo-500 hover:text-white hover:border-transparent hover:shadow-lg hover:shadow-blue-500/20'
                                  }`}
                                >
                                  <span>Stream</span>
                                  <Play size={16} />
                                </button>
                                )}
                                {isVcloud && (
                                  <a
                                    href={fastDownloadHref}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className={`flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl text-sm font-bold transition-all shadow-sm ${
                                      darkMode 
                                        ? 'bg-gradient-to-r from-cyan-600/20 to-sky-600/20 text-cyan-400 border border-cyan-500/30 hover:from-cyan-600 hover:to-sky-600 hover:text-white hover:shadow-lg hover:shadow-cyan-500/30' 
                                        : 'bg-gradient-to-r from-cyan-50 to-sky-50 text-cyan-600 border border-cyan-200 hover:from-cyan-500 hover:to-sky-500 hover:text-white hover:border-transparent hover:shadow-lg hover:shadow-cyan-500/20'
                                    }`}
                                  >
                                    <span>Fast Download</span>
                                    <Zap size={16} />
                                  </a>
                                )}
                                <a
                                  href={regularDownloadHref}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className={`flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl text-sm font-bold transition-all shadow-sm ${
                                    darkMode 
                                      ? 'bg-gradient-to-r from-emerald-600/20 to-teal-600/20 text-emerald-400 border border-emerald-500/30 hover:from-emerald-600 hover:to-teal-600 hover:text-white hover:shadow-lg hover:shadow-emerald-500/30' 
                                      : 'bg-gradient-to-r from-emerald-50 to-teal-50 text-emerald-600 border border-emerald-200 hover:from-emerald-500 hover:to-teal-500 hover:text-white hover:border-transparent hover:shadow-lg hover:shadow-emerald-500/20'
                                  }`}
                                >
                                  <span>Download</span>
                                  <Download size={16} />
                                </a>
                              </div>
                            </div>
                            );
                          })}
                        </div>
                      ) : (
                        <div className="p-8 rounded-2xl border border-dashed border-gray-700 text-center">
                          <p className="text-gray-500">We couldn't extract any download links from this page.</p>
                          <a href={selectedMovie.url} target="_blank" rel="noopener noreferrer" className="text-emerald-500 hover:underline mt-2 inline-flex items-center gap-1">
                            Visit page directly <ExternalLink size={14} />
                          </a>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            ) : null}
          </motion.div>
        )}

      </div>
    </div>
  );
}
