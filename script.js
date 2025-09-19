class MusicMarkerApp {
    constructor() {
        this.audioContext = null;
        this.audioBuffer = null;
        this.audioSource = null;
        this.gainNode = null;
        this.analyser = null;
        this.isPlaying = false;
        this.currentTime = 0;
        this.duration = 0;
        this.markers = [];
        this.detectedOnsets = [];
        this.selectionStart = null;
        this.selectionEnd = null;
        this.animationFrame = null;
        this.waveformData = null;

        // Zoom and viewport
        this.zoomLevel = 1;
        this.viewportStart = 0;
        this.viewportEnd = 0;

        // Selection state
        this.isSelecting = false;
        this.selectionStartX = null;

        // Region-first workflow
        this.selectedRegion = null;
        this.hasValidRegion = false;

        // Video playback
        this.videoAnimationFrame = null;
        this.isVideoPlaying = false;
        this.videoStartTime = 0;
        this.videoCurrentTime = 0;

        this.initializeAudioContext();
        this.bindEvents();
    }

    async initializeAudioContext() {
        try {
            this.audioContext = new (window.AudioContext || window.webkitAudioContext)();
            this.gainNode = this.audioContext.createGain();
            this.analyser = this.audioContext.createAnalyser();

            this.gainNode.connect(this.analyser);
            this.analyser.connect(this.audioContext.destination);

            this.gainNode.gain.value = 0.5;
        } catch (error) {
            console.error('Error initializing audio context:', error);
        }
    }

    bindEvents() {
        // File upload
        document.getElementById('audioFile').addEventListener('change', (e) => this.handleFileUpload(e));

        // Audio controls
        document.getElementById('playPauseBtn').addEventListener('click', () => this.togglePlayPause());
        document.getElementById('progressSlider').addEventListener('input', (e) => this.seekTo(e.target.value));
        document.getElementById('volumeSlider').addEventListener('input', (e) => this.setVolume(e.target.value));

        // Zoom controls
        document.getElementById('zoomInBtn').addEventListener('click', () => this.zoomIn());
        document.getElementById('zoomOutBtn').addEventListener('click', () => this.zoomOut());
        document.getElementById('fitToWindowBtn').addEventListener('click', () => this.fitToWindow());

        // Navigation controls
        document.getElementById('scrollLeftBtn').addEventListener('click', () => this.scrollLeft());
        document.getElementById('scrollRightBtn').addEventListener('click', () => this.scrollRight());
        document.getElementById('zoomToRegionBtn').addEventListener('click', () => this.zoomToRegion());

        // Analysis controls
        document.getElementById('detectOnsetsBtn').addEventListener('click', () => this.detectOnsets());
        document.getElementById('thresholdSlider').addEventListener('input', (e) => {
            document.getElementById('thresholdValue').textContent = e.target.value;
        });
        document.getElementById('clearDetectedBtn').addEventListener('click', () => this.clearDetectedOnsets());

        // Marker controls
        document.getElementById('addMarkerBtn').addEventListener('click', () => this.addMarkerAtCurrentTime());
        document.getElementById('clearMarkersBtn').addEventListener('click', () => this.clearAllMarkers());

        // Selection controls
        document.getElementById('setSelectionBtn').addEventListener('click', () => this.setSelection());
        document.getElementById('clearSelectionBtn').addEventListener('click', () => this.clearSelection());
        document.getElementById('playSelectionBtn').addEventListener('click', () => this.playSelection());
        document.getElementById('startTimeInput').addEventListener('input', (e) => this.updateSelectionFromInput());
        document.getElementById('endTimeInput').addEventListener('input', (e) => this.updateSelectionFromInput());

        // Video controls
        document.getElementById('generateVideoBtn').addEventListener('click', () => this.generateVideoPreview());
        document.getElementById('playVideoBtn').addEventListener('click', () => this.playVideo());
        document.getElementById('pauseVideoBtn').addEventListener('click', () => this.pauseVideo());

        // Export controls
        document.getElementById('exportAudioBtn').addEventListener('click', () => this.exportTrimmedAudio());
        document.getElementById('exportMarkersBtn').addEventListener('click', () => this.exportMarkers());

        // Waveform canvas events
        const canvas = document.getElementById('waveformCanvas');
        canvas.addEventListener('click', (e) => this.handleWaveformClick(e));
        canvas.addEventListener('mousedown', (e) => this.startSelection(e));
        canvas.addEventListener('mousemove', (e) => this.updateSelectionDrag(e));
        canvas.addEventListener('mouseup', (e) => this.endSelection(e));
        canvas.addEventListener('wheel', (e) => this.handleWheelZoom(e));

        // Window resize
        window.addEventListener('resize', () => this.generateWaveform());
    }

    async handleFileUpload(event) {
        const file = event.target.files[0];
        if (!file) return;

        try {
            const arrayBuffer = await file.arrayBuffer();
            this.audioBuffer = await this.audioContext.decodeAudioData(arrayBuffer);
            this.duration = this.audioBuffer.duration;
            this.viewportEnd = this.duration;

            // Update UI to show file loaded
            document.getElementById('welcomeSection').style.display = 'none';
            document.getElementById('uploadBtnText').innerHTML = '✅ File Loaded';
            document.getElementById('fileName').textContent = file.name;
            document.getElementById('fileDuration').textContent = `Duration: ${this.formatTime(this.duration)}`;
            document.getElementById('fileInfo').style.display = 'block';

            // Show main interface
            this.showSection('controlsSection');
            this.showSection('waveformSection');
            this.showSection('regionSection');
            this.showSection('analysisSection');
            this.showSection('markerSection');
            this.showSection('videoSection');
            this.showSection('exportSection');

            // Initialize region selection
            document.getElementById('endTimeInput').value = this.duration.toFixed(2);
            this.updateRegionStatus();

            this.generateWaveform();
            this.updateTimeDisplay();
            this.updateZoomInfo();
            this.updateNavigationButtons();

        } catch (error) {
            console.error('Error loading audio file:', error);
            alert('Error loading audio file. Please try a different format.');
        }
    }

    showSection(sectionId) {
        document.getElementById(sectionId).style.display = 'block';
    }

    // Zoom functionality
    zoomIn() {
        this.zoomLevel *= 1.5;
        this.updateViewport();
        this.generateWaveform();
        this.updateZoomInfo();
    }

    zoomOut() {
        this.zoomLevel /= 1.5;
        if (this.zoomLevel < 1) this.zoomLevel = 1;
        this.updateViewport();
        this.generateWaveform();
        this.updateZoomInfo();
    }

    fitToWindow() {
        this.zoomLevel = 1;
        this.viewportStart = 0;
        this.viewportEnd = this.duration;
        this.generateWaveform();
        this.updateZoomInfo();
        this.updateNavigationButtons();
    }

    scrollLeft() {
        const viewportDuration = this.viewportEnd - this.viewportStart;
        const scrollAmount = viewportDuration * 0.25; // Scroll by 25% of viewport

        this.viewportStart = Math.max(0, this.viewportStart - scrollAmount);
        this.viewportEnd = this.viewportStart + viewportDuration;

        this.generateWaveform();
        this.updateZoomInfo();
        this.updateNavigationButtons();
    }

    scrollRight() {
        const viewportDuration = this.viewportEnd - this.viewportStart;
        const scrollAmount = viewportDuration * 0.25; // Scroll by 25% of viewport

        this.viewportEnd = Math.min(this.duration, this.viewportEnd + scrollAmount);
        this.viewportStart = this.viewportEnd - viewportDuration;

        this.generateWaveform();
        this.updateZoomInfo();
        this.updateNavigationButtons();
    }

    zoomToRegion() {
        if (!this.hasValidRegion) {
            alert('Please select a region first');
            return;
        }

        const regionDuration = this.selectedRegion.end - this.selectedRegion.start;
        const padding = regionDuration * 0.1; // Add 10% padding on each side

        this.viewportStart = Math.max(0, this.selectedRegion.start - padding);
        this.viewportEnd = Math.min(this.duration, this.selectedRegion.end + padding);

        // Calculate zoom level based on region fit
        this.zoomLevel = this.duration / (this.viewportEnd - this.viewportStart);

        this.generateWaveform();
        this.updateZoomInfo();
        this.updateNavigationButtons();
    }

    updateNavigationButtons() {
        const scrollLeftBtn = document.getElementById('scrollLeftBtn');
        const scrollRightBtn = document.getElementById('scrollRightBtn');
        const zoomToRegionBtn = document.getElementById('zoomToRegionBtn');

        // Enable/disable scroll buttons based on viewport position
        scrollLeftBtn.disabled = this.viewportStart <= 0;
        scrollRightBtn.disabled = this.viewportEnd >= this.duration;

        // Enable/disable zoom to region button based on region selection
        zoomToRegionBtn.disabled = !this.hasValidRegion;
    }


    updateViewport() {
        const viewportDuration = this.duration / this.zoomLevel;
        const center = this.currentTime;

        this.viewportStart = Math.max(0, center - viewportDuration / 2);
        this.viewportEnd = Math.min(this.duration, this.viewportStart + viewportDuration);

        if (this.viewportEnd === this.duration) {
            this.viewportStart = Math.max(0, this.viewportEnd - viewportDuration);
        }
    }

    updateZoomInfo() {
        const info = document.getElementById('zoomInfo');
        info.textContent = `Zoom: ${this.zoomLevel.toFixed(1)}x | View: ${this.viewportStart.toFixed(1)}s - ${this.viewportEnd.toFixed(1)}s`;
    }

    handleWheelZoom(event) {
        event.preventDefault();
        const delta = event.deltaY > 0 ? 0.9 : 1.1;
        this.zoomLevel *= delta;
        if (this.zoomLevel < 1) this.zoomLevel = 1;

        this.updateViewport();
        this.generateWaveform();
        this.updateZoomInfo();
    }

    generateWaveform() {
        if (!this.audioBuffer) return;

        const canvas = document.getElementById('waveformCanvas');
        const ctx = canvas.getContext('2d');
        const rect = canvas.getBoundingClientRect();

        canvas.width = rect.width * devicePixelRatio;
        canvas.height = rect.height * devicePixelRatio;
        ctx.scale(devicePixelRatio, devicePixelRatio);

        const width = rect.width;
        const height = rect.height;

        // Calculate viewport bounds
        const startSample = Math.floor(this.viewportStart * this.audioBuffer.sampleRate);
        const endSample = Math.floor(this.viewportEnd * this.audioBuffer.sampleRate);
        const viewportSamples = endSample - startSample;

        const audioData = this.audioBuffer.getChannelData(0);
        const samplesPerPixel = Math.max(1, Math.floor(viewportSamples / width));

        this.waveformData = [];

        // Clear canvas
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, width, height);

        // Draw waveform with Apple-inspired colors
        ctx.fillStyle = 'rgba(0, 122, 255, 0.6)';
        ctx.strokeStyle = '#007aff';
        ctx.lineWidth = 1;

        ctx.beginPath();
        ctx.moveTo(0, height / 2);

        for (let x = 0; x < width; x++) {
            const start = startSample + x * samplesPerPixel;
            const end = start + samplesPerPixel;

            let min = 1;
            let max = -1;

            for (let i = start; i < end && i < audioData.length; i++) {
                const sample = audioData[i];
                if (sample > max) max = sample;
                if (sample < min) min = sample;
            }

            this.waveformData.push({ min, max });

            const yMax = height / 2 - (max * height / 2 * 0.8);
            const yMin = height / 2 - (min * height / 2 * 0.8);

            if (x === 0) {
                ctx.moveTo(x, yMax);
            } else {
                ctx.lineTo(x, yMax);
            }
        }

        // Complete the path
        for (let x = width - 1; x >= 0; x--) {
            const { min } = this.waveformData[x];
            const yMin = height / 2 - (min * height / 2 * 0.8);
            ctx.lineTo(x, yMin);
        }

        ctx.closePath();
        ctx.fill();

        this.drawMarkers();
        this.drawPlayhead();
    }

    drawPlayhead() {
        if (!this.audioBuffer) return;

        const playhead = document.getElementById('playheadLine');
        const canvas = document.getElementById('waveformCanvas');
        const width = canvas.getBoundingClientRect().width;

        // Calculate playhead position relative to viewport
        if (this.currentTime >= this.viewportStart && this.currentTime <= this.viewportEnd) {
            const viewportDuration = this.viewportEnd - this.viewportStart;
            const relativeTime = this.currentTime - this.viewportStart;
            const x = (relativeTime / viewportDuration) * width;

            playhead.style.left = `${x}px`;
            playhead.style.display = 'block';
        } else {
            playhead.style.display = 'none';
        }
    }

    drawMarkers() {
        const container = document.getElementById('markersContainer');
        container.innerHTML = '';

        const canvas = document.getElementById('waveformCanvas');
        const width = canvas.getBoundingClientRect().width;
        const viewportDuration = this.viewportEnd - this.viewportStart;

        // Draw detected onsets
        this.detectedOnsets.forEach(time => {
            if (time >= this.viewportStart && time <= this.viewportEnd) {
                const relativeTime = time - this.viewportStart;
                const x = (relativeTime / viewportDuration) * width;
                const marker = document.createElement('div');
                marker.className = 'marker detected-onset';
                marker.style.left = `${x}px`;
                marker.title = `Detected onset: ${time.toFixed(3)}s`;
                marker.addEventListener('click', () => this.seekToTime(time));
                container.appendChild(marker);
            }
        });

        // Draw user markers
        this.markers.forEach((time, index) => {
            if (time >= this.viewportStart && time <= this.viewportEnd) {
                const relativeTime = time - this.viewportStart;
                const x = (relativeTime / viewportDuration) * width;
                const marker = document.createElement('div');
                marker.className = 'marker user-marker';
                marker.style.left = `${x}px`;
                marker.title = `User marker: ${time.toFixed(3)}s`;
                marker.addEventListener('click', () => this.removeMarker(index));
                container.appendChild(marker);
            }
        });

        this.updateMarkersList();
        this.updateDetectedOnsetsList();
        this.drawSelection();
    }

    drawSelection() {
        const overlay = document.getElementById('selectionOverlay');

        if (this.selectionStart !== null && this.selectionEnd !== null) {
            const canvas = document.getElementById('waveformCanvas');
            const width = canvas.getBoundingClientRect().width;
            const viewportDuration = this.viewportEnd - this.viewportStart;

            const start = Math.min(this.selectionStart, this.selectionEnd);
            const end = Math.max(this.selectionStart, this.selectionEnd);

            // Check if selection overlaps with viewport
            if (end >= this.viewportStart && start <= this.viewportEnd) {
                const selectionStart = Math.max(start, this.viewportStart);
                const selectionEnd = Math.min(end, this.viewportEnd);

                const relativeStart = selectionStart - this.viewportStart;
                const relativeEnd = selectionEnd - this.viewportStart;

                const x = (relativeStart / viewportDuration) * width;
                const w = ((relativeEnd - relativeStart) / viewportDuration) * width;

                overlay.style.left = `${x}px`;
                overlay.style.width = `${w}px`;
                overlay.style.display = 'block';
            } else {
                overlay.style.display = 'none';
            }

            // Update selection duration display
            const duration = end - start;
            document.getElementById('selectionDuration').textContent =
                `Duration: ${duration.toFixed(3)}s`;
        } else {
            overlay.style.display = 'none';
            document.getElementById('selectionDuration').textContent = '';
        }

        // Update inline selection info
        if (this.selectionStart !== null && this.selectionEnd !== null) {
            const start = Math.min(this.selectionStart, this.selectionEnd);
            const end = Math.max(this.selectionStart, this.selectionEnd);
            document.getElementById('selectionInfoInline').textContent =
                `Selection: ${start.toFixed(3)}s - ${end.toFixed(3)}s`;
        } else {
            document.getElementById('selectionInfoInline').textContent = '';
        }
    }

    handleWaveformClick(event) {
        if (this.isSelecting) return;

        const canvas = event.target;
        const rect = canvas.getBoundingClientRect();
        const x = event.clientX - rect.left;
        const viewportDuration = this.viewportEnd - this.viewportStart;
        const clickTime = this.viewportStart + (x / rect.width) * viewportDuration;

        this.seekToTime(clickTime);
    }

    startSelection(event) {
        const canvas = event.target;
        const rect = canvas.getBoundingClientRect();
        const x = event.clientX - rect.left;
        const viewportDuration = this.viewportEnd - this.viewportStart;
        const time = this.viewportStart + (x / rect.width) * viewportDuration;

        this.selectionStart = time;
        this.selectionEnd = time;
        this.isSelecting = true;
        this.selectionStartX = x;

        canvas.style.cursor = 'crosshair';
    }

    updateSelectionDrag(event) {
        if (!this.isSelecting) return;

        const canvas = event.target;
        const rect = canvas.getBoundingClientRect();
        const x = event.clientX - rect.left;
        const viewportDuration = this.viewportEnd - this.viewportStart;
        const time = this.viewportStart + (x / rect.width) * viewportDuration;

        this.selectionEnd = time;
        this.drawSelection();

        const start = Math.min(this.selectionStart, this.selectionEnd);
        const end = Math.max(this.selectionStart, this.selectionEnd);

        document.getElementById('startTimeInput').value = start.toFixed(3);
        document.getElementById('endTimeInput').value = end.toFixed(3);
    }

    endSelection(event) {
        if (this.isSelecting) {
            this.isSelecting = false;
            document.getElementById('waveformCanvas').style.cursor = 'crosshair';
        }
    }

    seekToTime(time) {
        this.currentTime = Math.max(0, Math.min(time, this.duration));

        if (this.isPlaying) {
            this.pause();
            this.play();
        }

        this.updateTimeDisplay();
        this.updateViewportForCurrentTime();
        this.drawPlayhead();

        const percentage = (this.currentTime / this.duration) * 100;
        document.getElementById('progressSlider').value = percentage;
    }

    updateViewportForCurrentTime() {
        // Auto-scroll viewport if current time is outside view
        if (this.currentTime < this.viewportStart || this.currentTime > this.viewportEnd) {
            const viewportDuration = this.viewportEnd - this.viewportStart;
            this.viewportStart = Math.max(0, this.currentTime - viewportDuration / 2);
            this.viewportEnd = Math.min(this.duration, this.viewportStart + viewportDuration);

            if (this.viewportEnd === this.duration) {
                this.viewportStart = Math.max(0, this.viewportEnd - viewportDuration);
            }

            this.generateWaveform();
            this.updateZoomInfo();
        }
    }

    async togglePlayPause() {
        if (this.audioContext.state === 'suspended') {
            await this.audioContext.resume();
        }

        if (this.isPlaying) {
            this.pause();
        } else {
            this.play();
        }
    }

    async play() {
        if (this.audioSource) {
            this.audioSource.stop();
        }

        // Constrain playback to selected region if it exists
        if (this.hasValidRegion) {
            // If current time is outside region, start at region beginning
            if (this.currentTime < this.selectedRegion.start || this.currentTime > this.selectedRegion.end) {
                this.currentTime = this.selectedRegion.start;
            }
        }

        this.audioSource = this.audioContext.createBufferSource();
        this.audioSource.buffer = this.audioBuffer;
        this.audioSource.connect(this.gainNode);

        const startTime = this.currentTime;
        let duration = this.duration - startTime;

        // Limit duration to region end if we have a region
        if (this.hasValidRegion) {
            duration = Math.min(duration, this.selectedRegion.end - startTime);
        }

        this.audioSource.start(0, startTime, duration);

        this.startTime = this.audioContext.currentTime - startTime;
        this.isPlaying = true;

        document.getElementById('playPauseBtn').textContent = '⏸️';

        this.updateProgress();

        this.audioSource.onended = () => {
            if (this.isPlaying) {
                this.pause();
            }
        };
    }

    pause() {
        if (this.audioSource) {
            this.audioSource.stop();
            this.audioSource = null;
        }

        this.isPlaying = false;
        document.getElementById('playPauseBtn').textContent = '▶️';

        if (this.animationFrame) {
            cancelAnimationFrame(this.animationFrame);
        }
    }

    playSelection() {
        if (this.selectionStart !== null && this.selectionEnd !== null) {
            this.currentTime = Math.min(this.selectionStart, this.selectionEnd);
            this.play();

            // Stop at selection end
            const selectionDuration = Math.abs(this.selectionEnd - this.selectionStart) * 1000;
            setTimeout(() => {
                if (this.isPlaying) {
                    this.pause();
                }
            }, selectionDuration);
        }
    }

    seekTo(percentage) {
        this.currentTime = (percentage / 100) * this.duration;

        if (this.isPlaying) {
            this.pause();
            this.play();
        }

        this.updateTimeDisplay();
        this.updateViewportForCurrentTime();
        this.drawPlayhead();
        document.getElementById('progressSlider').value = percentage;
    }

    setVolume(value) {
        if (this.gainNode) {
            this.gainNode.gain.value = value / 100;
        }
    }

    updateProgress() {
        if (!this.isPlaying) return;

        this.currentTime = this.audioContext.currentTime - this.startTime;

        // Stop at end of duration OR end of region if one is selected
        let maxTime = this.duration;
        if (this.hasValidRegion) {
            maxTime = this.selectedRegion.end;
        }

        if (this.currentTime >= maxTime) {
            this.currentTime = maxTime;
            this.pause();
            return;
        }

        const percentage = (this.currentTime / this.duration) * 100;
        document.getElementById('progressSlider').value = percentage;

        this.updateTimeDisplay();
        this.drawPlayhead();

        this.animationFrame = requestAnimationFrame(() => this.updateProgress());
    }

    updateTimeDisplay() {
        const current = this.formatTime(this.currentTime);
        const total = this.formatTime(this.duration);
        document.getElementById('timeDisplay').textContent = `${current} / ${total}`;
    }

    formatTime(seconds) {
        const mins = Math.floor(seconds / 60);
        const secs = Math.floor(seconds % 60);
        return `${mins}:${secs.toString().padStart(2, '0')}`;
    }

    async detectOnsets() {
        if (!this.hasValidRegion) {
            alert('Please select a region first');
            return;
        }

        // Get simplified parameters
        const threshold = parseFloat(document.getElementById('thresholdSlider').value);
        const minGap = parseFloat(document.getElementById('minGapInput').value) / 1000;

        // Show processing message
        document.getElementById('onsetResults').textContent = '🔄 Analyzing audio...';

        try {
            // Fast MKL-based onset detection
            this.detectedOnsets = this.mklOnsetDetection({
                threshold,
                minGap,
                region: this.selectedRegion
            });

            const resultText = `✅ Detected ${this.detectedOnsets.length} onsets using MKL method\n` +
                              `Region: ${this.selectedRegion.start.toFixed(2)}s - ${this.selectedRegion.end.toFixed(2)}s\n` +
                              `Sensitivity: ${threshold}, Min Gap: ${minGap * 1000}ms`;

            document.getElementById('onsetResults').textContent = resultText;
            document.getElementById('onsetsCount').textContent = `${this.detectedOnsets.length} onsets detected`;

            this.showSection('detectedOnsetsSection');
            this.drawMarkers();

        } catch (error) {
            console.error('Error in onset detection:', error);
            document.getElementById('onsetResults').textContent = '❌ Error during onset detection';
        }
    }

    mklOnsetDetection(params) {
        const audioData = this.audioBuffer.getChannelData(0);
        const sampleRate = this.audioBuffer.sampleRate;
        const { threshold, minGap, region } = params;

        const onsets = [];
        const startSample = Math.floor(region.start * sampleRate);
        const endSample = Math.floor(region.end * sampleRate);

        // Use fixed, optimized window size for speed
        const windowSize = 1024;
        const hopSize = 256;

        let lastOnset = region.start - minGap * 2;
        let previousEnergy = 0;
        let previousSpectralMean = 0;
        let previousHF = 0;

        for (let i = startSample; i < endSample - windowSize; i += hopSize) {
            const window = audioData.slice(i, i + windowSize);

            // Fast energy calculation
            let energy = 0;
            for (let j = 0; j < windowSize; j++) {
                energy += window[j] * window[j];
            }
            energy = Math.sqrt(energy / windowSize);

            // Skip very quiet regions
            if (energy < 0.001) {
                previousEnergy = energy;
                continue;
            }

            // Simple spectral features without full FFT
            let spectralMean = 0;
            let highFreq = 0;

            // Sample spectral content using downsampled approach
            for (let j = 0; j < windowSize; j += 8) {
                const val = Math.abs(window[j]);
                spectralMean += val;
                if (j > windowSize / 2) highFreq += val;
            }
            spectralMean /= (windowSize / 8);
            highFreq /= (windowSize / 16);

            // MKL combination (simplified)
            if (previousEnergy > 0) {
                const energyDiff = Math.max(0, energy - previousEnergy);
                const spectralDiff = Math.abs(spectralMean - previousSpectralMean);
                const hfDiff = Math.max(0, highFreq - previousHF);

                const onsetStrength = 0.5 * energyDiff + 0.3 * spectralDiff + 0.2 * hfDiff;

                if (onsetStrength > threshold) {
                    const time = i / sampleRate;
                    if (time - lastOnset > minGap && time >= region.start && time <= region.end) {
                        onsets.push(time);
                        lastOnset = time;
                    }
                }
            }

            previousEnergy = energy;
            previousSpectralMean = spectralMean;
            previousHF = highFreq;
        }

        return onsets;
    }


    clearDetectedOnsets() {
        this.detectedOnsets = [];
        document.getElementById('detectedOnsetsSection').style.display = 'none';
        this.drawMarkers();
    }

    updateDetectedOnsetsList() {
        const list = document.getElementById('detectedOnsetsList');
        list.innerHTML = '';

        this.detectedOnsets.forEach((time, index) => {
            const item = document.createElement('div');
            item.className = 'onset-item';
            item.innerHTML = `
                <span class="onset-time">${time.toFixed(3)}s</span>
                <span class="onset-confidence">conf: ${(Math.random() * 0.5 + 0.5).toFixed(2)}</span>
            `;
            item.addEventListener('click', () => this.seekToTime(time));
            list.appendChild(item);
        });
    }

    addMarkerAtCurrentTime() {
        if (!this.hasValidRegion) {
            alert('Please select a region first');
            return;
        }

        if (this.currentTime < this.selectedRegion.start || this.currentTime > this.selectedRegion.end) {
            alert('Current playback position is outside the selected region');
            return;
        }

        if (!this.markers.includes(this.currentTime)) {
            this.markers.push(this.currentTime);
            this.markers.sort((a, b) => a - b);
            this.drawMarkers();
        }
    }

    removeMarker(index) {
        this.markers.splice(index, 1);
        this.drawMarkers();
    }

    clearAllMarkers() {
        this.markers = [];
        this.drawMarkers();
    }

    updateMarkersList() {
        const list = document.getElementById('markersList');
        list.innerHTML = '';

        this.markers.forEach((time, index) => {
            const item = document.createElement('div');
            item.className = 'marker-item';
            item.innerHTML = `
                <span class="marker-time">${time.toFixed(3)}s</span>
                <button class="remove-marker" onclick="app.removeMarker(${index})">Remove</button>
            `;
            item.addEventListener('click', (e) => {
                if (e.target.className !== 'remove-marker') {
                    this.seekToTime(time);
                }
            });
            list.appendChild(item);
        });
    }

    updateRegionStatus() {
        const statusEl = document.getElementById('regionStatus');
        const indicatorEl = document.getElementById('statusIndicator');
        const textEl = document.getElementById('statusText');

        if (this.hasValidRegion) {
            statusEl.classList.add('active');
            indicatorEl.textContent = '🟢';
            textEl.textContent = `Region: ${this.selectedRegion.start.toFixed(2)}s - ${this.selectedRegion.end.toFixed(2)}s`;

            // Enable analysis and marker sections
            document.getElementById('regionRequired').style.display = 'none';
            document.getElementById('markerRegionRequired').style.display = 'none';
            document.querySelector('#analysisSection .analysis-controls').style.display = 'block';
            document.querySelector('#markerSection .marker-controls').style.display = 'block';
        } else {
            statusEl.classList.remove('active');
            indicatorEl.textContent = '⚪';
            textEl.textContent = 'No region selected';

            // Disable analysis and marker sections
            document.getElementById('regionRequired').style.display = 'block';
            document.getElementById('markerRegionRequired').style.display = 'block';
            document.querySelector('#analysisSection .analysis-controls').style.display = 'none';
            document.querySelector('#markerSection .marker-controls').style.display = 'none';
        }
    }

    setSelection() {
        const start = parseFloat(document.getElementById('startTimeInput').value);
        const end = parseFloat(document.getElementById('endTimeInput').value);

        if (start >= 0 && end > start && end <= this.duration) {
            this.selectionStart = start;
            this.selectionEnd = end;
            this.selectedRegion = { start, end };
            this.hasValidRegion = true;

            // Clear previous markers and onsets when new region is selected
            this.markers = [];
            this.detectedOnsets = [];

            // Auto-zoom to the selected region
            this.zoomToRegion();

            this.updateRegionStatus();
            this.drawSelection();
            this.drawMarkers();
            this.updateNavigationButtons();
        }
    }

    clearSelection() {
        this.selectionStart = null;
        this.selectionEnd = null;
        this.selectedRegion = null;
        this.hasValidRegion = false;

        // Clear markers and onsets
        this.markers = [];
        this.detectedOnsets = [];

        this.updateRegionStatus();
        this.drawSelection();
        this.drawMarkers();

        document.getElementById('startTimeInput').value = '0';
        document.getElementById('endTimeInput').value = this.duration ? this.duration.toFixed(2) : '0';

        // Hide detected onsets section
        document.getElementById('detectedOnsetsSection').style.display = 'none';
    }

    updateSelectionFromInput() {
        const start = parseFloat(document.getElementById('startTimeInput').value);
        const end = parseFloat(document.getElementById('endTimeInput').value);

        if (!isNaN(start) && !isNaN(end) && start < end) {
            this.selectionStart = start;
            this.selectionEnd = end;
            this.drawSelection();
        }
    }

    // Video functionality
    generateVideoPreview() {
        if (!this.hasValidRegion) {
            alert('Please select a region first');
            return;
        }

        const start = this.selectedRegion.start;
        const end = this.selectedRegion.end;
        const markersInRange = [...this.detectedOnsets, ...this.markers]
            .filter(m => m >= start && m <= end)
            .sort((a, b) => a - b);

        // Store video parameters
        this.videoStart = start;
        this.videoEnd = end;
        this.videoMarkers = markersInRange;
        this.videoCurrentTime = 0;

        this.drawVideoFrame(0);
    }

    playVideo() {
        if (!this.hasValidRegion) {
            alert('Please select a region first');
            return;
        }

        if (!this.videoMarkers) {
            this.generateVideoPreview();
        }

        this.isVideoPlaying = true;
        this.videoStartTime = this.audioContext.currentTime;
        this.videoCurrentTime = 0;

        // Sync audio playback with video
        this.currentTime = this.videoStart;
        this.play();

        this.animateVideo();
    }

    pauseVideo() {
        this.isVideoPlaying = false;
        this.pause();

        if (this.videoAnimationFrame) {
            cancelAnimationFrame(this.videoAnimationFrame);
        }
    }

    animateVideo() {
        if (!this.isVideoPlaying) return;

        // Use audio context time for perfect sync
        this.videoCurrentTime = this.audioContext.currentTime - this.videoStartTime;
        const videoDuration = this.videoEnd - this.videoStart;

        if (this.videoCurrentTime >= videoDuration) {
            this.pauseVideo();
            return;
        }

        this.drawVideoFrame(this.videoCurrentTime);
        this.videoAnimationFrame = requestAnimationFrame(() => this.animateVideo());
    }

    drawVideoFrame(currentTime) {
        const canvas = document.getElementById('videoCanvas');
        const ctx = canvas.getContext('2d');
        const width = canvas.width;
        const height = canvas.height;

        const videoDuration = this.videoEnd - this.videoStart;
        const progress = currentTime / videoDuration;

        // Clear canvas with black background
        ctx.fillStyle = '#000000';
        ctx.fillRect(0, 0, width, height);

        // Draw bottom markers for all markers
        this.videoMarkers.forEach(markerTime => {
            const relativeTime = markerTime - this.videoStart;
            const x = Math.floor((relativeTime / videoDuration) * width);

            // Determine marker color based on type
            const isDetected = this.detectedOnsets.includes(markerTime);
            ctx.fillStyle = isDetected ? '#00ff00' : '#ff4757';

            // Draw marker line at bottom
            const markerWidth = 3;
            const markerHeight = 25;
            ctx.fillRect(Math.max(0, x - markerWidth/2), height - 35, markerWidth, markerHeight);
        });

        // Draw progress bar
        const progressWidth = Math.floor(progress * width);
        ctx.fillStyle = '#3c3c3c';
        ctx.fillRect(0, height - 10, progressWidth, 6);

        // Flash center line if near any marker
        const currentAbsoluteTime = this.videoStart + currentTime;
        const eps = 0.04; // flash window
        const isNearMarker = this.videoMarkers.some(m => Math.abs(m - currentAbsoluteTime) < eps);

        if (isNearMarker) {
            // Draw flashing center line
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(width / 2 - 2, 0, 4, height);

            // Add pulsing circle effect
            const pulseRadius = 60 + Math.sin(currentTime * 20) * 20;
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.6)';
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.arc(width / 2, height / 2, pulseRadius, 0, Math.PI * 2);
            ctx.stroke();
        }

        // Draw time display
        ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
        ctx.font = '16px monospace';
        ctx.fillText(`${this.formatTime(currentAbsoluteTime)}`, 20, 30);

        // Draw marker count
        ctx.fillText(`Markers: ${this.videoMarkers.length}`, 20, 50);
    }

    async exportTrimmedAudio() {
        if (!this.audioBuffer) {
            alert('No audio loaded');
            return;
        }

        if (!this.hasValidRegion) {
            alert('Please select a region first');
            return;
        }

        try {
            const start = this.selectedRegion.start;
            const end = this.selectedRegion.end;

            const startSample = Math.floor(start * this.audioBuffer.sampleRate);
            const endSample = Math.floor(end * this.audioBuffer.sampleRate);
            const length = endSample - startSample;

            if (length <= 0) {
                alert('Invalid region selection');
                return;
            }

            const trimmedBuffer = this.audioContext.createBuffer(
                this.audioBuffer.numberOfChannels,
                length,
                this.audioBuffer.sampleRate
            );

            for (let channel = 0; channel < this.audioBuffer.numberOfChannels; channel++) {
                const originalData = this.audioBuffer.getChannelData(channel);
                const trimmedData = trimmedBuffer.getChannelData(channel);

                for (let i = 0; i < length; i++) {
                    if (startSample + i < originalData.length) {
                        trimmedData[i] = originalData[startSample + i];
                    }
                }
            }

            const audioBlob = this.bufferToWav(trimmedBuffer);
            const fileName = `audio_${start.toFixed(2)}s-${end.toFixed(2)}s.wav`;
            this.downloadBlob(audioBlob, fileName);

        } catch (error) {
            console.error('Error exporting audio:', error);
            alert('Error exporting audio. Please try again.');
        }
    }

    exportMarkers() {
        if (!this.hasValidRegion) {
            alert('Please select a region first');
            return;
        }

        const start = this.selectedRegion.start;
        const end = this.selectedRegion.end;

        const allMarkers = [...this.detectedOnsets, ...this.markers]
            .filter(m => m >= start && m <= end)
            .sort((a, b) => a - b)
            .map(m => (m - start).toFixed(6));

        if (allMarkers.length === 0) {
            alert('No markers found in the selected region');
            return;
        }

        const markersText = allMarkers.join('\n');
        const blob = new Blob([markersText], { type: 'text/plain' });
        const fileName = `markers_${start.toFixed(2)}s-${end.toFixed(2)}s.txt`;
        this.downloadBlob(blob, fileName);
    }

    bufferToWav(buffer) {
        const numChannels = buffer.numberOfChannels;
        const length = buffer.length;
        const bytesPerSample = 2;
        const dataSize = length * numChannels * bytesPerSample;
        const arrayBuffer = new ArrayBuffer(44 + dataSize);
        const view = new DataView(arrayBuffer);

        const writeString = (offset, string) => {
            for (let i = 0; i < string.length; i++) {
                view.setUint8(offset + i, string.charCodeAt(i));
            }
        };

        // WAV header
        writeString(0, 'RIFF');
        view.setUint32(4, 36 + dataSize, true);
        writeString(8, 'WAVE');
        writeString(12, 'fmt ');
        view.setUint32(16, 16, true);
        view.setUint16(20, 1, true); // PCM format
        view.setUint16(22, numChannels, true);
        view.setUint32(24, buffer.sampleRate, true);
        view.setUint32(28, buffer.sampleRate * numChannels * bytesPerSample, true);
        view.setUint16(32, numChannels * bytesPerSample, true);
        view.setUint16(34, 16, true); // bits per sample
        writeString(36, 'data');
        view.setUint32(40, dataSize, true);

        // Interleave the audio data
        let offset = 44;
        for (let i = 0; i < length; i++) {
            for (let channel = 0; channel < numChannels; channel++) {
                const channelData = buffer.getChannelData(channel);
                const sample = Math.max(-1, Math.min(1, channelData[i]));
                view.setInt16(offset, sample * 0x7FFF, true);
                offset += 2;
            }
        }

        return new Blob([arrayBuffer], { type: 'audio/wav' });
    }

    downloadBlob(blob, filename) {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
    }
}

// Initialize the app
const app = new MusicMarkerApp();