/**
 * Multi-Source HLS Dashboard & Playback Laboratory Controller
 * Supports dual laboratory views:
 *   1. AnimeWorld Laboratory (watchanimeworld.one / play.zephyrix.org) - Active Experiment
 *   2. AnimeSalt Laboratory (animesalt.cx / ravok.buzz) - Preserved Baseline
 */

document.addEventListener('DOMContentLoaded', () => {
    // ═══════════════════════════════════════════════════════════════
    // 1. TOP TAB SWITCHER CONTROLLER
    // ═══════════════════════════════════════════════════════════════
    const tabBtnAnimeWorld = document.getElementById('tabBtnAnimeWorld');
    const tabBtnAnimeSalt = document.getElementById('tabBtnAnimeSalt');
    const labViewAnimeWorld = document.getElementById('labViewAnimeWorld');
    const labViewAnimeSalt = document.getElementById('labViewAnimeSalt');

    function switchLabTab(targetTab) {
        if (targetTab === 'animeworld') {
            tabBtnAnimeWorld.classList.add('active');
            tabBtnAnimeSalt.classList.remove('active');
            labViewAnimeWorld.classList.remove('hidden');
            labViewAnimeSalt.classList.add('hidden');

            // Pause AnimeSalt video to prevent background sound
            const saltVideo = document.getElementById('labVideo');
            if (saltVideo && !saltVideo.paused) saltVideo.pause();
        } else {
            tabBtnAnimeSalt.classList.add('active');
            tabBtnAnimeWorld.classList.remove('active');
            labViewAnimeSalt.classList.remove('hidden');
            labViewAnimeWorld.classList.add('hidden');

            // Pause AnimeWorld video to prevent background sound
            const worldVideo = document.getElementById('aw-labVideo');
            if (worldVideo && !worldVideo.paused) worldVideo.pause();
        }
    }

    if (tabBtnAnimeWorld && tabBtnAnimeSalt) {
        tabBtnAnimeWorld.addEventListener('click', () => switchLabTab('animeworld'));
        tabBtnAnimeSalt.addEventListener('click', () => switchLabTab('animesalt'));
    }

    // ═══════════════════════════════════════════════════════════════
    // 2. MODULAR LAB SUITE FACTORY
    // ═══════════════════════════════════════════════════════════════
    function createLabSuite(config) {
        const p = config.prefix || '';
        const defaultReferer = config.defaultReferer || 'https://animesalt.cx/';
        const labName = config.name || 'HLS Lab';

        function el(id) {
            return document.getElementById(p + id);
        }

        // Application State
        const state = {
            traffic: [],
            currentFilter: 'all',
            mediaStreams: [],
            activeStreamUrl: null,
            activeReferer: defaultReferer,
            hls: null,
            audioContext: null,
            audioAnalyser: null,
            audioSourceNode: null,
            audioMeterAnimFrame: null,
            videoFragsCount: 0,
            audioFragsCount: 0,
            syncController: null
        };

        // DOM Elements
        const statusDot = el('statusDot');
        const statusText = el('statusText');
        const cookieCount = el('cookieCount');
        const clearSessionBtn = el('clearSessionBtn');
        const topResetDashboardBtn = el('topResetDashboardBtn');
        const challengeBanner = el('challengeBanner');
        const challengeMessage = el('challengeMessage');

        const fetchForm = el('fetchForm');
        const targetUrlInput = el('targetUrl');
        const headedCheck = el('headedCheck');
        const autoMediaCheck = el('autoMediaCheck');
        const fetchBtn = el('fetchBtn');
        const resetDashboardBtn = el('resetDashboardBtn');
        const activeUrlDisplay = el('activeUrlDisplay');

        const mediaSpotlightCard = el('mediaSpotlightCard');
        const mediaStreamCount = el('mediaStreamCount');
        const mediaList = el('mediaList');

        const labStreamUrlInput = el('labStreamUrl');
        const loadLabStreamBtn = el('loadLabStreamBtn');
        const analyzeManifestBtn = el('analyzeManifestBtn');
        const useProxyToggle = el('useProxyToggle');
        const labVideo = el('labVideo');
        const labAudio = el('labAudio');
        const playerOverlay = el('playerOverlay');
        const playerSpinner = el('playerSpinner');
        const overlayMsg = el('overlayMsg');

        const qualitySelect = el('qualitySelect');
        const audioSelect = el('audioSelect');
        const subtitleSelect = el('subtitleSelect');

        const protoQualityBadge = el('protoQualityBadge');
        const protoQualityList = el('protoQualityList');
        const protoQualityLinkRow = el('protoQualityLinkRow');
        const protoQualityLinkInput = el('protoQualityLinkInput');
        const copyQualityLinkBtn = el('copyQualityLinkBtn');

        const protoAudioBadge = el('protoAudioBadge');
        const protoAudioList = el('protoAudioList');
        const protoAudioLinkRow = el('protoAudioLinkRow');
        const protoAudioLinkInput = el('protoAudioLinkInput');
        const copyAudioLinkBtn = el('copyAudioLinkBtn');

        const protoSyncStatus = el('protoSyncStatus');
        const protoDriftMs = el('protoDriftMs');
        const protoTimeReadout = el('protoTimeReadout');

        const diagPlaylistDetected = el('diagPlaylistDetected');
        const diagPlaylistLoaded = el('diagPlaylistLoaded');
        const diagManifestParsed = el('diagManifestParsed');
        const diagVideoVariants = el('diagVideoVariants');
        const diagAudioTracks = el('diagAudioTracks');
        const diagVideoFrags = el('diagVideoFrags');
        const diagAudioFrags = el('diagAudioFrags');
        const diagVideoDecoding = el('diagVideoDecoding');
        const diagAudioOutput = el('diagAudioOutput');
        const diagOverallStatus = el('diagOverallStatus');
        const audioLevelDb = el('audioLevelDb');
        const meterFill = el('meterFill');

        const analyzerBox = el('analyzerBox');
        const archBadge = el('archBadge');
        const archDesc = el('archDesc');
        const variantsTableBody = el('variantsTableBody');
        const audioTableBody = el('audioTableBody');

        const http403Box = el('http403Box');
        const diag403Url = el('diag403Url');
        const diag403ReasonsList = el('diag403ReasonsList');

        const trafficTableBody = el('trafficTableBody');
        const countAll = el('countAll');
        const countMedia = el('countMedia');
        const countBlob = el('countBlob');
        const countXhr = el('countXhr');

        const consoleBox = el('consoleBox');
        const clearLogsBtn = el('clearLogsBtn');

        // Format duration helper
        function formatDuration(sec) {
            if (isNaN(sec) || sec === Infinity) return '00:00.000';
            const m = Math.floor(sec / 60);
            const s = Math.floor(sec % 60);
            const ms = Math.floor((sec % 1) * 1000);
            return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(ms).padStart(3, '0')}`;
        }

        // Diagnostics helper
        function setDiagState(element, stateType, text) {
            if (!element) return;
            element.className = 'diag-item ' + stateType;
            const val = element.querySelector('.diag-val');
            if (val) val.textContent = text;
        }

        function resetDiagnostics() {
            setDiagState(diagPlaylistDetected, '', 'No');
            setDiagState(diagPlaylistLoaded, '', 'No');
            setDiagState(diagManifestParsed, '', 'No');
            setDiagState(diagVideoVariants, '', '0');
            setDiagState(diagAudioTracks, '', '0');
            setDiagState(diagVideoFrags, '', '0 loaded');
            setDiagState(diagAudioFrags, '', '0 loaded');
            setDiagState(diagVideoDecoding, '', 'Waiting...');
            setDiagState(diagAudioOutput, '', 'Inactive');
            setDiagState(diagOverallStatus, '', 'IDLE');
            if (audioLevelDb) audioLevelDb.textContent = 'Mute / No Audio';
            if (meterFill) meterFill.style.width = '0%';
            state.videoFragsCount = 0;
            state.audioFragsCount = 0;
        }

        // Sync Engine Initialization
        function initSyncEngine() {
            if (window.DualTrackSyncController && labVideo && labAudio) {
                if (state.syncController) {
                    try { state.syncController.destroy(); } catch (_) {}
                }
                state.syncController = new window.DualTrackSyncController(labVideo, labAudio, {
                    debug: true,
                    driftThresholdSnap: 0.04, // >40ms snap immediately
                    checkIntervalMs: 50,      // 50ms precision detector
                    onSyncUpdate: ({ drift, status, vTime, aTime, rate }) => {
                        if (protoTimeReadout && labVideo.duration) {
                            protoTimeReadout.textContent = `${formatDuration(vTime)} / ${formatDuration(labVideo.duration)}`;
                        }
                        if (protoDriftMs) {
                            const ms = Math.round(drift * 1000);
                            protoDriftMs.textContent = `(${ms >= 0 ? '+' : ''}${ms} ms drift)`;
                        }
                        if (protoSyncStatus) {
                            let badgeClass = 'sync-status in-sync';
                            let text = `Locked & Synced (${formatDuration(vTime)})`;
                            if (status === 'SEEKING') {
                                badgeClass = 'sync-status seeking';
                                text = `Seeking to ${formatDuration(vTime)}...`;
                            } else if (status === 'SLOWING_AUDIO') {
                                badgeClass = 'sync-status drift';
                                text = `Catch-up (-5% speed)`;
                            } else if (status === 'SPEEDING_AUDIO') {
                                badgeClass = 'sync-status drift';
                                text = `Catch-up (+5% speed)`;
                            } else if (status === 'SNAPPED_IN_SYNC') {
                                badgeClass = 'sync-status in-sync';
                                text = `PTS Re-aligned (<40ms)`;
                            }
                            protoSyncStatus.className = badgeClass;
                            protoSyncStatus.textContent = text;
                        }
                    },
                    onBufferingChange: (isBuffering, cause) => {
                        if (isBuffering) {
                            setDiagState(diagOverallStatus, 'warn', `BUFFERING (${cause ? cause.toUpperCase() : 'PAIR'})`);
                            if (playerSpinner) playerSpinner.style.display = 'block';
                            if (playerOverlay) playerOverlay.classList.remove('hidden');
                            if (protoSyncStatus) {
                                protoSyncStatus.className = 'sync-status seeking';
                                protoSyncStatus.textContent = `Buffering (${cause})...`;
                            }
                        } else {
                            setDiagState(diagOverallStatus, 'pass', 'PLAYING');
                            if (playerSpinner) playerSpinner.style.display = 'none';
                            if (playerOverlay) playerOverlay.classList.add('hidden');
                        }
                    }
                });
            }
        }

        // User Gesture Audio & Speaker Unlocker
        function unlockAudio() {
            if (labVideo) {
                labVideo.muted = false;
                labVideo.volume = 1.0;
            }
            if (state.audioContext && state.audioContext.state === 'suspended') {
                state.audioContext.resume().then(() => {
                    console.log(`[Audio ${labName}] AudioContext resumed to 'running'. Output to physical speakers active.`);
                }).catch(err => {
                    console.warn(`[Audio ${labName}] AudioContext resume error:`, err);
                });
            }
        }

        // Web Audio API Real-time Audio Level Meter
        function initWebAudioMeter() {
            if (state.audioContext) {
                unlockAudio();
                return;
            }
            try {
                const AudioCtx = window.AudioContext || window.webkitAudioContext;
                state.audioContext = new AudioCtx();
                state.audioAnalyser = state.audioContext.createAnalyser();
                state.audioAnalyser.fftSize = 256;

                state.audioSourceNode = state.audioContext.createMediaElementSource(labVideo);
                state.audioSourceNode.connect(state.audioAnalyser);
                state.audioAnalyser.connect(state.audioContext.destination);

                unlockAudio();
                monitorAudioSignal();
            } catch (e) {
                console.warn(`[WebAudio ${labName}] init skipped:`, e.message);
            }
        }

        function monitorAudioSignal() {
            if (!state.audioAnalyser) return;
            const dataArray = new Uint8Array(state.audioAnalyser.frequencyBinCount);

            function updateMeter() {
                state.audioAnalyser.getByteFrequencyData(dataArray);
                let sum = 0;
                for (let i = 0; i < dataArray.length; i++) {
                    sum += dataArray[i];
                }
                const average = sum / dataArray.length;
                const percentage = Math.min(100, Math.round((average / 128) * 100));

                if (meterFill) meterFill.style.width = percentage + '%';

                if (labVideo && !labVideo.paused && labVideo.currentTime > 0) {
                    if (percentage > 2) {
                        if (audioLevelDb) audioLevelDb.textContent = `Active Sound (${percentage}% volume)`;
                        setDiagState(diagAudioOutput, 'pass', `Active (${percentage}%)`);
                    } else {
                        if (audioLevelDb) audioLevelDb.textContent = 'Silent (0% - No Audio Detected)';
                        setDiagState(diagAudioOutput, 'warn', 'MUTE / SILENT');
                    }
                } else {
                    if (audioLevelDb) audioLevelDb.textContent = 'Paused / Idle';
                    if (meterFill) meterFill.style.width = '0%';
                }

                state.audioMeterAnimFrame = requestAnimationFrame(updateMeter);
            }

            updateMeter();
        }

        // Determine authentic upstream CDN referer
        function resolveStreamReferer(streamUrl, candidateReferer) {
            const urlStr = (streamUrl || '').toLowerCase();
            const cand = (candidateReferer || '').toLowerCase();
            if (urlStr.includes('zephyrix') || urlStr.includes('zn-grid') || cand.includes('animeworld') || defaultReferer.includes('zephyrix')) {
                return 'https://play.zephyrix.org/';
            }
            if (urlStr.includes('ravok') || urlStr.includes('as-cdn') || cand.includes('animesalt') || defaultReferer.includes('animesalt')) {
                return 'https://animesalt.cx/';
            }
            return candidateReferer || defaultReferer;
        }

        // Load & Play HLS Stream
        function loadHlsStream(streamUrl, referer = state.activeReferer) {
            if (!streamUrl) return;

            // Destroy existing Hls instance
            if (state.hls) {
                state.hls.destroy();
                state.hls = null;
            }

            initSyncEngine();
            resetDiagnostics();
            if (analyzerBox) analyzerBox.style.display = 'none';
            if (http403Box) http403Box.style.display = 'none';

            state.activeStreamUrl = streamUrl;
            if (labStreamUrlInput) labStreamUrlInput.value = streamUrl;

            const streamReferer = resolveStreamReferer(streamUrl, referer);
            const useProxy = useProxyToggle ? useProxyToggle.checked : true;
            const playUrl = useProxy
                ? `/api/proxy-hls?url=${encodeURIComponent(streamUrl)}&referer=${encodeURIComponent(streamReferer)}`
                : streamUrl;

            setDiagState(diagPlaylistDetected, 'pass', 'Yes');
            setDiagState(diagPlaylistLoaded, 'warn', 'Loading manifest...');
            setDiagState(diagOverallStatus, 'warn', 'BUFFERING');

            if (playerOverlay) playerOverlay.classList.remove('hidden');
            if (playerSpinner) playerSpinner.style.display = 'block';
            if (overlayMsg) overlayMsg.textContent = useProxy ? 'Loading stream through HLS Proxy...' : 'Loading direct stream...';

            if (window.Hls && window.Hls.isSupported()) {
                const hls = new window.Hls({
                    debug: false,
                    enableWorker: true,
                    lowLatencyMode: true,
                    maxBufferLength: 30,
                    maxMaxBufferLength: 60
                });
                state.hls = hls;

                hls.attachMedia(labVideo);

                hls.on(window.Hls.Events.MEDIA_ATTACHED, () => {
                    hls.loadSource(playUrl);
                });

                hls.on(window.Hls.Events.MANIFEST_LOADED, () => {
                    setDiagState(diagPlaylistLoaded, 'pass', 'Loaded (HTTP 200)');
                });

                hls.on(window.Hls.Events.MANIFEST_PARSED, (event, data) => {
                    setDiagState(diagManifestParsed, 'pass', 'Valid Manifest');
                    setDiagState(diagVideoVariants, 'pass', `${data.levels.length} detected`);

                    // Populate Select Dropdown
                    if (qualitySelect) {
                        qualitySelect.innerHTML = '<option value="-1">Auto (ABR Mode)</option>';
                        data.levels.forEach((level, idx) => {
                            const opt = document.createElement('option');
                            opt.value = idx;
                            const res = level.height ? `${level.height}p` : `${level.width}x${level.height}`;
                            const kbps = level.bitrate ? `${Math.round(level.bitrate / 1000)} kbps` : '';
                            opt.textContent = `${res} (${kbps})`;
                            qualitySelect.appendChild(opt);
                        });
                        qualitySelect.disabled = false;
                    }

                    // Render Single-Selection Video Quality Box
                    function renderProtoQualityButtons() {
                        if (!protoQualityList) return;
                        protoQualityList.innerHTML = '';

                        // 1. Auto ABR Mode Card
                        const isAuto = hls.currentLevel === -1;
                        const autoCard = document.createElement('div');
                        autoCard.className = `selector-item ${isAuto ? 'selected' : ''}`;
                        autoCard.innerHTML = `
                            <div class="item-left">
                                <span class="radio-circle"><span class="radio-dot"></span></span>
                                <span class="item-label">⚡ Auto (ABR Dynamic)</span>
                            </div>
                            <span class="item-meta">Adaptive Bandwidth</span>
                            ${isAuto ? '<span class="active-check">✓ Active</span>' : ''}
                        `;
                        autoCard.onclick = () => {
                            if (state.syncController) {
                                state.syncController.switchVideoQuality(() => {
                                    hls.currentLevel = -1;
                                    if (qualitySelect) qualitySelect.value = -1;
                                });
                            } else {
                                hls.currentLevel = -1;
                                if (qualitySelect) qualitySelect.value = -1;
                            }
                            if (protoQualityBadge) protoQualityBadge.textContent = 'Auto (ABR Mode)';
                            if (protoQualityLinkRow) protoQualityLinkRow.style.display = 'none';
                            renderProtoQualityButtons();
                        };
                        protoQualityList.appendChild(autoCard);

                        // 2. Video Variants (1080p, 720p, 480p, 360p, 240p)
                        data.levels.forEach((lvl, idx) => {
                            const isSelected = hls.currentLevel === idx;
                            const resLabel = lvl.height ? `${lvl.height}p` : `${lvl.width}x${lvl.height}`;
                            const kbps = lvl.bitrate ? `${Math.round(lvl.bitrate / 1000)} kbps` : '';

                            let badgeDesc = '';
                            if (lvl.height >= 1080) badgeDesc = 'Full HD';
                            else if (lvl.height >= 720) badgeDesc = 'HD High';
                            else if (lvl.height >= 480) badgeDesc = 'Standard SD';
                            else badgeDesc = 'Data Saver';

                            const card = document.createElement('div');
                            card.className = `selector-item ${isSelected ? 'selected' : ''}`;
                            card.innerHTML = `
                                <div class="item-left">
                                    <span class="radio-circle"><span class="radio-dot"></span></span>
                                    <span class="item-label">🎞️ ${resLabel} (${badgeDesc})</span>
                                </div>
                                <span class="item-meta">${kbps}</span>
                                ${isSelected ? '<span class="active-check">✓ Active</span>' : ''}
                            `;

                            card.onclick = () => {
                                if (state.syncController) {
                                    state.syncController.switchVideoQuality(() => {
                                        hls.currentLevel = idx;
                                        if (qualitySelect) qualitySelect.value = idx;
                                    });
                                } else {
                                    hls.currentLevel = idx;
                                    if (qualitySelect) qualitySelect.value = idx;
                                }
                                if (protoQualityBadge) protoQualityBadge.textContent = `${resLabel} (${kbps})`;

                                const lvlUrl = lvl.url || (lvl.details ? lvl.details.url : '');
                                if (lvlUrl && protoQualityLinkRow) {
                                    protoQualityLinkRow.style.display = 'flex';
                                    if (protoQualityLinkInput) protoQualityLinkInput.value = lvlUrl;
                                }
                                renderProtoQualityButtons();
                            };
                            protoQualityList.appendChild(card);
                        });
                    }

                    renderProtoQualityButtons();

                    // Render Single-Selection Audio Language Box
                    function updateAudioTracksUI(tracks) {
                        const audioTracks = tracks || hls.audioTracks || [];
                        setDiagState(diagAudioTracks, audioTracks.length > 0 ? 'pass' : 'warn', `${audioTracks.length} detected`);

                        if (audioSelect) audioSelect.innerHTML = '';
                        if (protoAudioList) protoAudioList.innerHTML = '';

                        if (audioTracks.length === 0) {
                            if (audioSelect) audioSelect.innerHTML = '<option value="-1">Multiplexed / Default Audio</option>';
                            if (protoAudioList) protoAudioList.innerHTML = '<div class="p-2 text-muted text-xs italic">Embedded / Multiplexed Audio in Video</div>';
                            if (protoAudioBadge) protoAudioBadge.textContent = 'Embedded Audio';
                            if (protoAudioLinkRow) protoAudioLinkRow.style.display = 'none';
                        } else {
                            audioTracks.forEach((track, idx) => {
                                const lang = track.lang ? track.lang.toUpperCase() : '';
                                let flag = '🔊';
                                if (lang === 'JPN') flag = '🇯🇵';
                                else if (lang === 'ENG') flag = '🇬🇧';
                                else if (lang === 'HIN') flag = '🇮🇳';
                                else if (lang === 'TEL' || lang === 'TAM') flag = '🇮🇳';

                                const label = `${flag} ${track.name || 'Track ' + (idx + 1)} [${lang}]`;

                                if (audioSelect) {
                                    const opt = document.createElement('option');
                                    opt.value = idx;
                                    opt.textContent = `${label} ${track.default ? '(Default)' : ''}`;
                                    if (idx === hls.audioTrack) opt.selected = true;
                                    audioSelect.appendChild(opt);
                                }

                                if (protoAudioList) {
                                    const isSelected = idx === hls.audioTrack;
                                    const card = document.createElement('div');
                                    card.className = `selector-item ${isSelected ? 'selected audio-selected' : ''}`;
                                    card.innerHTML = `
                                        <div class="item-left">
                                            <span class="radio-circle"><span class="radio-dot"></span></span>
                                            <span class="item-label">${label}</span>
                                        </div>
                                        <span class="item-meta">${track.default ? 'Default Track' : 'Dubbed Audio'}</span>
                                        ${isSelected ? '<span class="active-check">✓ Active Voice</span>' : ''}
                                    `;

                                    card.onclick = () => {
                                        // Strict single-audio invariant: mute and halt secondary audio element
                                        if (labAudio) {
                                            labAudio.pause();
                                            labAudio.removeAttribute('src');
                                            labAudio.src = '';
                                        }

                                        if (state.syncController) {
                                            state.syncController.setSplitMode(false);
                                            state.syncController.switchAudioTrack(() => {
                                                hls.audioTrack = idx;
                                                if (audioSelect) audioSelect.value = idx;
                                            });
                                        } else {
                                            hls.audioTrack = idx;
                                            if (audioSelect) audioSelect.value = idx;
                                        }

                                        if (protoAudioBadge) protoAudioBadge.textContent = label;
                                        const aUrl = track.url || '';
                                        if (aUrl && protoAudioLinkRow) {
                                            protoAudioLinkRow.style.display = 'flex';
                                            if (protoAudioLinkInput) protoAudioLinkInput.value = aUrl;
                                        }
                                        updateAudioTracksUI(audioTracks);
                                    };
                                    protoAudioList.appendChild(card);
                                }
                            });
                        }
                        if (audioSelect) audioSelect.disabled = audioTracks.length === 0;
                    }

                    updateAudioTracksUI(hls.audioTracks);

                    hls.on(window.Hls.Events.AUDIO_TRACKS_UPDATED, (event, d) => {
                        updateAudioTracksUI(d.audioTracks);
                    });

                    hls.on(window.Hls.Events.AUDIO_TRACK_SWITCHED, (event, d) => {
                        const track = hls.audioTracks[d.id];
                        const trackName = track ? `${track.name} [${track.lang ? track.lang.toUpperCase() : ''}]` : `Track ${d.id}`;
                        setDiagState(diagAudioTracks, 'pass', `Active: ${trackName}`);
                        if (protoAudioBadge) protoAudioBadge.textContent = trackName;
                        if (audioSelect) audioSelect.value = d.id;
                        updateAudioTracksUI(hls.audioTracks);
                    });

                    // Subtitles
                    const subTracks = hls.subtitleTracks || [];
                    if (subtitleSelect) {
                        subtitleSelect.innerHTML = '<option value="-1">Disabled</option>';
                        subTracks.forEach((sub, idx) => {
                            const opt = document.createElement('option');
                            opt.value = idx;
                            opt.textContent = `${sub.lang ? `[${sub.lang}] ` : ''}${sub.name || 'Sub ' + (idx + 1)}`;
                            subtitleSelect.appendChild(opt);
                        });
                        subtitleSelect.disabled = subTracks.length === 0;
                    }

                    if (playerSpinner) playerSpinner.style.display = 'none';
                    if (playerOverlay) playerOverlay.classList.remove('hidden');
                    if (overlayMsg) overlayMsg.textContent = 'Stream loaded & ready. Click Play to start playback.';
                    labVideo.pause();

                    // Analyze Manifest Structure
                    analyzePlaylistManifest(streamUrl, referer);
                });

                hls.on(window.Hls.Events.FRAG_LOADED, (event, d) => {
                    if (d.frag.type === 'audio') {
                        state.audioFragsCount++;
                        setDiagState(diagAudioFrags, 'pass', `${state.audioFragsCount} frags`);
                    } else {
                        state.videoFragsCount++;
                        setDiagState(diagVideoFrags, 'pass', `${state.videoFragsCount} frags`);
                    }
                });

                hls.on(window.Hls.Events.LEVEL_SWITCHED, (event, d) => {
                    if (qualitySelect && qualitySelect.value === '-1') {
                        const level = hls.levels[d.level];
                        if (level) setDiagState(diagVideoVariants, 'pass', `Auto: ${level.height}p`);
                    }
                });

                hls.on(window.Hls.Events.ERROR, (event, d) => {
                    console.error(`[${labName} Hls Error]`, d);
                    if (d.response && d.response.code === 403) {
                        setDiagState(diagPlaylistLoaded, 'fail', 'HTTP 403 Forbidden');
                        setDiagState(diagOverallStatus, 'fail', 'ERROR (403)');
                        trigger403Diagnosis(streamUrl, referer);
                    } else if (d.fatal) {
                        setDiagState(diagOverallStatus, 'fail', `FATAL: ${d.details}`);
                        if (overlayMsg) overlayMsg.textContent = `Playback error: ${d.details}`;
                        if (playerOverlay) playerOverlay.classList.remove('hidden');
                        if (playerSpinner) playerSpinner.style.display = 'none';

                        switch (d.type) {
                            case window.Hls.ErrorTypes.NETWORK_ERROR:
                                hls.startLoad();
                                break;
                            case window.Hls.ErrorTypes.MEDIA_ERROR:
                                hls.recoverMediaError();
                                break;
                            default:
                                hls.destroy();
                                break;
                        }
                    }
                });
            } else if (labVideo.canPlayType('application/vnd.apple.mpegurl')) {
                labVideo.src = playUrl;
                labVideo.addEventListener('loadedmetadata', () => {
                    setDiagState(diagPlaylistLoaded, 'pass', 'Native HLS Loaded');
                    setDiagState(diagManifestParsed, 'pass', 'Native Parser');
                    if (playerSpinner) playerSpinner.style.display = 'none';
                    if (playerOverlay) playerOverlay.classList.remove('hidden');
                    if (overlayMsg) overlayMsg.textContent = 'Stream loaded & ready. Click Play to start playback.';
                    labVideo.pause();
                });
            } else {
                if (overlayMsg) overlayMsg.textContent = 'HLS is not supported in this browser environment.';
                setDiagState(diagOverallStatus, 'fail', 'NO_HLS_SUPPORT');
            }

            initWebAudioMeter();
        }

        // Lab Video Event Listeners
        if (labVideo) {
            labVideo.addEventListener('play', unlockAudio);
            labVideo.addEventListener('playing', () => {
                unlockAudio();
                setDiagState(diagOverallStatus, 'pass', 'PLAYING');
                setDiagState(diagVideoDecoding, 'pass', `Active (${labVideo.videoWidth}x${labVideo.videoHeight})`);
                if (playerOverlay) playerOverlay.classList.add('hidden');
            });

            labVideo.addEventListener('pause', () => {
                if (!labVideo.seeking && (!state.syncController || !state.syncController.isSeeking)) {
                    setDiagState(diagOverallStatus, 'warn', 'PAUSED');
                }
            });

            labVideo.addEventListener('waiting', () => {
                setDiagState(diagOverallStatus, 'warn', 'WAITING / BUFFERING');
                if (playerSpinner) playerSpinner.style.display = 'block';
                if (playerOverlay) playerOverlay.classList.remove('hidden');
                if (overlayMsg) overlayMsg.textContent = 'Buffering stream...';
            });
        }

        // Structural Manifest Analysis
        async function analyzePlaylistManifest(url, referer) {
            if (!url) return;
            try {
                const res = await fetch('/api/analyze-playlist', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ url, referer: referer || state.activeReferer })
                });
                const json = await res.json();
                if (!json.success || !json.analysis) return;

                const a = json.analysis;
                if (analyzerBox) analyzerBox.style.display = 'block';
                if (archBadge) archBadge.textContent = a.audioArchitecture || (a.isMaster ? 'MASTER MANIFEST' : 'SINGLE STREAM');
                if (archDesc) archDesc.textContent = `Manifest analysis detected ${a.variantCount || 0} Video Variant(s) and ${a.audioRenditionCount || 0} Audio Track(s).`;

                if (variantsTableBody && a.variants) {
                    variantsTableBody.innerHTML = '';
                    a.variants.forEach(v => {
                        const tr = document.createElement('tr');
                        tr.innerHTML = `
                            <td><span class="badge badge-blue">${v.resolutionString || 'Auto'}</span></td>
                            <td>${v.bandwidth ? v.bandwidth.toLocaleString() + ' bps' : 'N/A'}</td>
                            <td>${v.averageBandwidth ? v.averageBandwidth.toLocaleString() + ' bps' : 'N/A'}</td>
                            <td>${v.frameRate || 'N/A'}</td>
                            <td><code>${v.codecs || 'N/A'}</code></td>
                            <td><span class="url-cell" title="${v.uri || ''}">${v.uri || 'N/A'}</span></td>
                        `;
                        variantsTableBody.appendChild(tr);
                    });
                }

                if (audioTableBody && a.audioRenditions) {
                    audioTableBody.innerHTML = '';
                    a.audioRenditions.forEach(track => {
                        const tr = document.createElement('tr');
                        tr.innerHTML = `
                            <td>${track.groupId || 'audio'}</td>
                            <td><strong>${track.name || 'Default'}</strong></td>
                            <td><span class="badge badge-purple">${(track.language || 'UND').toUpperCase()}</span></td>
                            <td>${track.default ? '✓ Yes' : 'No'}</td>
                            <td>${track.autoselect ? '✓ Yes' : 'No'}</td>
                            <td>${track.channels || '2'}</td>
                            <td><span class="url-cell" title="${track.uri || ''}">${track.uri || 'Embedded'}</span></td>
                        `;
                        audioTableBody.appendChild(tr);
                    });
                }
            } catch (err) {
                console.warn(`[${labName}] manifest analysis error:`, err);
            }
        }

        // HTTP 403 Diagnostics
        async function trigger403Diagnosis(url, referer) {
            if (!url) return;
            try {
                const res = await fetch('/api/diagnose-403', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ url, referer: referer || state.activeReferer })
                });
                const json = await res.json();
                if (!json.diagnosis) return;

                if (http403Box) http403Box.style.display = 'block';
                if (diag403Url) diag403Url.textContent = url;
                if (diag403ReasonsList) {
                    diag403ReasonsList.innerHTML = '';
                    json.diagnosis.forEach(issue => {
                        const div = document.createElement('div');
                        div.className = 'diag-reason-item';
                        div.innerHTML = `
                            <div class="reason-title">
                                <span class="tag tag-${issue.severity.toLowerCase()}">${issue.severity}</span>
                                <strong>${issue.title}</strong>
                            </div>
                            <p class="reason-detail">${issue.detail}</p>
                            <div class="reason-res"><strong>Resolution:</strong> ${issue.resolution}</div>
                        `;
                        diag403ReasonsList.appendChild(div);
                    });
                }
            } catch (_) {}
        }

        // Render Spotlight Media Streams
        function renderMediaStreams() {
            if (!mediaList || !mediaStreamCount) return;
            mediaStreamCount.textContent = `${state.mediaStreams.length} Found`;

            if (state.mediaStreams.length === 0) {
                mediaList.innerHTML = '<div class="empty-state">No streaming media captured yet. Run a fetch operation above.</div>';
                return;
            }

            mediaList.innerHTML = '';
            state.mediaStreams.forEach((stream, idx) => {
                const card = document.createElement('div');
                card.className = `media-item ${stream.isMaster ? 'master-stream' : ''} ${stream.isAudio ? 'audio-stream' : ''}`;

                let badgeClass = 'badge-blue';
                if (stream.isMaster) badgeClass = 'badge-master';
                else if (stream.isAudio) badgeClass = 'badge-purple';

                card.innerHTML = `
                    <div class="media-item-header">
                        <span class="media-type-badge ${badgeClass}">${stream.label || stream.type}</span>
                        <span class="media-url truncate" title="${stream.url}">${stream.url}</span>
                    </div>
                    <div class="media-item-actions">
                        <button class="btn btn-sm btn-primary test-stream-btn" data-url="${stream.url}">
                            ▶ Test in Lab
                        </button>
                        <button class="btn btn-sm btn-secondary copy-stream-btn" data-url="${stream.url}">
                            📋 Copy Link
                        </button>
                    </div>
                `;

                card.querySelector('.test-stream-btn').onclick = () => {
                    loadHlsStream(stream.url, state.activeReferer);
                };

                card.querySelector('.copy-stream-btn').onclick = (e) => {
                    navigator.clipboard.writeText(stream.url);
                    e.target.textContent = 'Copied!';
                    setTimeout(() => { e.target.textContent = '📋 Copy Link'; }, 2000);
                };

                mediaList.appendChild(card);
            });
        }

        // Render Traffic Table
        function renderTraffic() {
            if (!trafficTableBody) return;
            const filtered = state.traffic.filter(r => {
                if (state.currentFilter === 'all') return true;
                if (state.currentFilter === 'media') return r.category === 'media';
                if (state.currentFilter === 'blob') return r.isBlob || r.category === 'blob';
                if (state.currentFilter === 'xhr') return r.category === 'xhr';
                return true;
            });

            if (countAll) countAll.textContent = state.traffic.length;
            if (countMedia) countMedia.textContent = state.traffic.filter(r => r.category === 'media').length;
            if (countBlob) countBlob.textContent = state.traffic.filter(r => r.isBlob || r.category === 'blob').length;
            if (countXhr) countXhr.textContent = state.traffic.filter(r => r.category === 'xhr').length;

            if (filtered.length === 0) {
                trafficTableBody.innerHTML = '<tr class="empty-row"><td colspan="4">No requests matching filter.</td></tr>';
                return;
            }

            trafficTableBody.innerHTML = '';
            filtered.slice(-50).reverse().forEach(req => {
                const tr = document.createElement('tr');
                let statusBadge = '<span class="status-pill status-wait">...</span>';
                if (req.status) {
                    if (req.status === 200) statusBadge = '<span class="status-pill status-200">200</span>';
                    else if (req.status === 403) statusBadge = '<span class="status-pill status-403">403</span>';
                    else statusBadge = `<span class="status-pill status-other">${req.status}</span>`;
                }

                tr.innerHTML = `
                    <td><strong>${req.method}</strong></td>
                    <td><span class="cat-pill cat-${req.category || 'other'}">${req.category || 'other'}</span></td>
                    <td>${statusBadge}</td>
                    <td><span class="traffic-url truncate" title="${req.url}">${req.url}</span></td>
                `;
                trafficTableBody.appendChild(tr);
            });
        }

        function logConsole(msg) {
            if (!consoleBox) return;
            const line = document.createElement('div');
            line.className = 'log-line';
            line.textContent = `[${new Date().toLocaleTimeString()}] ${msg}`;
            consoleBox.appendChild(line);
            consoleBox.scrollTop = consoleBox.scrollHeight;
        }

        // Full Lab Reset
        function resetLab() {
            if (state.hls) {
                state.hls.destroy();
                state.hls = null;
            }
            if (state.syncController) {
                try { state.syncController.destroy(); } catch (_) {}
                state.syncController = null;
            }
            if (labVideo) {
                labVideo.pause();
                labVideo.removeAttribute('src');
                labVideo.load();
            }
            if (labAudio) {
                labAudio.pause();
                labAudio.removeAttribute('src');
                labAudio.load();
            }

            state.traffic = [];
            state.mediaStreams = [];
            state.activeStreamUrl = null;
            resetDiagnostics();

            if (mediaList) mediaList.innerHTML = '<div class="empty-state">No streaming media captured yet. Run a fetch operation above.</div>';
            if (mediaStreamCount) mediaStreamCount.textContent = '0 Found';
            if (trafficTableBody) trafficTableBody.innerHTML = '<tr class="empty-row"><td colspan="4">No requests intercepted yet. Start a fetch above.</td></tr>';
            if (analyzerBox) analyzerBox.style.display = 'none';
            if (http403Box) http403Box.style.display = 'none';
            if (protoQualityList) protoQualityList.innerHTML = '<span class="proto-hint">Available qualities will appear when stream loads...</span>';
            if (protoAudioList) protoAudioList.innerHTML = '<span class="proto-hint">Available audio tracks will appear when stream loads...</span>';
            if (protoQualityBadge) protoQualityBadge.textContent = 'Auto (ABR Mode)';
            if (protoAudioBadge) protoAudioBadge.textContent = 'Default Audio';
            if (protoQualityLinkRow) protoQualityLinkRow.style.display = 'none';
            if (protoAudioLinkRow) protoAudioLinkRow.style.display = 'none';
            if (playerOverlay) playerOverlay.classList.remove('hidden');
            if (playerSpinner) playerSpinner.style.display = 'none';
            if (overlayMsg) overlayMsg.textContent = 'Ready to load stream';
            if (labStreamUrlInput) labStreamUrlInput.value = '';

            logConsole(`Reset ${labName} completely. Ready for new stream test.`);
        }

        // Form Submit Fetch Handler
        if (fetchForm) {
            fetchForm.addEventListener('submit', async (e) => {
                e.preventDefault();
                const targetUrl = targetUrlInput ? targetUrlInput.value.trim() : '';
                if (!targetUrl) return;

                if (fetchBtn) {
                    fetchBtn.disabled = true;
                    fetchBtn.innerHTML = '<span class="spinner-sm"></span> Intercepting...';
                }
                if (activeUrlDisplay) activeUrlDisplay.textContent = targetUrl;
                state.activeReferer = resolveStreamReferer(targetUrl, defaultReferer);

                logConsole(`Triggering Chromium engine fetch for: ${targetUrl}...`);

                try {
                    const res = await fetch('/api/fetch', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                            url: targetUrl,
                            headed: headedCheck ? headedCheck.checked : true,
                            autoInteractMedia: autoMediaCheck ? autoMediaCheck.checked : true,
                            extractMedia: true
                        })
                    });

                    const data = await res.json();
                    if (data.success) {
                        logConsole(`Fetch completed! Captured ${data.mediaStreams ? data.mediaStreams.length : 0} media streams.`);
                        if (data.mediaStreams && data.mediaStreams.length > 0) {
                            state.mediaStreams = data.mediaStreams;
                            renderMediaStreams();

                            // Automatically load the master stream into the Playback Lab!
                            const master = data.mediaStreams.find(m => m.isMaster || m.url.includes('master.m3u8') || m.url.includes('master.txt')) || data.mediaStreams[0];
                            if (master) {
                                logConsole(`Auto-loading primary stream: ${master.label || master.url}`);
                                loadHlsStream(master.url, targetUrl);
                            }
                        }
                        if (data.interceptedRequests) {
                            state.traffic = data.interceptedRequests;
                            renderTraffic();
                        }
                    } else {
                        logConsole(`Fetch returned error: ${data.error || 'Unknown error'}`);
                    }
                } catch (err) {
                    logConsole(`Fetch request failure: ${err.message}`);
                } finally {
                    if (fetchBtn) {
                        fetchBtn.disabled = false;
                        fetchBtn.innerHTML = '<span id="fetchBtnIcon">🚀</span> Intercept Stream';
                    }
                }
            });
        }

        if (loadLabStreamBtn && labStreamUrlInput) {
            loadLabStreamBtn.addEventListener('click', () => {
                unlockAudio();
                const url = labStreamUrlInput.value.trim();
                if (url) loadHlsStream(url, state.activeReferer);
            });
        }

        // Global user interaction unmuting to guarantee audio reaches physical speakers
        document.addEventListener('click', unlockAudio, { passive: true });
        document.addEventListener('pointerdown', unlockAudio, { passive: true });

        if (analyzeManifestBtn && labStreamUrlInput) {
            analyzeManifestBtn.addEventListener('click', () => {
                const url = labStreamUrlInput.value.trim();
                if (url) analyzePlaylistManifest(url, state.activeReferer);
            });
        }

        if (resetDashboardBtn) resetDashboardBtn.addEventListener('click', resetLab);
        if (topResetDashboardBtn) topResetDashboardBtn.addEventListener('click', resetLab);

        if (copyQualityLinkBtn && protoQualityLinkInput) {
            copyQualityLinkBtn.addEventListener('click', () => {
                navigator.clipboard.writeText(protoQualityLinkInput.value);
                copyQualityLinkBtn.textContent = 'Copied!';
                setTimeout(() => { copyQualityLinkBtn.textContent = '📋 Copy'; }, 2000);
            });
        }

        if (copyAudioLinkBtn && protoAudioLinkInput) {
            copyAudioLinkBtn.addEventListener('click', () => {
                navigator.clipboard.writeText(protoAudioLinkInput.value);
                copyAudioLinkBtn.textContent = 'Copied!';
                setTimeout(() => { copyAudioLinkBtn.textContent = '📋 Copy'; }, 2000);
            });
        }

        if (clearLogsBtn && consoleBox) {
            clearLogsBtn.addEventListener('click', () => {
                consoleBox.innerHTML = '';
            });
        }

        return {
            state,
            loadHlsStream,
            renderMediaStreams,
            renderTraffic,
            logConsole,
            resetLab
        };
    }

    // ═══════════════════════════════════════════════════════════════
    // 3. INITIALIZE BOTH LABORATORIES INDEPENDENTLY
    // ═══════════════════════════════════════════════════════════════
    // Lab 1: AnimeWorld (Active Experiment, watchanimeworld.one)
    const animeWorldLab = createLabSuite({
        prefix: 'aw-',
        defaultUrl: 'https://watchanimeworld.one/episode/fullmetal-alchemist-brotherhood-1x1/',
        defaultReferer: 'https://play.zephyrix.org/',
        name: 'AnimeWorld'
    });

    // Lab 2: AnimeSalt (Preserved Baseline, animesalt.cx)
    const animeSaltLab = createLabSuite({
        prefix: '',
        defaultUrl: 'https://animesalt.cx/episode/solo-leveling-1x1/',
        defaultReferer: 'https://animesalt.cx/',
        name: 'AnimeSalt'
    });

    // ═══════════════════════════════════════════════════════════════
    // 4. SHARED SYSTEM EVENTS (SSE) & STATUS MONITORING
    // ═══════════════════════════════════════════════════════════════
    const eventSource = new EventSource('/api/events');

    eventSource.addEventListener('log', (e) => {
        try {
            const entry = JSON.parse(e.data);
            const msg = entry.message || entry;
            // Append to active lab console
            const isWorldActive = tabBtnAnimeWorld && tabBtnAnimeWorld.classList.contains('active');
            if (isWorldActive) {
                animeWorldLab.logConsole(msg);
            } else {
                animeSaltLab.logConsole(msg);
            }
        } catch (_) {}
    });

    eventSource.addEventListener('network_request', (e) => {
        try {
            const req = JSON.parse(e.data);
            const isWorldActive = tabBtnAnimeWorld && tabBtnAnimeWorld.classList.contains('active');
            const targetLab = isWorldActive ? animeWorldLab : animeSaltLab;

            const existing = targetLab.state.traffic.find(r => r.url === req.url && r.method === req.method);
            if (!existing) {
                targetLab.state.traffic.push(req);
                if (req.category === 'media' && !targetLab.state.mediaStreams.find(m => m.url === req.url)) {
                    targetLab.state.mediaStreams.push({
                        type: req.streamType || 'MEDIA_STREAM',
                        label: req.label || req.streamType,
                        isMaster: req.isMaster || false,
                        isAudio: req.isAudio || false,
                        url: req.url
                    });
                    targetLab.renderMediaStreams();
                }
                targetLab.renderTraffic();
            }
        } catch (_) {}
    });

    // Periodic System Status & Session Monitor
    async function checkSystemStatus() {
        try {
            const res = await fetch('/api/status');
            const json = await res.json();
            if (json.success) {
                const status = json.data.status || 'IDLE';
                const cookiesCount = json.data.cookiesCount || 0;

                ['', 'aw-'].forEach(prefix => {
                    const statusDot = document.getElementById(prefix + 'statusDot');
                    const statusText = document.getElementById(prefix + 'statusText');
                    const cookieCount = document.getElementById(prefix + 'cookieCount');

                    if (statusDot) {
                        statusDot.className = 'dot ' + status.toLowerCase();
                    }
                    if (statusText) {
                        statusText.textContent = status;
                    }
                    if (cookieCount) {
                        cookieCount.textContent = cookiesCount;
                    }
                });
            }
        } catch (_) {}
    }

    setInterval(checkSystemStatus, 3000);
    checkSystemStatus();
});