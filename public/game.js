class AcousticLevitationGame {
    constructor() {
        this.canvas = document.getElementById('gameCanvas');
        this.ctx = this.canvas.getContext('2d');
        this.width = this.canvas.width;
        this.height = this.canvas.height;
        
        this.transducers = [];
        this.selectedTransducer = null;
        this.globalAmplitude = 1.0;
        this.globalPhase = 0;
        this.gravity = 0.5;
        
        this.particle = {
            x: this.width / 2,
            y: this.height / 2,
            vx: 0,
            vy: 0,
            radius: 12,
            mass: 1
        };
        
        this.target = {
            x: this.width - 100,
            y: 100,
            radius: 25
        };
        
        this.unstableRegions = [
            { x: 200, y: 300, radius: 50 },
            { x: 600, y: 450, radius: 60 }
        ];
        
        this.pressureField = [];
        this.trapPositions = [];
        this.resolution = 10;
        this.lastRecaptureWarning = null;
        
        this.gameRunning = false;
        this.score = 0;
        this.level = 1;
        this.startTime = 0;
        this.elapsedTime = 0;
        
        this.debugInfo = { calcTime: 0, cacheSize: 0 };
        
        this.initTransducers();
        this.initPressureCache();
        this.initControls();
        this.calculatePressureFieldAdaptive();
        this.gameLoop();
    }
    
    initTransducers() {
        const cols = 4;
        const rows = 4;
        const startX = 50;
        const startY = 50;
        const spacing = 20;
        
        for (let row = 0; row < rows; row++) {
            for (let col = 0; col < cols; col++) {
                this.transducers.push({
                    x: startX + col * spacing,
                    y: startY + row * spacing,
                    amplitude: 1.0,
                    phase: 0,
                    frequency: 40000,
                    active: true
                });
            }
        }
        
        this.transducerGrid = document.getElementById('transducerGrid');
        this.transducers.forEach((t, i) => {
            const btn = document.createElement('button');
            btn.className = 'transducer-btn';
            btn.textContent = `T${i + 1}`;
            btn.onclick = () => this.selectTransducer(i);
            this.transducerGrid.appendChild(btn);
        });
    }
    
    selectTransducer(index) {
        this.selectedTransducer = index;
        
        document.querySelectorAll('.transducer-btn').forEach((btn, i) => {
            btn.classList.toggle('active', i === index);
        });
        
        document.getElementById('selectedChannel').style.display = 'block';
        document.getElementById('channelNum').textContent = index + 1;
        
        const t = this.transducers[index];
        document.getElementById('chAmp').value = t.amplitude;
        document.getElementById('chPhase').value = t.phase;
        document.getElementById('chAmpValue').textContent = t.amplitude.toFixed(1);
        document.getElementById('chPhaseValue').textContent = Math.round(t.phase) + '°';
    }
    
    normalizePhase(phase) {
        let normalized = phase % 360;
        if (normalized < 0) normalized += 360;
        return normalized;
    }

    initControls() {
        document.getElementById('globalAmp').addEventListener('input', (e) => {
            this.globalAmplitude = parseFloat(e.target.value);
            document.getElementById('globalAmpValue').textContent = this.globalAmplitude.toFixed(1);
            this.updateCacheKey();
            this.calculatePressureFieldAdaptive();
        });
        
        document.getElementById('globalPhase').addEventListener('input', (e) => {
            let rawPhase = parseFloat(e.target.value);
            this.globalPhase = this.normalizePhase(rawPhase);
            document.getElementById('globalPhaseValue').textContent = Math.round(this.globalPhase) + '°';
            document.getElementById('globalPhaseInput').value = Math.round(rawPhase);
            this.updateCacheKey();
            this.calculatePressureFieldAdaptive();
        });

        document.getElementById('globalPhaseInput').addEventListener('change', (e) => {
            let rawPhase = parseFloat(e.target.value) || 0;
            this.globalPhase = this.normalizePhase(rawPhase);
            document.getElementById('globalPhase').value = rawPhase;
            document.getElementById('globalPhaseValue').textContent = Math.round(this.globalPhase) + '°';
            this.updateCacheKey();
            this.calculatePressureFieldAdaptive();
        });
        
        document.getElementById('gravity').addEventListener('input', (e) => {
            this.gravity = parseFloat(e.target.value);
            document.getElementById('gravityValue').textContent = this.gravity.toFixed(1);
        });
        
        document.getElementById('chAmp').addEventListener('input', (e) => {
            if (this.selectedTransducer !== null) {
                this.transducers[this.selectedTransducer].amplitude = parseFloat(e.target.value);
                document.getElementById('chAmpValue').textContent = parseFloat(e.target.value).toFixed(1);
                this.updateCacheKey();
                this.calculatePressureFieldAdaptive();
            }
        });
        
        document.getElementById('chPhase').addEventListener('input', (e) => {
            if (this.selectedTransducer !== null) {
                let rawPhase = parseFloat(e.target.value);
                this.transducers[this.selectedTransducer].phase = this.normalizePhase(rawPhase);
                document.getElementById('chPhaseValue').textContent = Math.round(this.transducers[this.selectedTransducer].phase) + '°';
                document.getElementById('chPhaseInput').value = Math.round(rawPhase);
                this.updateCacheKey();
                this.calculatePressureFieldAdaptive();
            }
        });

        document.getElementById('chPhaseInput').addEventListener('change', (e) => {
            if (this.selectedTransducer !== null) {
                let rawPhase = parseFloat(e.target.value) || 0;
                this.transducers[this.selectedTransducer].phase = this.normalizePhase(rawPhase);
                document.getElementById('chPhase').value = rawPhase;
                document.getElementById('chPhaseValue').textContent = Math.round(this.transducers[this.selectedTransducer].phase) + '°';
                this.updateCacheKey();
                this.calculatePressureFieldAdaptive();
            }
        });

        document.getElementById('saveConfigBtn').addEventListener('click', () => this.saveConfig());
        document.getElementById('loadConfigBtn').addEventListener('click', () => this.loadConfig());
        
        document.getElementById('startBtn').addEventListener('click', () => this.startGame());
        document.getElementById('resetBtn').addEventListener('click', () => this.resetGame());
    }
    
    initPressureCache() {
        this.pressureCache = new Map();
        this.cacheKey = '';
        this.wavelength = 343 / 40000 * 1000;
        this.k = 2 * Math.PI / this.wavelength;
        this.updateCacheKey();
    }
    
    updateCacheKey() {
        const phases = this.transducers.map(t => Math.floor(t.phase)).join(',');
        this.cacheKey = `${this.globalAmplitude.toFixed(2)}_${Math.floor(this.globalPhase)}_${phases}`;
    }
    
    calculateSinglePoint(x, y, normalizedGlobalPhase = null) {
        if (normalizedGlobalPhase === null) {
            normalizedGlobalPhase = this.normalizePhase(this.globalPhase);
        }
        
        let totalPressure = 0;
        const k = this.k;
        
        for (let i = 0; i < this.transducers.length; i++) {
            const t = this.transducers[i];
            if (!t.active) continue;
            
            const dx = x - t.x;
            const dy = y - t.y;
            const distance = Math.sqrt(dx * dx + dy * dy);
            const normalizedTPhase = this.normalizePhase(t.phase);
            const phaseRad = (normalizedTPhase + normalizedGlobalPhase) * Math.PI / 180;
            const pressure = (t.amplitude * this.globalAmplitude) * 
                Math.sin(k * distance - phaseRad) / (distance + 1) * 20;
            
            totalPressure += pressure;
        }
        
        return totalPressure;
    }
    
    getCachedPressure(x, y) {
        const key = `${Math.floor(x)},${Math.floor(y)}`;
        const cached = this.pressureCache.get(key);
        if (cached && cached.key === this.cacheKey) {
            return cached.value;
        }
        return null;
    }
    
    setCachedPressure(x, y, value) {
        const key = `${Math.floor(x)},${Math.floor(y)}`;
        this.pressureCache.set(key, { key: this.cacheKey, value });
    }
    
    getPressureAt(x, y) {
        const cached = this.getCachedPressure(x, y);
        if (cached !== null) return cached;
        
        const pressure = this.calculateSinglePoint(x, y);
        this.setCachedPressure(x, y, pressure);
        return pressure;
    }
    
    calculateLocalPressureField(centerX, centerY, radius, fineResolution = 5) {
        const results = [];
        const normalizedGlobalPhase = this.normalizePhase(this.globalPhase);
        const startX = Math.max(0, centerX - radius);
        const endX = Math.min(this.width, centerX + radius);
        const startY = Math.max(0, centerY - radius);
        const endY = Math.min(this.height, centerY + radius);
        
        for (let y = startY; y < endY; y += fineResolution) {
            for (let x = startX; x < endX; x += fineResolution) {
                const cached = this.getCachedPressure(x, y);
                const pressure = cached !== null ? cached : this.calculateSinglePoint(x, y, normalizedGlobalPhase);
                if (cached === null) this.setCachedPressure(x, y, pressure);
                results.push({ x, y, pressure });
            }
        }
        
        return results;
    }
    
    calculateTrapPositionsNearParticle(searchRadius = 150) {
        this.trapPositions = [];
        const fineField = this.calculateLocalPressureField(
            this.particle.x, 
            this.particle.y, 
            searchRadius, 
            10
        );
        
        for (const point of fineField) {
            if (point.pressure > 0.5) {
                this.trapPositions.push(point);
            }
        }
        
        this.trapPositions.sort((a, b) => b.pressure - a.pressure);
        return this.trapPositions;
    }
    
    calculatePressureFieldAdaptive() {
        const startTime = performance.now();
        
        if (this.pressureCache.size > 10000) {
            this.pressureCache.clear();
        }
        
        this.calculateTrapPositionsNearParticle(200);
        
        if (this.debugInfo) {
            this.debugInfo.calcTime = performance.now() - startTime;
            this.debugInfo.cacheSize = this.pressureCache.size;
        }
    }
    
    calculateAcousticForce() {
        const dx = this.resolution;
        const px = this.particle.x;
        const py = this.particle.y;
        
        const pressureC = this.getPressureAt(px, py);
        const pressureR = this.getPressureAt(px + dx, py);
        const pressureL = this.getPressureAt(px - dx, py);
        const pressureD = this.getPressureAt(px, py + dx);
        const pressureU = this.getPressureAt(px, py - dx);
        
        const gradX = (pressureR - pressureL) / (2 * dx);
        const gradY = (pressureD - pressureU) / (2 * dx);
        
        const forceFactor = -2;
        return {
            fx: gradX * forceFactor * pressureC,
            fy: gradY * forceFactor * pressureC
        };
    }
    
    findNearestTrap() {
        if (!this.trapPositions || this.trapPositions.length === 0) {
            return null;
        }
        
        let nearest = null;
        let minDist = Infinity;
        
        for (const trap of this.trapPositions) {
            const dx = trap.x - this.particle.x;
            const dy = trap.y - this.particle.y;
            const dist = Math.sqrt(dx * dx + dy * dy);
            
            if (dist < minDist) {
                minDist = dist;
                nearest = trap;
            }
        }
        
        return nearest;
    }

    autoRecapture() {
        const currentPressure = Math.abs(this.getPressureAt(this.particle.x, this.particle.y));
        const recaptureThreshold = 0.2;
        const recaptureForce = 0.3;
        
        if (currentPressure < recaptureThreshold) {
            if (!this.trapPositions || this.trapPositions.length === 0) {
                this.calculateTrapPositionsNearParticle(200);
            }
            
            const nearestTrap = this.findNearestTrap();
            if (nearestTrap) {
                const dx = nearestTrap.x - this.particle.x;
                const dy = nearestTrap.y - this.particle.y;
                const dist = Math.sqrt(dx * dx + dy * dy);
                
                if (dist > 5) {
                    this.particle.vx += (dx / dist) * recaptureForce;
                    this.particle.vy += (dy / dist) * recaptureForce;
                    
                    if (!this.lastRecaptureWarning || Date.now() - this.lastRecaptureWarning > 2000) {
                        this.showStatus('粒子不稳定，正在重捕获...', 'warning');
                        this.lastRecaptureWarning = Date.now();
                    }
                }
            }
        }
    }

    updatePhysics(dt) {
        if (!this.gameRunning) return;
        
        const acousticForce = this.calculateAcousticForce();
        
        const gravityForce = 0.15 * this.gravity;
        
        this.particle.vx += acousticForce.fx * dt;
        this.particle.vy += acousticForce.fy * dt;
        this.particle.vy += gravityForce;
        
        this.autoRecapture();
        
        const damping = 0.98;
        this.particle.vx *= damping;
        this.particle.vy *= damping;
        
        this.particle.x += this.particle.vx;
        this.particle.y += this.particle.vy;
        
        if (this.particle.x - this.particle.radius < 0) {
            this.particle.x = this.particle.radius;
            this.particle.vx *= -0.5;
        }
        if (this.particle.x + this.particle.radius > this.width) {
            this.particle.x = this.width - this.particle.radius;
            this.particle.vx *= -0.5;
        }
        if (this.particle.y - this.particle.radius < 0) {
            this.particle.y = this.particle.radius;
            this.particle.vy *= -0.5;
        }
        if (this.particle.y + this.particle.radius > this.height) {
            this.particle.y = this.height - this.particle.radius;
            this.particle.vy *= -0.5;
        }
        
        this.checkCollisions();
        this.checkWinCondition();
        
        this.elapsedTime = (Date.now() - this.startTime) / 1000;
        document.getElementById('time').textContent = this.elapsedTime.toFixed(1) + 's';
        
        this.updateParticleStatus();
    }
    
    updateParticleStatus() {
        const pressure = Math.abs(this.getPressureAt(this.particle.x, this.particle.y));
        const statusEl = document.getElementById('particleStatus');
        
        if (pressure > 0.8) {
            statusEl.textContent = '稳定';
            statusEl.style.color = '#00d4ff';
        } else if (pressure > 0.3) {
            statusEl.textContent = '一般';
            statusEl.style.color = '#ffc800';
        } else {
            statusEl.textContent = '危险';
            statusEl.style.color = '#ff4444';
        }
    }
    
    checkCollisions() {
        for (const region of this.unstableRegions) {
            const dx = this.particle.x - region.x;
            const dy = this.particle.y - region.y;
            const distance = Math.sqrt(dx * dx + dy * dy);
            
            if (distance < region.radius + this.particle.radius) {
                this.showStatus('进入不稳定区域！小心操控！', 'warning');
            }
        }
    }
    
    checkWinCondition() {
        const dx = this.particle.x - this.target.x;
        const dy = this.particle.y - this.target.y;
        const distance = Math.sqrt(dx * dx + dy * dy);
        
        if (distance < this.target.radius) {
            this.score += Math.max(100 - Math.floor(this.elapsedTime), 10);
            document.getElementById('score').textContent = this.score;
            this.showStatus('🎉 关卡完成！进入下一关', 'success');
            
            setTimeout(() => {
                this.nextLevel();
            }, 1500);
            
            this.saveRecord(true);
        }
    }
    
    nextLevel() {
        this.level++;
        document.getElementById('level').textContent = this.level;
        
        this.target.x = 100 + Math.random() * (this.width - 200);
        this.target.y = 100 + Math.random() * (this.height - 200);
        
        this.unstableRegions.push({
            x: 150 + Math.random() * (this.width - 300),
            y: 150 + Math.random() * (this.height - 300),
            radius: 40 + Math.random() * 30
        });
        
        this.particle.x = this.width / 2;
        this.particle.y = this.height / 2;
        this.particle.vx = 0;
        this.particle.vy = 0;
        
        this.startTime = Date.now();
    }
    
    showStatus(message, type) {
        const statusEl = document.getElementById('status');
        statusEl.textContent = message;
        statusEl.className = `status ${type}`;
        statusEl.style.display = 'block';
        
        setTimeout(() => {
            statusEl.style.display = 'none';
        }, 2000);
    }
    
    startGame() {
        if (!this.gameRunning) {
            this.gameRunning = true;
            this.startTime = Date.now();
            document.getElementById('startBtn').textContent = '游戏中...';
        }
    }
    
    resetGame() {
        this.gameRunning = false;
        this.score = 0;
        this.level = 1;
        this.elapsedTime = 0;
        
        document.getElementById('score').textContent = '0';
        document.getElementById('level').textContent = '1';
        document.getElementById('time').textContent = '0.0s';
        document.getElementById('startBtn').textContent = '开始游戏';
        
        this.particle.x = this.width / 2;
        this.particle.y = this.height / 2;
        this.particle.vx = 0;
        this.particle.vy = 0;
        
        this.target.x = this.width - 100;
        this.target.y = 100;
        
        this.unstableRegions = [
            { x: 200, y: 300, radius: 50 },
            { x: 600, y: 450, radius: 60 }
        ];
    }

    async saveConfig() {
        const name = document.getElementById('configName').value.trim() || '未命名配置';
        const channels = this.transducers.map((t, index) => ({
            channel_index: index,
            amplitude: t.amplitude,
            phase: t.phase,
            is_enabled: t.active ? 1 : 0
        }));

        try {
            const response = await fetch('/api/array-params', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    name: name,
                    global_amplitude: this.globalAmplitude,
                    global_phase: this.globalPhase,
                    channels: channels
                })
            });

            if (response.ok) {
                const data = await response.json();
                this.showStatus(`配置 "${name}" 已保存！`, 'success');
                console.log('配置保存成功，ID:', data.id);
            } else {
                this.showStatus('配置保存失败', 'warning');
            }
        } catch (e) {
            console.error('保存配置错误:', e);
            this.showStatus('配置保存失败', 'warning');
        }
    }

    async loadConfig() {
        try {
            const response = await fetch('/api/array-params?limit=10');
            if (!response.ok) {
                this.showStatus('加载配置失败', 'warning');
                return;
            }

            const configs = await response.json();
            if (configs.length === 0) {
                this.showStatus('没有可用的配置', 'warning');
                return;
            }

            const latest = configs[0];
            
            this.globalAmplitude = latest.global_amplitude;
            this.globalPhase = this.normalizePhase(latest.global_phase);
            
            document.getElementById('globalAmp').value = this.globalAmplitude;
            document.getElementById('globalAmpValue').textContent = this.globalAmplitude.toFixed(1);
            document.getElementById('globalPhase').value = this.globalPhase;
            document.getElementById('globalPhaseValue').textContent = Math.round(this.globalPhase) + '°';
            document.getElementById('globalPhaseInput').value = Math.round(this.globalPhase);

            if (latest.channel_data) {
                const channels = JSON.parse(latest.channel_data);
                channels.forEach(ch => {
                    if (ch.channel_index < this.transducers.length) {
                        this.transducers[ch.channel_index].amplitude = ch.amplitude;
                        this.transducers[ch.channel_index].phase = this.normalizePhase(ch.phase);
                        this.transducers[ch.channel_index].active = ch.is_enabled !== 0;
                    }
                });
            }

            this.updateCacheKey();
            this.calculatePressureFieldAdaptive();
            this.showStatus(`配置 "${latest.name}" 已加载！`, 'success');
        } catch (e) {
            console.error('加载配置错误:', e);
            this.showStatus('加载配置失败', 'warning');
        }
    }
    
    async saveRecord(success, array_param_id = null) {
        try {
            await fetch('/api/control-records', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    particle_x: this.particle.x,
                    particle_y: this.particle.y,
                    target_x: this.target.x,
                    target_y: this.target.y,
                    success: success,
                    duration: this.elapsedTime,
                    level: this.level,
                    score: this.score,
                    array_param_id: array_param_id
                })
            });
        } catch (e) {
            console.log('保存记录失败:', e);
        }
    }
    
    drawPressureField() {
        const normalizedGlobalPhase = this.normalizePhase(this.globalPhase);
        
        const px = this.particle.x;
        const py = this.particle.y;
        
        const fineRadius = 120;
        const fineRes = 6;
        const coarseRes = 30;
        
        this.ctx.fillStyle = 'rgba(10, 10, 30, 0.3)';
        this.ctx.fillRect(0, 0, this.width, this.height);
        
        for (let y = 0; y < this.height; y += coarseRes) {
            for (let x = 0; x < this.width; x += coarseRes) {
                const dx = x - px;
                const dy = y - py;
                const distToParticle = Math.sqrt(dx * dx + dy * dy);
                
                if (distToParticle < fineRadius + coarseRes) continue;
                
                const pressure = this.calculateSinglePoint(x + coarseRes / 2, y + coarseRes / 2, normalizedGlobalPhase);
                const absPressure = Math.abs(pressure);
                
                let r, g, b, a;
                if (pressure > 0) {
                    r = 0; g = Math.floor(100 * absPressure); b = Math.floor(200 * Math.min(absPressure, 1));
                    a = Math.min(absPressure * 0.3, 0.3);
                } else {
                    r = Math.floor(200 * Math.min(absPressure, 1)); g = Math.floor(60 * absPressure); b = 0;
                    a = Math.min(absPressure * 0.2, 0.2);
                }
                
                this.ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${a})`;
                this.ctx.fillRect(x, y, coarseRes, coarseRes);
            }
        }
        
        const startX = Math.max(0, Math.floor((px - fineRadius) / fineRes) * fineRes);
        const endX = Math.min(this.width, Math.ceil((px + fineRadius) / fineRes) * fineRes);
        const startY = Math.max(0, Math.floor((py - fineRadius) / fineRes) * fineRes);
        const endY = Math.min(this.height, Math.ceil((py + fineRadius) / fineRes) * fineRes);
        
        for (let y = startY; y < endY; y += fineRes) {
            for (let x = startX; x < endX; x += fineRes) {
                const dx = x + fineRes / 2 - px;
                const dy = y + fineRes / 2 - py;
                if (dx * dx + dy * dy > fineRadius * fineRadius) continue;
                
                const pressure = this.calculateSinglePoint(x + fineRes / 2, y + fineRes / 2, normalizedGlobalPhase);
                const absPressure = Math.abs(pressure);
                
                let r, g, b, a;
                if (pressure > 0) {
                    r = 0; g = Math.floor(150 * absPressure); b = Math.floor(255 * Math.min(absPressure, 1));
                    a = Math.min(absPressure * 0.6, 0.6);
                } else {
                    r = Math.floor(255 * Math.min(absPressure, 1)); g = Math.floor(100 * absPressure); b = 0;
                    a = Math.min(absPressure * 0.4, 0.4);
                }
                
                this.ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${a})`;
                this.ctx.fillRect(x, y, fineRes, fineRes);
            }
        }
        
        this.ctx.strokeStyle = 'rgba(255, 255, 0, 0.3)';
        this.ctx.lineWidth = 1;
        this.ctx.setLineDash([5, 5]);
        this.ctx.beginPath();
        this.ctx.arc(px, py, fineRadius, 0, Math.PI * 2);
        this.ctx.stroke();
        this.ctx.setLineDash([]);
    }
    
    drawPerformanceInfo() {
        this.ctx.fillStyle = 'rgba(0, 0, 0, 0.7)';
        this.ctx.fillRect(10, this.height - 70, 200, 60);
        
        this.ctx.fillStyle = '#00d4ff';
        this.ctx.font = '12px monospace';
        this.ctx.fillText(`计算时间: ${this.debugInfo.calcTime.toFixed(1)}ms`, 20, this.height - 50);
        this.ctx.fillText(`缓存大小: ${this.debugInfo.cacheSize} 项`, 20, this.height - 30);
        this.ctx.fillText(`精细区域: ±120px`, 20, this.height - 10);
    }
    
    drawTransducers() {
        this.transducers.forEach((t, i) => {
            const isSelected = i === this.selectedTransducer;
            
            this.ctx.beginPath();
            this.ctx.arc(t.x, t.y, 12, 0, Math.PI * 2);
            
            if (t.active) {
                const gradient = this.ctx.createRadialGradient(t.x, t.y, 0, t.x, t.y, 12);
                gradient.addColorStop(0, isSelected ? '#00d4ff' : '#7b2cbf');
                gradient.addColorStop(1, isSelected ? '#0088aa' : '#4a1a7a');
                this.ctx.fillStyle = gradient;
            } else {
                this.ctx.fillStyle = '#333';
            }
            
            this.ctx.fill();
            this.ctx.strokeStyle = isSelected ? '#fff' : 'rgba(255,255,255,0.3)';
            this.ctx.lineWidth = isSelected ? 2 : 1;
            this.ctx.stroke();
            
            if (t.active && t.amplitude > 0.1) {
                this.ctx.beginPath();
                this.ctx.arc(t.x, t.y, 15 + t.amplitude * 10, 0, Math.PI * 2);
                this.ctx.strokeStyle = `rgba(0, 212, 255, ${0.2 * t.amplitude})`;
                this.ctx.lineWidth = 1;
                this.ctx.stroke();
            }
        });
    }
    
    drawUnstableRegions() {
        for (const region of this.unstableRegions) {
            const gradient = this.ctx.createRadialGradient(
                region.x, region.y, 0,
                region.x, region.y, region.radius
            );
            gradient.addColorStop(0, 'rgba(255, 50, 50, 0.6)');
            gradient.addColorStop(0.7, 'rgba(255, 50, 50, 0.3)');
            gradient.addColorStop(1, 'rgba(255, 50, 50, 0)');
            
            this.ctx.beginPath();
            this.ctx.arc(region.x, region.y, region.radius, 0, Math.PI * 2);
            this.ctx.fillStyle = gradient;
            this.ctx.fill();
            
            this.ctx.strokeStyle = 'rgba(255, 100, 100, 0.8)';
            this.ctx.lineWidth = 2;
            this.ctx.setLineDash([5, 5]);
            this.ctx.stroke();
            this.ctx.setLineDash([]);
        }
    }
    
    drawTarget() {
        const gradient = this.ctx.createRadialGradient(
            this.target.x, this.target.y, 0,
            this.target.x, this.target.y, this.target.radius
        );
        gradient.addColorStop(0, 'rgba(0, 255, 100, 0.8)');
        gradient.addColorStop(0.6, 'rgba(0, 255, 100, 0.4)');
        gradient.addColorStop(1, 'rgba(0, 255, 100, 0)');
        
        this.ctx.beginPath();
        this.ctx.arc(this.target.x, this.target.y, this.target.radius, 0, Math.PI * 2);
        this.ctx.fillStyle = gradient;
        this.ctx.fill();
        
        this.ctx.strokeStyle = '#00ff64';
        this.ctx.lineWidth = 3;
        this.ctx.stroke();
        
        this.ctx.fillStyle = '#fff';
        this.ctx.font = 'bold 16px Arial';
        this.ctx.textAlign = 'center';
        this.ctx.textBaseline = 'middle';
        this.ctx.fillText('🎯', this.target.x, this.target.y);
    }
    
    drawParticle() {
        const gradient = this.ctx.createRadialGradient(
            this.particle.x - 3, this.particle.y - 3, 0,
            this.particle.x, this.particle.y, this.particle.radius
        );
        gradient.addColorStop(0, '#ffdd00');
        gradient.addColorStop(0.7, '#ff9500');
        gradient.addColorStop(1, '#cc5500');
        
        this.ctx.beginPath();
        this.ctx.arc(this.particle.x, this.particle.y, this.particle.radius, 0, Math.PI * 2);
        this.ctx.fillStyle = gradient;
        this.ctx.fill();
        
        this.ctx.strokeStyle = '#fff';
        this.ctx.lineWidth = 2;
        this.ctx.stroke();
        
        const acousticForce = this.calculateAcousticForce();
        const forceScale = 10;
        
        this.ctx.beginPath();
        this.ctx.moveTo(this.particle.x, this.particle.y);
        this.ctx.lineTo(
            this.particle.x + acousticForce.fx * forceScale,
            this.particle.y + acousticForce.fy * forceScale
        );
        this.ctx.strokeStyle = '#00ffff';
        this.ctx.lineWidth = 2;
        this.ctx.stroke();
        
        const arrowSize = 5;
        const angle = Math.atan2(acousticForce.fy, acousticForce.fx);
        this.ctx.beginPath();
        this.ctx.moveTo(
            this.particle.x + acousticForce.fx * forceScale,
            this.particle.y + acousticForce.fy * forceScale
        );
        this.ctx.lineTo(
            this.particle.x + acousticForce.fx * forceScale - arrowSize * Math.cos(angle - Math.PI / 6),
            this.particle.y + acousticForce.fy * forceScale - arrowSize * Math.sin(angle - Math.PI / 6)
        );
        this.ctx.moveTo(
            this.particle.x + acousticForce.fx * forceScale,
            this.particle.y + acousticForce.fy * forceScale
        );
        this.ctx.lineTo(
            this.particle.x + acousticForce.fx * forceScale - arrowSize * Math.cos(angle + Math.PI / 6),
            this.particle.y + acousticForce.fy * forceScale - arrowSize * Math.sin(angle + Math.PI / 6)
        );
        this.ctx.stroke();
    }
    
    drawTrapLines() {
        const wavelength = 343 / 40000 * 1000;
        const trapSpacing = wavelength / 2;
        
        this.ctx.strokeStyle = 'rgba(0, 212, 255, 0.15)';
        this.ctx.lineWidth = 1;
        
        for (let y = trapSpacing; y < this.height; y += trapSpacing) {
            this.ctx.beginPath();
            this.ctx.moveTo(0, y);
            this.ctx.lineTo(this.width, y);
            this.ctx.stroke();
        }
    }
    
    render() {
        this.ctx.fillStyle = '#0a0a1a';
        this.ctx.fillRect(0, 0, this.width, this.height);
        
        this.drawTrapLines();
        this.drawPressureField();
        this.drawUnstableRegions();
        this.drawTarget();
        this.drawTransducers();
        this.drawParticle();
        this.drawPerformanceInfo();
    }
    
    gameLoop() {
        this.updatePhysics(0.16);
        this.render();
        requestAnimationFrame(() => this.gameLoop());
    }
}

const game = new AcousticLevitationGame();
